from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from datetime import datetime
from app.config import get_settings
from app.services.ai_service import parse_cv_text
from supabase import create_client

router = APIRouter()


def get_supabase():
    s = get_settings()
    return create_client(s.supabase_url, s.supabase_service_role_key)


class UpdateProfileRequest(BaseModel):
    user_id: str
    skills: list[str] = []
    target_roles: list[str] = []
    location: str = ""
    years_experience: int = 0
    master_cv_json: dict = {}


class CVTextRequest(BaseModel):
    user_id: str
    raw_cv_text: str


class WritingSampleRequest(BaseModel):
    user_id: str
    content: str
    label: str = ""


@router.get("/{user_id}")
def get_profile(user_id: str):
    db = get_supabase()
    result = db.table("user_profiles").select("*").eq("user_id", user_id).execute()
    return result.data[0] if result.data else {}


@router.put("/")
def update_profile(req: UpdateProfileRequest):
    db = get_supabase()
    data = req.model_dump()
    data["updated_at"] = datetime.utcnow().isoformat()
    result = db.table("user_profiles").upsert(data, on_conflict="user_id").execute()
    return result.data[0]


@router.post("/parse-cv")
def upload_and_parse_cv(req: CVTextRequest):
    """Parse raw CV text and save to user profile."""
    parsed = parse_cv_text(req.raw_cv_text)

    db = get_supabase()
    db.table("user_profiles").upsert({
        "user_id": req.user_id,
        "master_cv_json": parsed,
        "skills": parsed.get("skills", []),
        "years_experience": parsed.get("years_experience", 0),
        "updated_at": datetime.utcnow().isoformat(),
    }, on_conflict="user_id").execute()

    return parsed


@router.get("/{user_id}/writing-samples")
def list_writing_samples(user_id: str):
    db = get_supabase()
    return db.table("writing_samples").select("*").eq("user_id", user_id).execute().data


@router.post("/writing-samples")
def add_writing_sample(req: WritingSampleRequest):
    db = get_supabase()
    result = db.table("writing_samples").insert(req.model_dump()).execute()
    return result.data[0]


@router.delete("/writing-samples/{sample_id}")
def delete_writing_sample(sample_id: str):
    db = get_supabase()
    db.table("writing_samples").delete().eq("id", sample_id).execute()
    return {"deleted": sample_id}
