
# # Usage: ./start-dev.sh
#!/bin/bash
set -euo pipefail

ROOT_DIR=$(cd "$(dirname "$0")" && pwd)
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

# Set Vault env in terminal vars 
export VAULT_ADDR="https://prod.internal.vault.nvidia.com"
export VAULT_NAMESPACE="swtegra-nvbugs-dash"
export VAULT_TOKEN="$(cat ~/.vault-token)"
export VAULT_MOUNT="vault-astra"
export VAULT_SECRET_PATH="path/secret"

# Ensure backend venv and deps
cd "$BACKEND_DIR"
if [ ! -d .venv ]; then
  python3 -m venv .venv
fi
source .venv/bin/activate
pip install -q -r requirements.txt

# Start backend
echo "Starting backend on http://localhost:5174 ..."
uvicorn main:app --host 0.0.0.0 --port 5174 &
BACKEND_PID=$!

cleanup() {
  echo "\n Stopping backend (pid $BACKEND_PID) ..."
  kill $BACKEND_PID 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# Start frontend
cd "$FRONTEND_DIR"
if [ ! -d node_modules ]; then
  echo "Installing frontend deps..."
  npm install --silent
fi

echo "Starting frontend on http://localhost:5173 ..."
npm run dev
