"""
Gmail & Outlook inbox sync.
Scans emails to auto-update application statuses.
"""
import re
from datetime import datetime, timezone
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

# Keywords that map to application status transitions
STATUS_PATTERNS: dict[str, list[str]] = {
    "interview": [
        r"interview",
        r"next steps",
        r"we.d like to (meet|speak|chat|schedule)",
        r"schedule (a |an )?(call|interview|meeting|conversation)",
        r"move(d)? forward",
        r"advance(d)? to",
    ],
    "offer": [
        r"pleased to offer",
        r"offer (letter|of employment)",
        r"we.d like to extend",
        r"formal offer",
        r"compensation package",
    ],
    "rejected": [
        r"unfortunately",
        r"not (moving|proceeding|advancing) forward",
        r"other candidates",
        r"decided (not to|to move in a different)",
        r"position has been filled",
        r"not (a )?match",
        r"we (won.t be|will not be) moving",
    ],
    "applied": [
        r"thank you for (applying|your application|your interest)",
        r"received your application",
        r"application (submitted|received|confirmed)",
        r"we.ve (received|got) your",
    ],
    "phone_screen": [
        r"phone (screen|call|interview)",
        r"brief (chat|call|conversation)",
        r"initial (screen|call)",
    ],
}


def detect_status(subject: str, snippet: str) -> str | None:
    """Return the first matching status or None."""
    text = f"{subject} {snippet}".lower()
    for status, patterns in STATUS_PATTERNS.items():
        if any(re.search(p, text) for p in patterns):
            return status
    return None


def build_gmail_service(token_dict: dict):
    """Build Gmail API service from stored OAuth token dict."""
    creds = Credentials(
        token=token_dict["access_token"],
        refresh_token=token_dict.get("refresh_token"),
        token_uri="https://oauth2.googleapis.com/token",
        client_id=token_dict["client_id"],
        client_secret=token_dict["client_secret"],
    )
    return build("gmail", "v1", credentials=creds)


def sync_gmail_status_updates(
    token_dict: dict,
    applications: list[dict],
    days_back: int = 30,
) -> list[dict]:
    """
    Scan Gmail for emails matching tracked companies.
    Returns list of status update dicts:
      {application_id, new_status, email_subject, email_from, gmail_message_id, received_at}
    """
    service = build_gmail_service(token_dict)

    # Build a company → application_id lookup
    company_map: dict[str, str] = {}
    for app in applications:
        company_name = app.get("company", "").lower().strip()
        if company_name:
            company_map[company_name] = app["id"]

    if not company_map:
        return []

    # Broad query — we filter precisely below
    query = f"newer_than:{days_back}d"
    messages_resp = (
        service.users()
        .messages()
        .list(userId="me", q=query, maxResults=100)
        .execute()
    )

    updates: list[dict] = []
    seen_pairs: set[tuple] = set()  # avoid duplicate updates per (app_id, status)

    for msg_stub in messages_resp.get("messages", []):
        try:
            msg = (
                service.users()
                .messages()
                .get(userId="me", id=msg_stub["id"], format="metadata",
                     metadataHeaders=["Subject", "From", "Date"])
                .execute()
            )
        except Exception:
            continue

        headers = {h["name"]: h["value"] for h in msg["payload"].get("headers", [])}
        subject = headers.get("Subject", "")
        sender = headers.get("From", "").lower()
        snippet = msg.get("snippet", "").lower()
        internal_date_ms = int(msg.get("internalDate", 0))
        received_at = datetime.fromtimestamp(
            internal_date_ms / 1000, tz=timezone.utc
        ).isoformat()

        # Match sender domain or company name to a tracked application
        matched_app_id: str | None = None
        for company_name, app_id in company_map.items():
            # Match on sender email domain or display name
            if company_name in sender or company_name in subject.lower():
                matched_app_id = app_id
                break

        if not matched_app_id:
            continue

        new_status = detect_status(subject, snippet)
        if not new_status:
            continue

        pair = (matched_app_id, new_status)
        if pair in seen_pairs:
            continue
        seen_pairs.add(pair)

        updates.append({
            "application_id": matched_app_id,
            "new_status": new_status,
            "email_subject": subject,
            "email_from": headers.get("From", ""),
            "gmail_message_id": msg_stub["id"],
            "received_at": received_at,
        })

    return updates
