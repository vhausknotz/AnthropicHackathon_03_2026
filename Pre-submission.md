# Pre-submission

## Project: SDLC Planning Tool
**Repository URL:** [Insert Public Repository URL Here]

## The Pitch

**"Garbage in, garbage out. We fix the input."**

Everyone's using AI coding agents (Claude Code, Cursor, Copilot) to build software. But the output is only as good as the prompt. If you give a coding agent a vague idea, you get vague code. Our tool ensures that what goes INTO a coding agent is a complete, consistent, airtight plan — so what comes OUT is actually good.

The tool takes a rough idea, walks the user through 6 planning stages with AI assistance, and at the end produces a structured implementation prompt that you hand off to any coding agent to build.

**Idea → Vision → Requirements → Architecture → Backlog → Tests → IMPLEMENT**

That last step is the payoff: a single "Implement" button that packages the entire approved plan into a structured prompt optimized for coding agents. Copy-paste it into Claude Code or Cursor and it has everything it needs.

## What stages are covered
The application models a complete planning phase of the Software Development Life Cycle (SDLC) by progressing through the following stages:
1. **Idea:** Capturing the core problem statement and context (supports document uploads).
2. **Vision:** Formulating problem statement, target users, value proposition, and overarching goals.
3. **Requirements:** Extracting detailed Functional and Non-Functional requirements that trace back to the vision goals.
4. **Architecture:** Proposing the system components, technology stack, and high-level data models tracing to requirements.
5. **Backlog:** Generating concrete, sized backlog items (stories/tasks) with acceptance criteria.
6. **Tests:** Defining BDD-style test scenarios to validate backlog items and requirements.
7. **Implement:** Building a comprehensive developer prompt for the coding phase based on all approved upstream models.

## What works
- **E2E Pipeline:** The system successfully transitions from a raw idea to a structured, traceable project plan and outputs a developer-ready implementation prompt.
- **Agentic Generation:** Stages are successfully generated as structured JSON (via Claude).
- **AI Review Loop:** Generated stages are automatically reviewed by a secondary agent that detects gaps, redundancies, conflicting requirements, and alignment issues.
- **Human-in-the-Loop Refinement:** We support direct user edits as well as a Chat Refiner agent where users can request changes in natural language.
- **Traceability:** Robust mapping from vision goals down to specific test cases and backlog items.
- **Cascading Updates:** A Planner agent determines the cascade impact. If an upstream stage (like Vision) is altered, dependent downstream stages are automatically flagged or regenerated.
- **Local Execution Scripts:** The frontend React SPA and FastAPI backend run concurrently using the provided `start.ps1` (Windows) or `start.sh` scripts.

## How Agentic AI is used
Our solution implements a multi-agent system powered by the Anthropic Claude API:
- **Generator Agent:** Contextualizes all current and prior approved stages, plus user-uploaded documents, to generate new components (e.g., converting Vision into specific Requirements) matching rigorous Pydantic schemas.
- **Reviewer Agent:** Operates as a critic. It evaluates the Generator's output for logical consistency, ensuring no functional gaps exist, and assigns severity classes (Error, Warning, Info) to any issues found.
- **Chat Refiner Agent:** Acts as a bridge between the user and the raw JSON data. It interprets natural language feedback (e.g., "Add a requirement for localization") and performs targeted mutations on the stage data without losing existing context.
- **Planner / Cascade Agent:** When changes occur mid-pipeline, this agent examines traceability matrices to intelligently decide which subsequent stages must be regenerated to maintain a coherent project state.

## How to run the solution
### Prerequisites
- Python 3.9+ for backend.
- Node.js 18+ for frontend.
- Valid `ANTHROPIC_API_KEY`.

### Steps
1. Navigate to the project root (`AnthropicHackathon_03_2026`).
2. Run the platform-specific wrapper script to install dependencies and execute both services:
   - **Windows:** run `.\start.ps1`
   - **macOS/Linux:** run `./start.sh`
3. On the first run, the script will gracefully exit and instruct you to provide your API key. It automatically creates a `.env` file in the `backend/` folder.
4. Open `backend/.env` and paste your key: `ANTHROPIC_API_KEY=sk-ant-api03...`
5. Rerun the start script. 
6. Access the UI at `http://localhost:5173`. The API will be running at `http://localhost:8000`.

*Note: Integration tests can be run without an API key by executing `python test_integration.py` inside the `backend` directory, as they use a mocked Anthropic client.*

## Known limitations
- The system requires a valid Anthropic API key; there is no free local model fallback.
- Large context windows (long document uploads) can take considerable time to process during stage generation.
- There is currently no multi-user authentication or persistent database (projects are stored locally as JSON state).
- The "Cascade" planner logic can sometimes override manual user edits in downstream stages if they conflict with upstream changes.
