#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ] || [ ! -d web/node_modules ] || [ "${1:-}" = "--setup" ]; then
  uv sync --frozen --python 3.12
  npm --prefix web ci --no-audit --no-fund
fi
if [ ! -f web/dist/index.html ] || [ "${1:-}" = "--build" ] || [ "${1:-}" = "--setup" ]; then
  npm --prefix web run build
fi
exec .venv/bin/python -m uvicorn lab.server:app --host 127.0.0.1 --port "${RC_PORT:-8741}"
