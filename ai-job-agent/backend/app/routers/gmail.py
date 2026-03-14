from fastapi import APIRouter
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from app.config import get_settings
from app.services.email_service import sync_gmail_status_updates
from supabase import create_client

router = APIRouter()


def get_supabase():
    s = get_settings()
    return create_client(s.supabase_url, s.supabase_service_role_key)


@router.get("/connect")
def gmail_connect():
    """Redirect user to Google OAuth consent screen."""
    s = get_settings()
    from google_auth_oauthlib.flow import Flow

    flow = Flow.from_client_config(
        {
            "web": {
                "client_id": s.google_client_id,
                "client_secret": s.google_client_secret,
                "redirect_uris": [s.google_redirect_uri],
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": "https://oauth2.googleapis.com/token",
            }
        },
        scopes=["https://www.googleapis.com/auth/gmail.readonly"],
        redirect_uri=s.google_redirect_uri,
    )
    auth_url, _ = flow.authorization_url(prompt="consent", access_type="offline")
    return RedirectResponse(auth_url)


@router.get("/callback")
def gmail_callback(code: str, state: str = ""):
    """Handle OAuth callback, exchange code for tokens."""
    s = get_settings()
    from google_auth_oauthlib.flow import Flow

    flow = Flow.from_client_config(
        {
            "web": {
                "client_id": s.google_client_id,
                "client_secret": s.google_client_secret,
                "redirect_uris": [s.google_redirect_uri],
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": "https://oauth2.googleapis.com/token",
            }
        },
        scopes=["https://www.googleapis.com/auth/gmail.readonly"],
        redirect_uri=s.google_redirect_uri,
    )
    flow.fetch_token(code=code)
    creds = flow.credentials

    # In production: store tokens encrypted in DB against user_id
    # For now return them (frontend stores in secure session)
    return {
        "access_token": creds.token,
        "refresh_token": creds.refresh_token,
        "client_id": s.google_client_id,
        "client_secret": s.google_client_secret,
    }


class SyncRequest(BaseModel):
    user_id: str
    token_dict: dict
    days_back: int = 30


@router.post("/sync")
def sync_emails(req: SyncRequest):
    """Scan inbox and update application statuses."""
    db = get_supabase()

    # Get user's applications with company names
    apps = (
        db.table("applications")
        .select("id, status, jobs(company)")
        .eq("user_id", req.user_id)
        .execute()
        .data
    )

    # Flatten company name into each app
    flat_apps = []
    for app in apps:
        job = app.get("jobs") or {}
        flat_apps.append({
            "id": app["id"],
            "status": app["status"],
            "company": job.get("company", ""),
        })

    updates = sync_gmail_status_updates(req.token_dict, flat_apps, req.days_back)

    # Apply status updates + record email events
    for u in updates:
        db.table("applications").update({"status": u["new_status"]}).eq("id", u["application_id"]).execute()
        db.table("email_events").insert({
            "application_id": u["application_id"],
            "email_subject": u["email_subject"],
            "email_from": u["email_from"],
            "detected_status": u["new_status"],
            "gmail_message_id": u["gmail_message_id"],
            "received_at": u["received_at"],
        }).execute()

    return {"updates_applied": len(updates), "updates": updates}
