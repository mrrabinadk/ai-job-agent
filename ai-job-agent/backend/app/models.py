"""
Supabase table definitions as Pydantic models.
Run the SQL in /scripts/schema.sql to create these tables.
"""
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from enum import Enum
import uuid


class ApplicationStatus(str, Enum):
    SCRAPED = "scraped"
    SAVED = "saved"
    APPLIED = "applied"
    PHONE_SCREEN = "phone_screen"
    INTERVIEW = "interview"
    OFFER = "offer"
    REJECTED = "rejected"
    GHOSTED = "ghosted"


class DocumentType(str, Enum):
    CV = "cv"
    COVER_LETTER = "cover_letter"


class JobSource(str, Enum):
    GOOGLE = "google"
    LINKEDIN = "linkedin"
    INDEED = "indeed"
    GLASSDOOR = "glassdoor"
    MANUAL = "manual"


# ── Jobs ──────────────────────────────────────────────────────────────────────

class Job(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    company: str
    location: str
    description: str
    source: JobSource
    url: str
    match_score: Optional[float] = None
    missing_keywords: list[str] = []
    matching_keywords: list[str] = []
    scraped_at: datetime = Field(default_factory=datetime.utcnow)


# ── User profile ──────────────────────────────────────────────────────────────

class UserProfile(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    master_cv_json: dict = {}       # structured CV data
    skills: list[str] = []
    target_roles: list[str] = []
    location: str = ""
    years_experience: int = 0
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class WritingSample(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    content: str
    label: str = ""                 # e.g. "email", "blog post", "slack message"
    created_at: datetime = Field(default_factory=datetime.utcnow)


# ── Applications ──────────────────────────────────────────────────────────────

class Application(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    job_id: str
    status: ApplicationStatus = ApplicationStatus.SAVED
    keyword_gap_count: int = 0
    notes: str = ""
    applied_at: Optional[datetime] = None
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class Document(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    application_id: str
    type: DocumentType
    storage_url: str
    content_text: str = ""          # raw text for re-editing
    generated_at: datetime = Field(default_factory=datetime.utcnow)


class Interview(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    application_id: str
    scheduled_at: Optional[datetime] = None
    stage: str = ""                 # e.g. "phone_screen", "technical", "system_design"
    prep_questions: list[str] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)


class EmailEvent(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    application_id: str
    email_subject: str
    email_from: str
    detected_status: ApplicationStatus
    gmail_message_id: str = ""
    received_at: datetime = Field(default_factory=datetime.utcnow)
