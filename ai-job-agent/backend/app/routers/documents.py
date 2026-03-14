from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.config import get_settings
from supabase import create_client

router = APIRouter()


def get_supabase():
    s = get_settings()
    return create_client(s.supabase_url, s.supabase_service_role_key)


class GenerateDocsRequest(BaseModel):
    application_id: str
    job: dict
    user_profile: dict
    writing_samples: list[str] = []


@router.post("/generate")
def generate_documents(req: GenerateDocsRequest):
    """Generate CV PDF + cover letter PDF for an application."""
    import tempfile
    import os
    from app.services.ai_service import (
        analyze_writing_voice, generate_cover_letter, rewrite_full_cv
    )
    from app.services.document_service import render_cv_pdf, render_cover_letter_pdf

    cv_data = req.user_profile.get("master_cv_json", {})
    if not cv_data:
        raise HTTPException(400, "No master CV on profile")

    # 1. Rewrite CV bullets for this job
    bullets_flat = [b for exp in cv_data.get("experience", []) for b in exp.get("bullets", [])]
    missing_kw = req.job.get("missing_keywords", [])

    if bullets_flat and missing_kw:
        rewrites = rewrite_full_cv(bullets_flat, req.job, missing_kw)
        # Apply rewrites back to cv_data
        i = 0
        for exp in cv_data.get("experience", []):
            new_bullets = []
            for _ in exp.get("bullets", []):
                if i < len(rewrites):
                    new_bullets.append(rewrites[i].get("rewritten", _))
                    i += 1
                else:
                    new_bullets.append(_)
            exp["bullets"] = new_bullets

    # 2. Cover letter
    voice_fp = analyze_writing_voice(req.writing_samples) if req.writing_samples else None
    cl_text = generate_cover_letter(req.job, req.user_profile, voice_fp)

    # 3. Render PDFs to temp dir
    with tempfile.TemporaryDirectory() as tmpdir:
        cv_path = os.path.join(tmpdir, "cv.pdf")
        cl_path = os.path.join(tmpdir, "cover_letter.pdf")

        render_cv_pdf(cv_data, cv_path)
        render_cover_letter_pdf(cv_data, req.job, cl_text, cl_path)

        # 4. Upload to Supabase Storage
        db = get_supabase()
        app_id = req.application_id
        bucket = "documents"

        with open(cv_path, "rb") as f:
            db.storage.from_(bucket).upload(
                f"{app_id}/cv.pdf", f.read(),
                {"contentType": "application/pdf", "upsert": "true"}
            )
        with open(cl_path, "rb") as f:
            db.storage.from_(bucket).upload(
                f"{app_id}/cover_letter.pdf", f.read(),
                {"contentType": "application/pdf", "upsert": "true"}
            )

    base_url = f"{get_settings().supabase_url}/storage/v1/object/public/{bucket}"
    cv_url = f"{base_url}/{app_id}/cv.pdf"
    cl_url = f"{base_url}/{app_id}/cover_letter.pdf"

    # 5. Record in documents table
    db.table("documents").upsert([
        {"application_id": app_id, "type": "cv", "storage_url": cv_url, "content_text": ""},
        {"application_id": app_id, "type": "cover_letter", "storage_url": cl_url, "content_text": cl_text},
    ]).execute()

    return {
        "cv_url": cv_url,
        "cover_letter_url": cl_url,
        "cover_letter_text": cl_text,
    }


@router.get("/{application_id}")
def list_documents(application_id: str):
    db = get_supabase()
    result = db.table("documents").select("*").eq("application_id", application_id).execute()
    return result.data
