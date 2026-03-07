from __future__ import annotations

import asyncio
import json
import logging
import os
import shutil
from dataclasses import dataclass
from pathlib import Path
import re
import shlex
from typing import Awaitable, Callable

from config import CLAUDE_CODE_COMMAND, CLAUDE_MODEL, IMPLEMENTATIONS_DIR
from models import ImplementRunStatus, Project, Stage, StageStatus, _now
from services.project import ProjectService
from services.prompt_builder import PromptBuilder

logger = logging.getLogger(__name__)


@dataclass
class CommandResult:
    stdout: str
    stderr: str
    returncode: int


@dataclass
class GenerationValidationResult:
    ok: bool
    message: str = ""
    code_files: list[str] | None = None


CommandRunner = Callable[
    [list[str], Path | None, str | None],
    Awaitable[CommandResult],
]


class CommandExecutionError(RuntimeError):
    def __init__(self, command: list[str], result: CommandResult):
        self.command = command
        self.result = result
        joined = " ".join(command)
        details = (result.stderr or result.stdout).strip() or f"exit code {result.returncode}"
        super().__init__(f"Command failed: {joined}: {details}")


class RepoExecutorService:
    """Demo-first executor that creates a repo and asks Claude Code to build it."""

    CODE_FILE_EXTENSIONS = {
        ".js",
        ".jsx",
        ".ts",
        ".tsx",
        ".py",
        ".go",
        ".rs",
        ".java",
        ".kt",
        ".rb",
        ".php",
        ".cs",
        ".swift",
    }
    IGNORED_CODE_DIRS = {
        ".git",
        "docs",
        "node_modules",
        "dist",
        "build",
        "coverage",
        ".venv",
        "venv",
        "__pycache__",
    }
    CONFIG_FILENAMES = {
        "vite.config.ts",
        "vite.config.js",
        "tailwind.config.js",
        "tailwind.config.ts",
        "postcss.config.js",
        "postcss.config.cjs",
        "tsconfig.json",
        "tsconfig.node.json",
        "tsconfig.app.json",
        "eslint.config.js",
        ".eslintrc.js",
        ".eslintrc.cjs",
        ".eslintrc.json",
    }

    def __init__(
        self,
        project_service: ProjectService,
        prompt_builder: PromptBuilder,
        *,
        workspace_root: Path | None = None,
        claude_bin: str | None = None,
        command_runner: CommandRunner | None = None,
    ):
        self.project_service = project_service
        self.prompt_builder = prompt_builder
        self.workspace_root = workspace_root or IMPLEMENTATIONS_DIR
        self.workspace_root.mkdir(parents=True, exist_ok=True)
        self.claude_command = self._parse_claude_command(claude_bin or CLAUDE_CODE_COMMAND)
        self._active_claude_command = list(self.claude_command)
        self.command_runner = command_runner or self._run_subprocess
        self._active_process: asyncio.subprocess.Process | None = None
        self._validate_local_binaries = command_runner is None

    async def execute(self, project_id: str, progress: Callable[[str], None]) -> Project:
        project = self.project_service.get_project(project_id)
        self._mark_run_started(project)
        self._append_log(project, "Starting implement-to-github workflow.")
        self.project_service.save_project(project)

        try:
            progress("Building implementation prompt")
            project.implement.prompt = self.prompt_builder.generate_prompt(project)
            project.implement.status = StageStatus.APPROVED
            project.implement.generated_at = _now()
            project.current_stage = Stage.IMPLEMENT
            self.project_service.save_project(project)

            progress("Checking GitHub, git, and Claude CLI")
            await self._preflight(project)

            owner = await self._resolve_repo_owner(project)

            progress("Creating or reusing GitHub repo")
            repo_meta = await self._ensure_repo(project, owner)
            project.implement.repo_owner = repo_meta["owner"]
            project.implement.repo_name = repo_meta["name"]
            project.implement.repo_url = repo_meta["url"]
            project.implement.default_branch = repo_meta["default_branch"]
            self.project_service.save_project(project)

            progress("Preparing local workspace")
            workspace_path = await self._prepare_workspace(project)
            project.implement.workspace_path = str(workspace_path.resolve())
            self.project_service.save_project(project)

            progress("Writing planning docs")
            self._write_handoff_docs(project, workspace_path)
            self.project_service.save_project(project)

            progress("Running Claude Code")
            claude_result = await self._run_claude_code(project, workspace_path)
            claude_summary = self._extract_claude_summary(claude_result.stdout)
            if claude_summary:
                self._append_log(project, f"Claude summary:\n{claude_summary}")
            self.project_service.save_project(project)

            progress("Validating generated code")
            validation = self._validate_generated_project(workspace_path)
            if not validation.ok:
                self._append_log(project, f"Validation failed after first Claude pass: {validation.message}")
                progress("Repairing incomplete implementation")
                repair_result = await self._run_claude_code(
                    project,
                    workspace_path,
                    extra_prompt=self._build_repair_prompt(validation),
                    continue_session=True,
                )
                repair_summary = self._extract_claude_summary(repair_result.stdout)
                if repair_summary:
                    self._append_log(project, f"Claude repair summary:\n{repair_summary}")
                validation = self._validate_generated_project(workspace_path)
                if not validation.ok:
                    raise RuntimeError(
                        "Claude generated only scaffold files and did not finish the implementation. "
                        f"{validation.message}"
                    )

            progress("Committing generated code")
            commit_sha = await self._commit_and_push(project, workspace_path)
            project.implement.last_commit_sha = commit_sha
            project.implement.run_status = ImplementRunStatus.COMPLETED
            project.implement.run_finished_at = _now()
            project.implement.last_error = ""
            self._append_log(project, f"Completed successfully at commit {commit_sha}.")
            self.project_service.save_project(project)
            return project
        except asyncio.CancelledError:
            project = self.project_service.get_project(project_id)
            project.implement.run_status = ImplementRunStatus.CANCELLED
            project.implement.run_finished_at = _now()
            project.implement.last_error = "Implementation run cancelled."
            self._append_log(project, "Implementation run cancelled.")
            self.project_service.save_project(project)
            raise
        except Exception as exc:
            project = self.project_service.get_project(project_id)
            project.implement.run_status = ImplementRunStatus.FAILED
            project.implement.run_finished_at = _now()
            project.implement.last_error = str(exc)
            self._append_log(project, f"Implementation run failed: {exc}")
            self.project_service.save_project(project)
            raise

    async def _preflight(self, project: Project) -> None:
        await self._run_checked(["git", "--version"], project=project)
        await self._run_checked(["gh", "auth", "status"], project=project)
        self._active_claude_command = await self._ensure_claude_command_available(project)
        await self._run_checked(self._active_claude_command + ["auth", "status"], project=project)

        git_name = await self._run_checked(
            ["git", "config", "--get", "user.name"],
            project=project,
        )
        git_email = await self._run_checked(
            ["git", "config", "--get", "user.email"],
            project=project,
        )
        if not git_name.stdout.strip() or not git_email.stdout.strip():
            raise RuntimeError("Git user.name and user.email must be configured before implementing.")

    async def _resolve_repo_owner(self, project: Project) -> str:
        if project.implement.repo_owner:
            return project.implement.repo_owner

        result = await self._run_checked(["gh", "api", "user", "--jq", ".login"], project=project)
        owner = result.stdout.strip()
        if not owner:
            raise RuntimeError("Unable to determine the authenticated GitHub owner.")
        return owner

    async def _ensure_repo(self, project: Project, owner: str) -> dict[str, str]:
        if project.implement.repo_name:
            existing = await self._try_view_repo(project, owner, project.implement.repo_name)
            if existing:
                return existing

        base_slug = self._slugify(project.name) or f"demo-{project.id[:8]}"
        for attempt in range(10):
            slug = base_slug if attempt == 0 else f"{base_slug}-{attempt + 1}"
            existing = await self._try_view_repo(project, owner, slug)
            if existing:
                continue

            await self._run_checked(
                [
                    "gh",
                    "repo",
                    "create",
                    f"{owner}/{slug}",
                    "--private",
                    "--clone=false",
                    "--description",
                    f"Generated from SDLC demo project {project.name}",
                ],
                project=project,
            )
            created = await self._try_view_repo(project, owner, slug)
            if created:
                self._append_log(project, f"Created GitHub repo {created['url']}.")
                return created

        raise RuntimeError("Could not create a unique GitHub repository name after multiple attempts.")

    async def _try_view_repo(
        self,
        project: Project,
        owner: str,
        repo_name: str,
    ) -> dict[str, str] | None:
        result = await self._run_command(
            [
                "gh",
                "repo",
                "view",
                f"{owner}/{repo_name}",
                "--json",
                "name,owner,url,defaultBranchRef",
            ],
            project=project,
            check=False,
        )
        if result.returncode != 0:
            return None

        payload = json.loads(result.stdout)
        branch = payload.get("defaultBranchRef", {}) or {}
        return {
            "name": payload.get("name") or repo_name,
            "owner": (payload.get("owner") or {}).get("login") or owner,
            "url": payload.get("url") or f"https://github.com/{owner}/{repo_name}",
            "default_branch": branch.get("name") or "main",
        }

    async def _prepare_workspace(self, project: Project) -> Path:
        workspace_path = self.workspace_root / project.id
        self._ensure_safe_workspace_path(workspace_path)

        if (workspace_path / ".git").exists():
            await self._run_checked(
                ["git", "remote", "set-url", "origin", project.implement.repo_url],
                cwd=workspace_path,
                project=project,
            )
            await self._ensure_local_branch(project, workspace_path)
            self._append_log(project, f"Reusing workspace {workspace_path}.")
            return workspace_path

        if workspace_path.exists():
            shutil.rmtree(workspace_path)

        await self._run_checked(
            self._git_with_gh_auth(["clone", project.implement.repo_url, str(workspace_path)]),
            project=project,
        )
        await self._ensure_local_branch(project, workspace_path)
        self._append_log(project, f"Prepared workspace {workspace_path}.")
        return workspace_path

    async def _ensure_local_branch(self, project: Project, workspace_path: Path) -> None:
        target_branch = project.implement.default_branch or "main"
        checkout = await self._run_command(
            ["git", "checkout", "-B", target_branch],
            cwd=workspace_path,
            project=project,
            check=False,
        )
        if checkout.returncode != 0:
            raise CommandExecutionError(["git", "checkout", "-B", target_branch], checkout)

    def _write_handoff_docs(self, project: Project, workspace_path: Path) -> None:
        docs_dir = workspace_path / "docs"
        docs_dir.mkdir(parents=True, exist_ok=True)

        files_to_write = {
            "implementation_prompt.md": project.implement.prompt,
            "vision.md": self.prompt_builder.build_stage_markdown(project, Stage.VISION),
            "requirements.md": self.prompt_builder.build_stage_markdown(project, Stage.REQUIREMENTS),
            "architecture.md": self.prompt_builder.build_stage_markdown(project, Stage.ARCHITECTURE),
            "backlog.md": self.prompt_builder.build_stage_markdown(project, Stage.BACKLOG),
            "tests.md": self.prompt_builder.build_stage_markdown(project, Stage.TESTS),
            "project_context.json": json.dumps(
                self.prompt_builder.build_json(project),
                indent=2,
            ),
        }
        for name, content in files_to_write.items():
            (docs_dir / name).write_text(content.strip() + "\n", encoding="utf-8")

        claude_file = workspace_path / "CLAUDE.md"
        claude_file.write_text(
            (
                "# Demo implementation instructions\n\n"
                "Read the files in `docs/` first.\n"
                "Build the simplest working MVP that matches the project documents.\n"
                "Prefer a lightweight implementation over architecture purity.\n"
                "Leave the repository in a runnable state with a helpful README.\n"
                "Add at least one automated test if the chosen stack supports it.\n"
            ),
            encoding="utf-8",
        )

        readme_path = workspace_path / "README.md"
        if not readme_path.exists():
            readme_path.write_text(
                (
                    f"# {project.name}\n\n"
                    "This repository was generated from planning docs by the SDLC demo workflow.\n"
                ),
                encoding="utf-8",
            )

        gitignore_path = workspace_path / ".gitignore"
        if not gitignore_path.exists():
            gitignore_path.write_text(
                "node_modules/\n.venv/\n__pycache__/\ndist/\nbuild/\n.env\n",
                encoding="utf-8",
            )

        self._append_log(project, "Wrote docs/ artifacts and bootstrap files.")

    async def _run_claude_code(
        self,
        project: Project,
        workspace_path: Path,
        *,
        extra_prompt: str | None = None,
        continue_session: bool = False,
    ) -> CommandResult:
        prompt = (
            "Read CLAUDE.md and every file in docs/. "
            "Implement the project directly in this repository as a demo-ready MVP. "
            "Choose reasonable defaults when the docs leave things unspecified. "
            "Create or update the README with setup and run instructions. "
            "Do not ask follow-up questions. Finish by summarizing what you built."
        )
        if extra_prompt:
            prompt = f"{prompt}\n\n{extra_prompt}"
        base_command = list(self._active_claude_command)
        if continue_session:
            base_command.append("-c")
        return await self._run_checked(
            base_command
            + [
                "-p",
                prompt,
                "--output-format",
                "json",
                "--max-turns",
                "20",
                "--dangerously-skip-permissions",
                "--model",
                CLAUDE_MODEL,
            ],
            cwd=workspace_path,
            project=project,
        )

    async def _commit_and_push(self, project: Project, workspace_path: Path) -> str:
        target_branch = project.implement.default_branch or "main"
        await self._run_checked(["git", "add", "."], cwd=workspace_path, project=project)

        status = await self._run_checked(
            ["git", "status", "--porcelain"],
            cwd=workspace_path,
            project=project,
        )
        if not status.stdout.strip():
            sha = await self._run_checked(
                ["git", "rev-parse", "HEAD"],
                cwd=workspace_path,
                project=project,
            )
            return sha.stdout.strip()

        await self._run_checked(
            ["git", "commit", "-m", "Build initial MVP from planning docs"],
            cwd=workspace_path,
            project=project,
        )
        await self._run_checked(
            self._git_with_gh_auth(["push", "-u", "origin", target_branch]),
            cwd=workspace_path,
            project=project,
        )
        sha = await self._run_checked(
            ["git", "rev-parse", "HEAD"],
            cwd=workspace_path,
            project=project,
        )
        self._append_log(project, f"Pushed branch {target_branch} to {project.implement.repo_url}.")
        return sha.stdout.strip()

    async def _run_checked(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        project: Project,
    ) -> CommandResult:
        result = await self._run_command(command, cwd=cwd, project=project, check=True)
        return result

    async def _run_command(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        project: Project,
        check: bool,
        input_text: str | None = None,
    ) -> CommandResult:
        self._append_log(project, f"$ {' '.join(command)}")
        result = await self.command_runner(command, cwd, input_text)
        output = "\n".join(part for part in [result.stdout.strip(), result.stderr.strip()] if part).strip()
        if output:
            self._append_log(project, output)
        if check and result.returncode != 0:
            raise CommandExecutionError(command, result)
        return result

    async def _run_subprocess(
        self,
        command: list[str],
        cwd: Path | None,
        input_text: str | None,
    ) -> CommandResult:
        try:
            process = await asyncio.create_subprocess_exec(
                *command,
                cwd=str(cwd) if cwd else None,
                stdin=asyncio.subprocess.PIPE if input_text is not None else None,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
        except FileNotFoundError as exc:
            joined = " ".join(command)
            raise RuntimeError(
                f"Required command not found: {joined}. Install the Claude Code CLI or set "
                "CLAUDE_CODE_COMMAND in backend/.env to the correct launch command."
            ) from exc
        self._active_process = process
        try:
            stdout, stderr = await process.communicate(
                input_text.encode("utf-8") if input_text is not None else None
            )
            return CommandResult(
                stdout=stdout.decode("utf-8", errors="replace"),
                stderr=stderr.decode("utf-8", errors="replace"),
                returncode=process.returncode,
            )
        except asyncio.CancelledError:
            if process.returncode is None:
                process.kill()
                await process.wait()
            raise
        finally:
            self._active_process = None

    @staticmethod
    def _extract_claude_summary(stdout: str) -> str:
        try:
            payload = json.loads(stdout)
        except json.JSONDecodeError:
            return stdout.strip()[:3000]
        return str(payload.get("result", "")).strip()[:3000]

    @staticmethod
    def _slugify(name: str) -> str:
        cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", name.strip().lower()).strip("-")
        return cleaned[:60]

    @staticmethod
    def _parse_claude_command(command: str) -> list[str]:
        parsed = shlex.split(command.strip())
        if not parsed:
            raise RuntimeError("CLAUDE_CODE_COMMAND cannot be empty.")
        return parsed

    async def _ensure_claude_command_available(self, project: Project) -> list[str]:
        if not self._validate_local_binaries:
            return list(self.claude_command)

        preferred = list(self.claude_command)
        executable = preferred[0]
        if os.path.isabs(executable) and Path(executable).exists():
            return preferred
        if shutil.which(executable):
            return preferred

        joined = " ".join(preferred)
        self._append_log(project, f"Claude Code command not found on PATH: {joined}")

        fallback = self._fallback_claude_command()
        if fallback is not None:
            fallback_joined = " ".join(fallback)
            self._append_log(
                project,
                f"Falling back to Claude Code via npx: {fallback_joined}",
            )
            return fallback

        raise RuntimeError(
            "Claude Code CLI is not installed or not on PATH. Install it first, or set "
            f"`CLAUDE_CODE_COMMAND` in `backend/.env` to the correct command. Current value: `{joined}`."
        )

    def _fallback_claude_command(self) -> list[str] | None:
        executable = self.claude_command[0]
        if executable not in {"claude", "claude-code"}:
            return None
        if not shutil.which("npx"):
            return None
        return ["npx", "-y", "@anthropic-ai/claude-code"]

    def _validate_generated_project(self, workspace_path: Path) -> GenerationValidationResult:
        code_files = self._collect_code_files(workspace_path)
        if not code_files:
            return GenerationValidationResult(
                ok=False,
                message="No concrete source files were created. Expected real implementation files such as "
                "`src/index.ts`, `src/main.tsx`, or similar application code.",
                code_files=[],
            )

        missing_subprojects: list[str] = []
        for package_json in workspace_path.glob("*/package.json"):
            subproject_dir = package_json.parent.relative_to(workspace_path)
            has_code = any(path.startswith(f"{subproject_dir}/") for path in code_files)
            if not has_code:
                missing_subprojects.append(str(subproject_dir))

        if missing_subprojects:
            return GenerationValidationResult(
                ok=False,
                message=(
                    "These generated package directories still contain only scaffold/config files: "
                    + ", ".join(missing_subprojects)
                    + ". Create real source files inside them."
                ),
                code_files=code_files,
            )

        return GenerationValidationResult(ok=True, code_files=code_files)

    def _collect_code_files(self, workspace_path: Path) -> list[str]:
        code_files: list[str] = []
        for path in workspace_path.rglob("*"):
            if not path.is_file():
                continue
            relative = path.relative_to(workspace_path)
            if any(part in self.IGNORED_CODE_DIRS for part in relative.parts):
                continue
            if path.name in {"README.md", "CLAUDE.md", "package.json", ".gitignore"}:
                continue
            if path.name in self.CONFIG_FILENAMES:
                continue
            if path.suffix not in self.CODE_FILE_EXTENSIONS:
                continue
            code_files.append(relative.as_posix())
        return sorted(code_files)

    @staticmethod
    def _build_repair_prompt(validation: GenerationValidationResult) -> str:
        details = validation.message or "The repository is still missing concrete implementation files."
        return (
            "The previous pass only created scaffolding and configuration files. "
            f"{details} "
            "Finish the implementation now. Do not stop at package.json, tsconfig, or build config files. "
            "Create actual application source files in the appropriate directories. "
            "If there is a frontend package, create real frontend source code. "
            "If there is a backend package, create real backend source code. "
            "When done, ensure the repository contains meaningful implementation files, not just scaffolding."
        )

    @staticmethod
    def _git_with_gh_auth(args: list[str]) -> list[str]:
        return [
            "git",
            "-c",
            "credential.helper=",
            "-c",
            "credential.helper=!gh auth git-credential",
            *args,
        ]

    def _ensure_safe_workspace_path(self, workspace_path: Path) -> None:
        resolved_root = self.workspace_root.resolve()
        resolved_target = workspace_path.resolve(strict=False)
        if resolved_root not in resolved_target.parents and resolved_target != resolved_root:
            raise RuntimeError("Unsafe workspace path resolved outside the implementations directory.")

    @staticmethod
    def _mark_run_started(project: Project) -> None:
        project.implement.run_status = ImplementRunStatus.RUNNING
        project.implement.run_started_at = _now()
        project.implement.run_finished_at = None
        project.implement.last_error = ""

    @staticmethod
    def _append_log(project: Project, message: str) -> None:
        timestamped = f"[{_now()}] {message.strip()}"
        if project.implement.logs:
            project.implement.logs = f"{project.implement.logs}\n{timestamped}"
        else:
            project.implement.logs = timestamped
        project.implement.logs = project.implement.logs[-20000:]
