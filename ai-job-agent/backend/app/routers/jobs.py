from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import BaseModel
from app.services.scraper_service import scrape_all_platforms, score_and_filter_jobs
from app.config import get_settings
from supabase import create_client

router = APIRouter()


def get_supabase():
    s = get_settings()
    return create_client(s.supabase_url, s.supabase_service_role_key)


class ScrapeRequest(BaseModel):
    query: str
    location: str = ""
    min_score: float = 50.0
    max_per_source: int = 15
    user_profile: dict = {}


@router.post("/scrape")
async def scrape_jobs(req: ScrapeRequest):
    """Scrape jobs from all platforms, score against profile, and store new ones."""
    raw_jobs = await scrape_all_platforms(req.query, req.location, req.max_per_source)

    if req.user_profile:
        jobs = await score_and_filter_jobs(raw_jobs, req.user_profile, req.min_score)
    else:
        jobs = raw_jobs

    if not jobs:
        return {"inserted": 0, "jobs": []}

    db = get_supabase()
    # Upsert — skip duplicates by url
    result = db.table("jobs").upsert(jobs, on_conflict="url", ignore_duplicates=True).execute()

    return {"inserted": len(jobs), "jobs": jobs[:20]}  # return first 20


@router.get("/")
def list_jobs(
    min_score: float = Query(0),
    limit: int = Query(50),
    source: str = Query(None),
):
    """Fetch stored jobs, optionally filtered."""
    db = get_supabase()
    query = db.table("jobs").select("*").order("match_score", desc=True).limit(limit)

    if min_score > 0:
        query = query.gte("match_score", min_score)
    if source:
        query = query.eq("source", source)

    result = query.execute()
    return result.data


@router.get("/{job_id}")
def get_job(job_id: str):
    db = get_supabase()
    result = db.table("jobs").select("*").eq("id", job_id).single().execute()
    if not result.data:
        raise HTTPException(404, "Job not found")
    return result.data
