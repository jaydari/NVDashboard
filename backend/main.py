import os
from pathlib import Path
from typing import List, Dict, Any, Optional
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, FileResponse
import httpx
from dotenv import load_dotenv
import logging

logging.basicConfig(level=os.getenv("LOG_LEVEL","INFO").upper(), format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("nvbugs")


load_dotenv()

# Get NVBUGS_TOKEN directly from environment
# VAULT_ADDR = os.getenv("VAULT_ADDR", default="https://prod.internal.vault.nvidia.com")
# VAULT_NAMESPACE = os.getenv("VAULT_NAMESPACE", default="swtegra-nvbugs-dash")  
# VAULT_TOKEN = os.getenv("VAULT_TOKEN")  
# VAULT_MOUNT = os.getenv("VAULT_MOUNT", "vault-astra")
# VAULT_SECRET_PATH = os.getenv("VAULT_SECRET_PATH", "path/secret")
# When using Astra's Vault integration, secrets are automatically extracted
# from Vault and made available as environment variables
# ArgoCD manifest shows both NVBUGS_TOKEN and _token are available
NVBUGS_TOKEN = os.getenv("NVBUGS_TOKEN") or os.getenv("_token")

def _mask(t): return (t[:4]+"..."+t[-4:]) if t and len(t)>8 else ("***" if t else "None")

# Debug logging to see which env var provided the token
if os.getenv("NVBUGS_TOKEN"):
    logger.info("NVBUGS_TOKEN loaded from 'NVBUGS_TOKEN' env var: %s", _mask(os.getenv("NVBUGS_TOKEN")))
elif os.getenv("_token"):
    logger.info("NVBUGS_TOKEN loaded from '_token' env var: %s", _mask(os.getenv("_token")))
else:
    logger.warning("NVBUGS_TOKEN not found in environment - API calls will fail")

# Use GetBugs_RW endpoint (Read-Write database) as workaround for corrupted RO database
# API_URL = "https://prod.api.nvidia.com/int/nvbugs/api/Search/GetBugs_RW"
# SAVED_SEARCH_URL = "https://nvbugsapi.nvidia.com/NVBugsWebServiceApi/api/Search/GetSavedSearchBugs_RW"
API_URL = "https://prod.api.nvidia.com/int/nvbugs/api/Search/GetBugs"
SAVED_SEARCH_URL = "https://nvbugsapi.nvidia.com/NVBugsWebServiceApi/api/Search/GetSavedSearchBugs"


# Support for platform path prefix (e.g., when deployed behind a reverse proxy)
BASE_PATH = os.getenv("BASE_PATH", "").rstrip("/")
ROOT_PATH = os.getenv("ROOT_PATH", BASE_PATH)  # Some platforms use ROOT_PATH

app = FastAPI(
    title="NVBugs Backend",
    root_path=ROOT_PATH,
    docs_url=f"{ROOT_PATH}/docs" if ROOT_PATH else "/docs",
    redoc_url=f"{ROOT_PATH}/redoc" if ROOT_PATH else "/redoc",
)

if ROOT_PATH:
    logger.info("FastAPI root_path configured: %s", ROOT_PATH)
else:
    logger.info("FastAPI root_path not configured (app expects to be hosted at /)")


@app.get("/api/health")
async def health():
    return {"status": "ok"}

@app.get("/api/debug/info")
async def debug_info():
    """Debug endpoint to check server configuration"""
    FRONTEND_DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
    info = {
        "status": "running",
        "main_py_location": str(Path(__file__).resolve()),
        "frontend_dist_path": str(FRONTEND_DIST),
        "frontend_dist_exists": FRONTEND_DIST.exists(),
        "working_directory": str(Path.cwd()),
    }
    if FRONTEND_DIST.exists():
        try:
            info["dist_files"] = [f.name for f in FRONTEND_DIST.iterdir()]
            info["dist_file_count"] = len(list(FRONTEND_DIST.iterdir()))
            # Check if index.html exists
            index_path = FRONTEND_DIST / "index.html"
            info["index_html_exists"] = index_path.exists()
            if index_path.exists():
                info["index_html_size"] = index_path.stat().st_size
        except Exception as e:
            info["error_reading_dist"] = str(e)
    return info

@app.get("/api/test-module")
async def test_module(
    module: str = Query("AI - Riva - Speech Skills"),
    field_name: str = Query("ModuleName")
):
    """Test endpoint to see what the NVBugs API returns for different search criteria"""
    if not NVBUGS_TOKEN:
        raise HTTPException(status_code=500, detail="NVBUGS_TOKEN not configured - check Astra Vault integration")
    
    headers = {
        "Authorization": f"Bearer {NVBUGS_TOKEN}",
        "Content-Type": "application/json",
        "Accept": "application/json"
    }
    
    # Try different search strategies
    search_data = [{"FieldName": field_name, "FieldValue": module}]
    
    async with httpx.AsyncClient(timeout=httpx.Timeout(10.0)) as client:
        # Test 1: With field specified
        r1 = await client.post(API_URL, headers=headers, json=search_data, params={"page": 1, "limit": 10})
        
        # Test 2: Empty search (get all bugs, then filter)
        r2 = await client.post(API_URL, headers=headers, json=[], params={"page": 1, "limit": 10})
        
        return {
            "test1_with_field": {
                "search_data": search_data,
                "status_code": r1.status_code,
                "response": r1.json() if r1.status_code == 200 else r1.text
            },
            "test2_empty_search": {
                "search_data": [],
                "status_code": r2.status_code,
                "response": r2.json() if r2.status_code == 200 else r2.text
            }
        }

@app.get("/api/debug/token-source")
async def token_source():
    # Token is loaded from environment by Astra's Vault integration
    return {"source": ("environment" if NVBUGS_TOKEN else None), "configured": bool(NVBUGS_TOKEN)}

@app.get("/api/bugs/saved-search")
async def get_bugs_by_saved_search(
    search_id: int = Query(..., description="Saved Search ID from NVBugs"),
    limit: int = Query(500, ge=1, le=1000)
):
    """Fetch bugs from a saved search (User View/Watchlist)"""
    if not NVBUGS_TOKEN:
        raise HTTPException(status_code=500, detail="NVBUGS_TOKEN not configured - check Astra Vault integration")
    
    logger.info("Using NVBUGS_TOKEN: %s", _mask(NVBUGS_TOKEN))
    
    headers = {
        "Authorization": f"Bearer {NVBUGS_TOKEN}",
        "Accept": "application/json"
    }
    
    logger.info("Fetching bugs from saved search ID: %d", search_id)
    
    # Per official docs: Simple GET with just id parameter
    params = {"id": search_id}
    logger.info("Making GET request: %s with params=%s", SAVED_SEARCH_URL, params)
    
    async with httpx.AsyncClient(timeout=httpx.Timeout(connect=10.0, read=30.0, write=30.0, pool=30.0)) as client:
        r = await client.get(SAVED_SEARCH_URL, headers=headers, params=params)
        
        if r.status_code != 200:
            error_detail = f"NVBugs API error: {r.text[:200]}"
            logger.error("Saved search request failed: status=%d, detail=%s", r.status_code, error_detail)
            raise HTTPException(status_code=r.status_code, detail=error_detail)
        
        data = r.json()
        all_bugs = data.get("ReturnValue", [])
        total_count = data.get("TotalCount", 0)
        
        logger.info("Saved search returned %d bugs (TotalCount: %d)", len(all_bugs), total_count)
    
    # Apply client-side limit if requested
    result_bugs = all_bugs[:limit]
    logger.info("Returning %d bugs from saved search %d", len(result_bugs), search_id)
    
    return {
        "bugs": result_bugs,
        "total": len(result_bugs),
        "search_id": search_id,
        "is_sample_data": False
    }

@app.get("/api/bugs")

async def get_bugs(module: str = Query(...), limit: int = Query(100, ge=1, le=1000)):
    # Token is provided by Astra's Vault integration in ENV
    if not NVBUGS_TOKEN:
        raise HTTPException(status_code=500, detail="NVBUGS_TOKEN not configured - check Astra Vault integration")
    
    logger.info("Using NVBUGS_TOKEN: %s", _mask(NVBUGS_TOKEN))

    headers = {
        "Authorization": f"Bearer {NVBUGS_TOKEN}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "NVBugs-Dashboard/2.0",
        "X-Requested-With": "XMLHttpRequest"
    }

    search_data = [{"FieldName": "ModuleName", "FieldValue": module}]
    logger.info("Search params: module='%s', limit=%d", module, limit)
    logger.info("Search data payload: %s", search_data)

    all_bugs: List[Dict[str, Any]] = []
    page = 1
    page_size = min(100, limit) 

    # Specify all timeout components to satisfy httpx 0.27+ requirements
    # Increased timeouts for slow NVBugs API responses
    async with httpx.AsyncClient(timeout=httpx.Timeout(connect=10.0, read=90.0, write=90.0, pool=90.0)) as client:
        while len(all_bugs) < limit:
            params = {"page": page, "limit": page_size}
            logger.info("Making request: POST %s with params=%s, json=%s", API_URL, params, search_data)
            logger.info("Headers (masked): %s", {k: (v if k != "Authorization" else _mask(v)) for k, v in headers.items()})
            
            try:
                r = await client.post(API_URL, headers=headers, json=search_data, params=params)
            except httpx.ReadTimeout:
                logger.error("Request timeout on page %d. API took longer than 30 seconds to respond.", page)
                raise HTTPException(status_code=504, detail=f"NVBugs API timeout on page {page}. Try reducing the limit or try again later.")
            except httpx.RequestError as e:
                logger.error("Network error during request: %s", str(e))
                raise HTTPException(status_code=503, detail=f"Network error contacting NVBugs API: {str(e)}")
            
            if r.status_code != 200:
                error_detail = f"NVBugs API error: {r.text[:200]}"
                logger.error("NVBugs API request failed: status=%d, detail=%s", r.status_code, error_detail)
                raise HTTPException(status_code=r.status_code, detail=error_detail)
            data = r.json()
            # Debug: Log full response structure on first page
            if page == 1:
                logger.info("API Response keys: %s", list(data.keys()) if isinstance(data, dict) else "not a dict")
                logger.info("API Response sample: %s", str(data)[:500])
            page_bugs = data.get("ReturnValue", [])
            logger.info("Page %d: Got %d bugs from ReturnValue", page, len(page_bugs) if page_bugs else 0)
            if not page_bugs:
                break
            # Debug: Log first bug structure
            if page == 1 and page_bugs:
                logger.info("First bug keys: %s", list(page_bugs[0].keys()) if page_bugs else "empty")
                logger.info("Sample bug: %s", str(page_bugs[0])[:300])
            all_bugs.extend(page_bugs)
            if len(page_bugs) < page_size:
                break
            page += 1

    result_bugs = all_bugs[:limit]
    logger.info("Returning %d bugs (requested limit: %d, fetched: %d)", len(result_bugs), limit, len(all_bugs))
    
    # If no bugs found and fallback enabled, use sample data
    
    if len(result_bugs) == 0:
        logger.warning("No bugs found for module: %s", module)
    
    return {"bugs": result_bugs, "total": len(result_bugs), "module": module, "is_sample_data": False}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=5174)

