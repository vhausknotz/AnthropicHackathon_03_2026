from __future__ import annotations

import json
from typing import Any

from models import Project, Stage, _now


class PromptBuilder:
    """Compiles all approved project stages into a structured implementation prompt.

    This is a pure service (no LLM) — it takes the full project state and
    produces a document optimized for coding agents to consume.
    """

    def build_markdown(self, project: Project) -> str:
        sections: list[str] = []

        sections.append(self._section_overview(project))
        sections.append(self._section_requirements(project))
        sections.append(self._section_architecture(project))
        sections.append(self._section_tasks(project))
        sections.append(self._section_tests(project))
        sections.append(self._section_file_structure(project))
        sections.append(self._section_notes(project))

        return "\n\n---\n\n".join(sections)

    def build_json(self, project: Project) -> dict[str, Any]:
        return {
            "projectOverview": {
                "name": project.name,
                "problemStatement": project.vision.problem_statement,
                "targetUsers": project.vision.target_users,
                "valueProposition": project.vision.value_proposition,
                "successMetrics": project.vision.success_metrics,
                "goals": [g.model_dump(by_alias=True) for g in project.vision.goals],
            },
            "requirements": {
                "functional": [
                    fr.model_dump(by_alias=True)
                    for fr in project.requirements.functional
                ],
                "nonFunctional": [
                    nfr.model_dump(by_alias=True)
                    for nfr in project.requirements.non_functional
                ],
            },
            "architecture": {
                "components": [
                    c.model_dump(by_alias=True)
                    for c in project.architecture.components
                ],
                "dataModel": project.architecture.data_model,
                "diagram": project.architecture.diagram,
            },
            "implementationTasks": [
                item.model_dump(by_alias=True)
                for item in project.backlog.items
            ],
            "testSpecifications": [
                td.model_dump(by_alias=True)
                for td in project.tests.definitions
            ],
            "generatedAt": _now(),
        }

    def generate_prompt(self, project: Project) -> str:
        """Generate and store the implementation prompt on the project."""
        return self.build_markdown(project)

    def build_stage_markdown(self, project: Project, stage: Stage) -> str:
        if stage == Stage.VISION:
            return self._section_overview(project)
        if stage == Stage.REQUIREMENTS:
            return self._section_requirements(project)
        if stage == Stage.ARCHITECTURE:
            return self._section_architecture(project)
        if stage == Stage.BACKLOG:
            return self._section_tasks(project)
        if stage == Stage.TESTS:
            return self._section_tests(project)
        raise ValueError(f"Unsupported stage export: {stage.value}")

    # ------------------------------------------------------------------
    # Section builders
    # ------------------------------------------------------------------

    def _section_overview(self, project: Project) -> str:
        v = project.vision
        goals = "\n".join(f"- **{g.id}**: {g.description}" for g in v.goals)
        return (
            f"# PROJECT OVERVIEW\n\n"
            f"**Project:** {project.name}\n\n"
            f"## Problem Statement\n{v.problem_statement}\n\n"
            f"## Target Users\n" + "\n".join(f"- {u}" for u in v.target_users) + "\n\n"
            f"## Value Proposition\n{v.value_proposition}\n\n"
            f"## Success Metrics\n" + "\n".join(f"- {m}" for m in v.success_metrics) + "\n\n"
            f"## Vision Goals\n{goals}"
        )

    def _section_requirements(self, project: Project) -> str:
        lines = ["# REQUIREMENTS\n"]

        lines.append("## Functional Requirements\n")
        lines.append("| ID | Title | Description | Priority | Traces To |")
        lines.append("|---|---|---|---|---|")
        for fr in project.requirements.functional:
            traces = ", ".join(fr.traces_to)
            lines.append(f"| {fr.id} | {fr.title} | {fr.description} | {fr.priority} | {traces} |")

        lines.append("\n## Non-Functional Requirements\n")
        lines.append("| ID | Title | Description | Priority | Traces To |")
        lines.append("|---|---|---|---|---|")
        for nfr in project.requirements.non_functional:
            traces = ", ".join(nfr.traces_to)
            lines.append(f"| {nfr.id} | {nfr.title} | {nfr.description} | {nfr.priority} | {traces} |")

        return "\n".join(lines)

    def _section_architecture(self, project: Project) -> str:
        lines = ["# ARCHITECTURE\n"]

        lines.append("## Components\n")
        for comp in project.architecture.components:
            traces = ", ".join(comp.traces_to)
            lines.append(f"### {comp.id}: {comp.name}")
            lines.append(f"- **Tech Stack:** {comp.tech_stack}")
            lines.append(f"- **Description:** {comp.description}")
            lines.append(f"- **Traces To:** {traces}")
            lines.append("")

        if project.architecture.data_model:
            lines.append("## Data Model\n")
            lines.append("```json")
            lines.append(json.dumps(project.architecture.data_model, indent=2))
            lines.append("```\n")

        if project.architecture.diagram:
            lines.append("## Architecture Diagram\n")
            lines.append("```mermaid")
            lines.append(project.architecture.diagram)
            lines.append("```")

        return "\n".join(lines)

    def _section_tasks(self, project: Project) -> str:
        lines = ["# IMPLEMENTATION TASKS\n"]
        lines.append("Ordered by priority and dependency. Complete in this order.\n")

        for item in project.backlog.items:
            traces = ", ".join(item.traces_to)
            ac = "\n".join(f"  - {c}" for c in item.acceptance_criteria)
            lines.append(f"## {item.id}: {item.title} ({item.story_points} SP)")
            lines.append(f"**Traces To:** {traces}\n")
            lines.append(f"{item.description}\n")
            lines.append(f"**Acceptance Criteria:**\n{ac}")
            lines.append("")

        return "\n".join(lines)

    def _section_tests(self, project: Project) -> str:
        lines = ["# TEST SPECIFICATIONS\n"]
        lines.append("All tests in BDD format (Given/When/Then).\n")

        by_type: dict[str, list] = {}
        for td in project.tests.definitions:
            by_type.setdefault(td.type, []).append(td)

        for test_type, tests in by_type.items():
            lines.append(f"## {test_type.capitalize()} Tests\n")
            for td in tests:
                traces = ", ".join(td.traces_to)
                lines.append(f"### {td.id}: {td.title}")
                lines.append(f"**Traces To:** {traces}")
                lines.append(f"**Scenario:** {td.scenario}")
                lines.append("")

        return "\n".join(lines)

    def _section_file_structure(self, project: Project) -> str:
        lines = ["# SUGGESTED FILE STRUCTURE\n"]
        lines.append("Based on the architecture components:\n")
        lines.append("```")

        components = project.architecture.components
        if not components:
            lines.append("(No architecture components defined)")
        else:
            lines.append("project/")
            for comp in components:
                safe_name = comp.name.lower().replace(" ", "_").replace("-", "_")
                lines.append(f"├── {safe_name}/")
                lines.append(f"│   ├── __init__")
                lines.append(f"│   └── # {comp.description[:60]}")

            lines.append("├── tests/")
            lines.append("├── config/")
            lines.append("└── README.md")

        lines.append("```")
        return "\n".join(lines)

    def _section_notes(self, project: Project) -> str:
        lines = ["# IMPLEMENTATION NOTES\n"]

        nfrs = project.requirements.non_functional
        if nfrs:
            lines.append("## Non-Functional Constraints\n")
            for nfr in nfrs:
                lines.append(f"- **{nfr.id} ({nfr.title}):** {nfr.description}")
            lines.append("")

        lines.append("## General Guidelines\n")
        lines.append("- Implement tasks in the order listed in IMPLEMENTATION TASKS")
        lines.append("- Each task includes acceptance criteria — use them as a checklist")
        lines.append("- Run the test specifications after implementing each related task")
        lines.append("- Refer to the architecture diagram for component relationships")
        lines.append("- All IDs (FR-N, AC-N, BL-N, TD-N) cross-reference each other for traceability")

        return "\n".join(lines)
