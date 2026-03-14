from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from app.services import ai_service

router = APIRouter()


class MatchScoreRequest(BaseModel):
    user_profile: dict
    job: dict


class RewriteBulletRequest(BaseModel):
    original: str
    job_description: str
    target_keywords: list[str]


class RewriteFullCVRequest(BaseModel):
    cv_bullets: list[str]
    job: dict
    missing_keywords: list[str]


class CoverLetterRequest(BaseModel):
    job: dict
    user_profile: dict
    writing_samples: list[str] = []   # empty = standard mode, populated = Ghost Writer


class InterviewPrepRequest(BaseModel):
    job: dict
    company_news: str = ""


class ParseCVRequest(BaseModel):
    raw_text: str


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/match-score")
def match_score(req: MatchScoreRequest):
    return ai_service.calculate_match_score(req.user_profile, req.job)


@router.post("/rewrite-bullet")
def rewrite_bullet(req: RewriteBulletRequest):
    return ai_service.rewrite_bullet(req.original, req.job_description, req.target_keywords)


@router.post("/rewrite-cv")
def rewrite_cv(req: RewriteFullCVRequest):
    return ai_service.rewrite_full_cv(req.cv_bullets, req.job, req.missing_keywords)


@router.post("/cover-letter")
def cover_letter(req: CoverLetterRequest):
    voice_fp = None
    if req.writing_samples:
        voice_fp = ai_service.analyze_writing_voice(req.writing_samples)

    text = ai_service.generate_cover_letter(req.job, req.user_profile, voice_fp)
    return {"cover_letter": text, "ghost_writer": bool(req.writing_samples)}


@router.post("/interview-prep")
def interview_prep(req: InterviewPrepRequest):
    questions = ai_service.generate_interview_questions(req.job, req.company_news)
    return {"questions": questions}


@router.post("/parse-cv")
def parse_cv(req: ParseCVRequest):
    return ai_service.parse_cv_text(req.raw_text)
