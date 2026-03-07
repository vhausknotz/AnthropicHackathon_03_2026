#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

# ── Preflight checks ───────────────────────────────────────────────
if [ ! -f "$ROOT/backend/.env" ]; then
  cp "$ROOT/backend/.env.example" "$ROOT/backend/.env"
  echo "Created backend/.env from .env.example — add your ANTHROPIC_API_KEY."
  exit 1
fi

if ! grep -q 'ANTHROPIC_API_KEY=sk-' "$ROOT/backend/.env" 2>/dev/null; then
  echo "ERROR: Set your ANTHROPIC_API_KEY in backend/.env before starting."
  echo "       It should look like: ANTHROPIC_API_KEY=sk-ant-..."
  exit 1
fi

# ── Backend setup ──────────────────────────────────────────────────
if [ ! -d "$ROOT/backend/.venv" ]; then
  echo "Creating Python venv..."
  python3 -m venv "$ROOT/backend/.venv"
fi

echo "Installing backend dependencies..."
"$ROOT/backend/.venv/bin/pip" install -q -r "$ROOT/backend/requirements.txt"

# ── Frontend setup ─────────────────────────────────────────────────
if [ ! -d "$ROOT/frontend/node_modules" ]; then
  echo "Installing frontend dependencies..."
  (cd "$ROOT/frontend" && npm install)
fi

# ── Launch both ────────────────────────────────────────────────────
cleanup() {
  echo ""
  echo "Shutting down..."
  kill $BACKEND_PID $FRONTEND_PID 2>/dev/null
  wait $BACKEND_PID $FRONTEND_PID 2>/dev/null
}
trap cleanup EXIT INT TERM

echo ""
echo "Starting backend  → http://localhost:8000"
echo "Starting frontend → http://localhost:5173"
echo ""

(cd "$ROOT/backend" && "$ROOT/backend/.venv/bin/python" -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload) &
BACKEND_PID=$!

(cd "$ROOT/frontend" && npm run dev) &
FRONTEND_PID=$!

wait