# Serve frontend static files - MUST be at the end to not override API routes
FRONTEND_DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
logger.info("Looking for frontend dist at: %s", FRONTEND_DIST)
logger.info("Frontend dist exists: %s", FRONTEND_DIST.exists())

if FRONTEND_DIST.exists():
    logger.info("Mounting static files from: %s", FRONTEND_DIST)
    try:
        # List files to verify
        dist_files = list(FRONTEND_DIST.iterdir())
        logger.info("Files in dist: %s", [f.name for f in dist_files[:10]])
        
        # Important: Mount static files LAST so API routes take precedence
        # This serves the entire dist directory including index.html and assets
        # The html=True parameter enables SPA fallback to index.html
        app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
        
        logger.info("✓ Frontend static files mounted at / with SPA fallback")
    except Exception as e:
        logger.error("Failed to mount static files: %s", str(e), exc_info=True)
else:
    logger.warning("⚠ Frontend dist directory not found at %s - frontend will not be available", FRONTEND_DIST)
    
    @app.get("/")
    async def root_fallback():
        return HTMLResponse(
            "<h1>NVBugs Dashboard</h1>"
            "<p>Frontend not available. API is running at <a href='/api/health'>/api/health</a></p>"
            "<p>Debug info: <a href='/api/debug/info'>/api/debug/info</a></p>",
            status_code=503
        )
