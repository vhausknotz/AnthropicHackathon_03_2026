# Implement To GitHub Manual Smoke Test

Use this checklist to validate the real demo path against your local `gh` and `claude` CLIs.

## Preconditions

- `gh auth status` succeeds
- `claude auth status` succeeds
- `git config --get user.name` returns a value
- `git config --get user.email` returns a value
- backend and frontend are running locally

## Smoke Test Steps

1. Create a fresh project in the UI.
2. Generate and approve `Vision`, `Requirements`, `Architecture`, `Backlog`, and `Tests`.
3. Click `Implement`.
4. Watch the active state progress through:
   - `Building implementation prompt`
   - `Checking GitHub, git, and Claude CLI`
   - `Creating or reusing GitHub repo`
   - `Preparing local workspace`
   - `Writing planning docs`
   - `Running Claude Code`
   - `Committing generated code`
5. Confirm the plan panel shows:
   - a GitHub repo URL
   - a commit SHA
   - execution logs
   - the generated implementation prompt
6. Open the new repo and verify it contains generated source files plus `docs/`.
7. Confirm the pushed repo `README.md` explains how to run the generated app.

## Expected Result

The project ends with `implement.runStatus = completed`, a populated `repoUrl`, and a non-empty `lastCommitSha`.

## Failure Notes

- If the run fails before repo creation, the UI should show an actionable CLI/auth error.
- If the run fails after repo creation, the plan panel logs should reveal the failing command.
