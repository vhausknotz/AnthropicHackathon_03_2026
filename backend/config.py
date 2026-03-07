import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
CLAUDE_MODEL: str = os.getenv("CLAUDE_MODEL", "claude-sonnet-4-20250514")
CLAUDE_CODE_COMMAND: str = os.getenv("CLAUDE_CODE_COMMAND", "claude")
DATA_DIR: Path = Path(os.getenv("DATA_DIR", "./data/projects"))
ATTACHMENTS_DIR: Path = Path(os.getenv("ATTACHMENTS_DIR", "./data/attachments"))
IMPLEMENTATIONS_DIR: Path = Path(
    os.getenv("IMPLEMENTATIONS_DIR", "./data/implementations")
)
MAX_REFINEMENT_CYCLES: int = int(os.getenv("MAX_REFINEMENT_CYCLES", "2"))
PROMPTS_DIR: Path = Path(__file__).parent / "prompts"
