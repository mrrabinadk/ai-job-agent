from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from app.config import get_settings
from supabase import create_client

router = APIRouter()


def get_supabase():
    s = get_settings()
    return create_client(s.supabase_url, s.supabase_service_role_key)


class CreateApplicationRequest(BaseModel):
    user_id: str
    job_id: str
    status: str = "saved"
    notes: str = ""


class UpdateStatusRequest(BaseModel):
    status: str
    notes: Optional[str] = None


@router.get("/")
def list_applications(user_id: str):
    """Get all applications for a user with job details joined."""
    db = get_supabase()
    result = (
        db.table("applications")
        .select("*, jobs(*)")
        .eq("user_id", user_id)
        .order("updated_at", desc=True)
        .execute()
    )
    return result.data


@router.post("/")
def create_application(req: CreateApplicationRequest):
    db = get_supabase()
    data = req.model_dump()
    data["updated_at"] = datetime.utcnow().isoformat()
    result = db.table("applications").upsert(data, on_conflict="user_id,job_id").execute()
    return result.data[0]


@router.patch("/{app_id}/status")
def update_status(app_id: str, req: UpdateStatusRequest):
    db = get_supabase()
    updates = {
        "status": req.status,
        "updated_at": datetime.utcnow().isoformat(),
    }
    if req.status == "applied":
        updates["applied_at"] = datetime.utcnow().isoformat()
    if req.notes is not None:
        updates["notes"] = req.notes

    result = db.table("applications").update(updates).eq("id", app_id).execute()
    if not result.data:
        raise HTTPException(404, "Application not found")
    return result.data[0]


@router.get("/{app_id}/interviews")
def get_interviews(app_id: str):
    db = get_supabase()
    result = db.table("interviews").select("*").eq("application_id", app_id).execute()
    return result.data


@router.post("/{app_id}/interviews")
def create_interview(app_id: str, body: dict):
    db = get_supabase()
    body["application_id"] = app_id
    result = db.table("interviews").insert(body).execute()
    return result.data[0]


@router.get("/kanban/{user_id}")
def kanban_view(user_id: str):
    """Return applications grouped by status for the kanban board."""
    db = get_supabase()
    result = (
        db.table("applications")
        .select("*, jobs(title, company, location, match_score, missing_keywords)")
        .eq("user_id", user_id)
        .order("updated_at", desc=True)
        .execute()
    )

    grouped: dict[str, list] = {
        "saved": [], "applied": [], "phone_screen": [],
        "interview": [], "offer": [], "rejected": [], "ghosted": []
    }
    for app in result.data:
        status = app.get("status", "saved")
        if status in grouped:
            grouped[status].append(app)

    return grouped
