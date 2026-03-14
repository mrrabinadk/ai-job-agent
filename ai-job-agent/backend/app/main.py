"""
AI Job Agent — FastAPI backend entry point.
All routers mounted here.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import get_settings
from app.routers import jobs, applications, ai, documents, gmail, profile

settings = get_settings()

app = FastAPI(
    title="AI Job Agent API",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(profile.router,      prefix="/api/profile",      tags=["Profile"])
app.include_router(jobs.router,         prefix="/api/jobs",         tags=["Jobs"])
app.include_router(applications.router, prefix="/api/applications", tags=["Applications"])
app.include_router(documents.router,    prefix="/api/documents",    tags=["Documents"])
app.include_router(ai.router,           prefix="/api/ai",           tags=["AI"])
app.include_router(gmail.router,        prefix="/api/gmail",        tags=["Gmail"])


@app.get("/health")
def health():
    return {"status": "ok", "version": "1.0.0"}
