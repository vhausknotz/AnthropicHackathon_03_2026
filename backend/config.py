import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
CLAUDE_MODEL: str = os.getenv("CLAUDE_MODEL", "claude-sonnet-4-20250514")
DATA_DIR: Path = Path(os.getenv("DATA_DIR", "./data/projects"))
MAX_REFINEMENT_CYCLES: int = int(os.getenv("MAX_REFINEMENT_CYCLES", "2"))
PROMPTS_DIR: Path = Path(__file__).parent / "prompts"
