#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CONFIG_PATH="$SCRIPT_DIR/app_config.json"
VENV_DIR="$SCRIPT_DIR/.venv"

if [[ ! -f "$CONFIG_PATH" ]]; then
  echo "Missing config file: $CONFIG_PATH" >&2
  exit 1
fi

PORT="$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1], "r", encoding="utf-8")); print(d["port"])' "$CONFIG_PATH")"

if [[ -z "$PORT" ]]; then
  echo "Config value 'port' is missing or empty in $CONFIG_PATH" >&2
  exit 1
fi

if [[ ! -d "$VENV_DIR" ]]; then
  python3 -m venv "$VENV_DIR"
fi

# shellcheck disable=SC1091
source "$VENV_DIR/bin/activate"
pip install -r "$SCRIPT_DIR/requirements.txt"

cd "$ROOT_DIR"
exec uvicorn SteppyWeb.src.main:app --host 0.0.0.0 --port "$PORT"
