"""
Demo server that serves sample data from CSV
For demonstration purposes only - does NOT modify production code
Run with: python demo_server.py
"""

import csv
from pathlib import Path
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import uvicorn

app = FastAPI(title="NVBugs Demo Server")

# Enable CORS for local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Path to sample data (up to AIatWork root)
SAMPLE_DATA_PATH = Path(__file__).resolve().parents[2] / "nvbugs_sample_data.csv"

def load_sample_data():
    """Load bugs from CSV"""
    bugs = []
    with open(SAMPLE_DATA_PATH, 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            bugs.append(row)
    return bugs

@app.get("/api/bugs")
async def get_bugs(module: str = Query(...), limit: int = Query(100)):
    """Return sample data"""
    all_bugs = load_sample_data()
    
    # Filter by module if it matches
    filtered = [b for b in all_bugs if b.get("ModuleName") == module]
    
    # If no match, return all (for demo)
    if not filtered:
        filtered = all_bugs
    
    return {
        "bugs": filtered[:limit],
        "total": len(filtered),
        "module": module,
        "is_sample_data": True
    }

@app.get("/api/health")
async def health():
    return {"status": "ok", "mode": "demo"}

# Mount frontend static files last (so API routes take precedence)
FRONTEND_DIST = Path(__file__).resolve().parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")

if __name__ == "__main__":
    print("🎭 Starting DEMO server with sample data...")
    print(f"📁 Loading from: {SAMPLE_DATA_PATH}")
    print("🌐 Access at: http://localhost:5279")
    print("⚠️  This is DEMO MODE - using sample CSV data only")
    if FRONTEND_DIST.exists():
        print("✅ Frontend found - serving UI")
    else:
        print("⚠️  Frontend not built - run 'npm run build' in frontend/")
    uvicorn.run(app, host="0.0.0.0", port=5279)

