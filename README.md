# SDLC Planning Tool (Anthropic Hackathon March 2026)

An AI-powered Software Development Life Cycle (SDLC) planning workflow tool that takes a raw idea and orchestrates the generation of a complete project plan using Agentic AI.

## Pipeline Architecture
The tool moves through a deterministic pipeline of stages, allowing human-in-the-loop review and refinement at every step:
`Idea → Vision → Requirements → Architecture → Backlog → Tests → Implement`

## Features
- **Agentic Generation & Review**: Dedicated AI agents generate stage models and critique them for gaps, conflicts, and alignment.
- **Traceability**: Every requirement, architecture component, backlog item, and test definition traces back to upstream goals.
- **Cascading Updates**: When an upstream stage changes, an AI planner determines which downstream stages need to be regenerated.
- **Human-in-the-Loop Refinement**: Users can accept, edit, or chat with the AI to refine generated stages before moving forward.
- **Final Export**: Produces a unified Implementation Prompt for use with coding assistants.

- <img width="551" height="380" alt="image" src="https://github.com/user-attachments/assets/f48ed5d8-b724-4a09-a59c-5eb7a5ce0161" />

---

## How to Run

### Prerequisites
- Python 3.9+
- Node.js 18+
- An Anthropic API Key

### Setup & Start
1. Navigation to the project directory.
2. The project provides execution scripts (`start.ps1` for Windows, `start.sh` for macOS/Linux) which manage dependencies and start both backend and frontend automatically.
3. On the first run, the script will fail and tell you to configure your API key. It will create a `backend/.env` file from the example template.
4. Add your API key to `backend/.env`:
   ```env
   ANTHROPIC_API_KEY=sk-ant-api03...
   ```
5. Run the start script again:
   - **Windows (PowerShell):** `.\start.ps1`
   - **macOS / Linux:** `./start.sh`
6. The frontend will be available at `http://localhost:5173` and the backend at `http://localhost:8000`.

### Running Tests
To run the integration tests (which use a mocked Anthropic API and require no API key):
```bash
cd backend
python -m venv .venv
# Activate venv:
# Windows: .\.venv\Scripts\activate
# Mac/Linux: source .venv/bin/activate
pip install -r requirements.txt
python test_integration.py
```
