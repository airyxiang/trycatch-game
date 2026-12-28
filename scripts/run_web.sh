#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

PYTHON_BIN="${PYTHON_BIN:-python}"
UVICORN_HOST="${UVICORN_HOST:-127.0.0.1}"
UVICORN_PORT="${UVICORN_PORT:-8000}"

REDIS_HOST="${REDIS_HOST:-127.0.0.1}"
REDIS_PORT="${REDIS_PORT:-6379}"
export REDIS_URL="${REDIS_URL:-redis://${REDIS_HOST}:${REDIS_PORT}/0}"

echo "[1/3] Installing dependencies"
${PYTHON_BIN} -m pip install -r requirements.txt

echo "[2/3] Starting Redis (if needed)"
started_redis=0
if ! redis-cli -h "${REDIS_HOST}" -p "${REDIS_PORT}" ping >/dev/null 2>&1; then
  mkdir -p .dev/redis
  redis-server \
    --bind "${REDIS_HOST}" \
    --port "${REDIS_PORT}" \
    --daemonize yes \
    --pidfile "${ROOT_DIR}/.dev/redis/redis.pid" \
    --logfile "${ROOT_DIR}/.dev/redis/redis.log"
  started_redis=1
fi

cleanup() {
  if [[ "${started_redis}" == "1" ]]; then
    redis-cli -h "${REDIS_HOST}" -p "${REDIS_PORT}" shutdown >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

echo "[3/3] Starting web server at http://${UVICORN_HOST}:${UVICORN_PORT}/"
exec ${PYTHON_BIN} -m uvicorn webapp.app:app --reload --host "${UVICORN_HOST}" --port "${UVICORN_PORT}"

