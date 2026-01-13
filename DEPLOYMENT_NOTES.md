# Deployment Notes for nvdash-vite:2.8.9

## Fixed Issues

### 1. ✅ Docker Build Issues
- Removed problematic `syntax=docker/dockerfile:1.7` directive
- Added proper entrypoint script with diagnostics
- Fixed file permissions for non-root user

### 2. ✅ 5XX Errors
- Reduced workers from 2 to 1 to avoid race conditions with Vault token loading
- Increased health check start period from 5s to 40s
- Added comprehensive startup logging

### 3. ✅ 404 Errors (Frontend Assets)
- **Root Cause**: Platform hosts app under a subpath (e.g., `/nvdashvite/`)
- **Fix**: Configured Vite to use relative paths (`./assets/...` instead of `/assets/...`)
- **Backend Fix**: Added support for `ROOT_PATH` environment variable

## Changes Made

### Frontend (`vite.config.ts`)
```typescript
base: './', // Use relative paths for assets
```
- Assets now load from relative paths, works with any base path
- Frontend rebuilt and included in Docker image

### Backend (`main.py`)
```python
ROOT_PATH = os.getenv("ROOT_PATH", os.getenv("BASE_PATH", ""))
app = FastAPI(root_path=ROOT_PATH)
```
- Supports platform path prefixes
- Logs root_path on startup for debugging

### New Diagnostic Endpoints
- `/api/debug/info` - Shows server configuration, file paths, and frontend status
- `/api/health` - Health check endpoint

## Environment Variables

### Required
- `VAULT_TOKEN` - Vault authentication token
- `VAULT_ADDR` - Vault server (default: https://prod.internal.vault.nvidia.com)
- `VAULT_NAMESPACE` - Vault namespace (default: swtegra-nvbugs-dash)

### Optional
- `ROOT_PATH` - Base path for reverse proxy (e.g., `/nvdashvite`)
- `BASE_PATH` - Alternative to ROOT_PATH (fallback)
- `LOG_LEVEL` - Logging level (default: INFO)
- `WORKERS` - Number of uvicorn workers (default: 1)

## Building and Deploying

### 1. Build Docker Image
```bash
cd /Users/jaydar/AIatWork/Ai-Work/vite_dashboard
docker build --platform linux/amd64 -t nvdash-vite:2.8.9 .
```

### 2. Test Locally
```bash
docker run -p 5174:5174 \
  -e VAULT_TOKEN="your-token" \
  -e VAULT_ADDR="https://prod.internal.vault.nvidia.com" \
  -e VAULT_NAMESPACE="swtegra-nvbugs-dash" \
  nvdash-vite:2.8.9
```

Check these URLs:
- http://localhost:5174/ - Dashboard UI
- http://localhost:5174/api/health - Health check
- http://localhost:5174/api/debug/info - Diagnostic info

### 3. Push to Artifactory
```bash
docker tag nvdash-vite:2.8.9 your-artifactory-url/nvdash-vite:2.8.9
docker push your-artifactory-url/nvdash-vite:2.8.9
```

### 4. Deploy to Platform
After deployment, check the logs for:
```
=========================================
NVDash Vite Dashboard Starting...
=========================================
Host: 0.0.0.0
Port: 5174
Workers: 1
Log level: INFO
Working directory: /app
=========================================
✓ Frontend dist found at /app/frontend/dist
  Files in dist: 5
✓ Backend main.py found at /app/backend/main.py
=========================================
Environment Check:
  VAULT_ADDR: https://prod.internal.vault.nvidia.com
  VAULT_NAMESPACE: swtegra-nvbugs-dash
  VAULT_TOKEN: ***set***
  BASE_PATH: not set
  ROOT_PATH: not set
=========================================
FastAPI root_path configured: <path> (or "not configured")
```

### 5. Troubleshooting

#### If you still get 404 errors:
1. Visit `/api/debug/info` to check server configuration
2. Check platform logs for the `ROOT_PATH` value
3. If the platform sets a custom env var for base path, set it manually:
   - Example: `ROOT_PATH=/nvdashvite` or `BASE_PATH=/nvdashvite`
4. Check browser developer console to see what URLs are failing

#### If you get 5XX errors:
1. Check that `VAULT_TOKEN` is set correctly
2. Verify Vault connectivity from the platform
3. Check application logs for startup errors
4. Verify the health check is passing: `/api/health`

#### If frontend doesn't load:
1. Check `/api/debug/info` endpoint
2. Verify `frontend_dist_exists: true`
3. Check that files are listed in `dist_files`

## Architecture

```
Container Structure:
/app/
├── backend/
│   └── main.py           # FastAPI application
├── frontend/
│   └── dist/            # Built Vite/React app
│       ├── index.html   # Entry point (relative paths)
│       └── assets/      # JS/CSS bundles
├── entrypoint.sh        # Startup script with diagnostics
└── requirements.txt     # Python dependencies
```

## Port Configuration
- Container always runs on port 5174 internally
- Platform handles external port mapping
- Health check configured for port 5174

## Security
- Runs as non-root user `appuser`
- Vault tokens loaded securely
- No sensitive data in logs (tokens masked)

## Version Info
- Version: 2.8.9
- Python: 3.11-slim
- Node: 20-alpine (build stage)
- FastAPI: 0.115.0
- React: 18.3.1
- Vite: 7.1.9





