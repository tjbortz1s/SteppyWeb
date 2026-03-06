#!/usr/bin/env bash
set -euo pipefail

# Deploy FastAPI wrapper files for SteppyWeb with scp.
# Usage:
#   ./deploy_steppyweb.sh
#   ./deploy_steppyweb.sh <user@ip> [remote_dir]
#   ./deploy_steppyweb.sh --frontend-only [user@ip] [remote_dir]

LOCAL_PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_ONLY="0"

if [[ "${1:-}" == "--frontend-only" ]]; then
  FRONTEND_ONLY="1"
  shift
fi

REMOTE_TARGET="${1:-}"
if [[ -z "$REMOTE_TARGET" ]]; then
  read -r -p "Enter remote SSH target (user@ip): " REMOTE_TARGET
fi

if [[ "$REMOTE_TARGET" != *@* ]]; then
  echo "Invalid target '$REMOTE_TARGET'. Expected format: user@ip" >&2
  exit 1
fi

REMOTE_USER="${REMOTE_TARGET%@*}"
REMOTE_DIR="${2:-/home/${REMOTE_USER}/SteppyWeb}"

if [[ ! -d "$LOCAL_PROJECT_DIR" ]]; then
  echo "Local project not found: $LOCAL_PROJECT_DIR" >&2
  exit 1
fi

echo "Deploying from: $LOCAL_PROJECT_DIR"
echo "Deploying to:   ${REMOTE_TARGET}:${REMOTE_DIR}"

if [[ ! -d "$LOCAL_PROJECT_DIR/SteppyWebFrontend" ]]; then
  echo "Missing frontend directory: $LOCAL_PROJECT_DIR/SteppyWebFrontend" >&2
  exit 1
fi

echo "Building frontend and copying artifacts into SteppyWeb/ ..."
(
  cd "$LOCAL_PROJECT_DIR/SteppyWebFrontend"
  npm run build
  npm run publish
)

if [[ "$FRONTEND_ONLY" == "1" ]]; then
  if [[ ! -f "$LOCAL_PROJECT_DIR/SteppyWeb/index.html" ]]; then
    echo "Missing SteppyWeb/index.html in $LOCAL_PROJECT_DIR" >&2
    exit 1
  fi

  if [[ ! -f "$LOCAL_PROJECT_DIR/SteppyWeb/index.js" ]]; then
    echo "Missing SteppyWeb/index.js in $LOCAL_PROJECT_DIR" >&2
    exit 1
  fi

  (
    cd "$LOCAL_PROJECT_DIR/SteppyWeb"
    TAR_FILES=(index.html index.js)
    if [[ -f "index.css" ]]; then
      TAR_FILES+=(index.css)
    fi
    tar -czf - "${TAR_FILES[@]}"
  ) | ssh "${REMOTE_TARGET}" "\
    set -euo pipefail; \
    mkdir -p '${REMOTE_DIR}'; \
    tar -xzf - -C '${REMOTE_DIR}'"

  echo "Frontend-only deploy complete."
  exit 0
fi

if [[ ! -f "$LOCAL_PROJECT_DIR/SteppyWeb/src/main.py" ]]; then
  echo "Missing SteppyWeb/src/main.py in $LOCAL_PROJECT_DIR" >&2
  exit 1
fi

if [[ ! -f "$LOCAL_PROJECT_DIR/SteppyWeb/requirements.txt" ]]; then
  echo "Missing SteppyWeb/requirements.txt in $LOCAL_PROJECT_DIR" >&2
  exit 1
fi

# Preserve remote config if it already exists.
TEMP_CONFIG_BAK=".app_config.keep.$$"

(
  cd "$LOCAL_PROJECT_DIR/SteppyWeb"
  TAR_FILES=(
    requirements.txt
    README.md
    __init__.py
    src/main.py
    src/generation_index.py
    src/__init__.py
    index.html
    app_config.json
    run_app.sh
  )
  if [[ -f "index.js" ]]; then
    TAR_FILES+=(index.js)
  fi
  if [[ -f "index.css" ]]; then
    TAR_FILES+=(index.css)
  fi
  tar -czf - "${TAR_FILES[@]}"
) | ssh "${REMOTE_TARGET}" "\
  set -euo pipefail; \
  mkdir -p '${REMOTE_DIR}' '${REMOTE_DIR}/src'; \
  if [ -f '${REMOTE_DIR}/app_config.json' ]; then \
    cp '${REMOTE_DIR}/app_config.json' '${REMOTE_DIR}/${TEMP_CONFIG_BAK}'; \
  fi; \
  tar -xzf - -C '${REMOTE_DIR}'; \
  if [ -f '${REMOTE_DIR}/${TEMP_CONFIG_BAK}' ]; then \
    mv '${REMOTE_DIR}/${TEMP_CONFIG_BAK}' '${REMOTE_DIR}/app_config.json'; \
  fi; \
  chmod +x '${REMOTE_DIR}/run_app.sh'"

echo "Deploy complete."
echo "Next on remote (${REMOTE_TARGET}):"
echo "  cd ${REMOTE_DIR}"
echo "  ./run_app.sh"
