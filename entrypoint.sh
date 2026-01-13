#!/bin/bash
set -e

# Container always runs on port 5174 internally
# Platform handles external port mapping
PORT=5174
HOST=${HOST:-0.0.0.0}
WORKERS=${WORKERS:-1}

echo "========================================="
echo "NVDash Vite Dashboard Starting..."
echo "========================================="
echo "Host: ${HOST}"
echo "Port: ${PORT}"
echo "Workers: ${WORKERS}"
echo "Log level: ${LOG_LEVEL:-INFO}"
echo "Working directory: $(pwd)"
echo "========================================="

# Check if frontend dist exists
if [ -d "/app/frontend/dist" ]; then
    echo "✓ Frontend dist found at /app/frontend/dist"
    DIST_FILES=$(ls -la /app/frontend/dist 2>/dev/null | wc -l)
    echo "  Files in dist: ${DIST_FILES}"
else
    echo "⚠ WARNING: Frontend dist not found at /app/frontend/dist"
    echo "  Frontend may not be available"
fi

# Check if backend exists
if [ -f "/app/backend/main.py" ]; then
    echo "✓ Backend main.py found at /app/backend/main.py"
else
    echo "✗ ERROR: Backend main.py not found!"
    echo "  Expected location: /app/backend/main.py"
    ls -la /app/ 2>/dev/null || true
    exit 1
fi

# Check environment variables
echo "========================================="
echo "Environment Check:"
echo "  VAULT_ADDR: ${VAULT_ADDR:-not set}"
echo "  VAULT_NAMESPACE: ${VAULT_NAMESPACE:-not set}"
echo "  VAULT_TOKEN: ${VAULT_TOKEN:+***set***}"
echo "  BASE_PATH: ${BASE_PATH:-not set}"
echo "  ROOT_PATH: ${ROOT_PATH:-not set}"
echo "========================================="

# Start the application
echo "Starting uvicorn..."
# Convert LOG_LEVEL to lowercase for uvicorn
LOG_LEVEL_LOWER=$(echo "${LOG_LEVEL:-info}" | tr '[:upper:]' '[:lower:]')
exec uvicorn backend.main:app \
    --host "${HOST}" \
    --port "${PORT}" \
    --workers "${WORKERS}" \
    --timeout-keep-alive 75 \
    --log-level "${LOG_LEVEL_LOWER}"

