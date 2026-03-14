# AI Job Agent

Automate your job search with AI — scraping, CV tailoring, cover letter generation, Gmail sync, and interview prep in one app.

## Architecture

```
frontend/     Next.js 14 — dashboard, kanban, documents, interviews
backend/      FastAPI — AI engine, scraping, email sync, PDF generation
scripts/      schema.sql — Supabase database setup
```

## Quick start

### 1. Supabase setup

1. Create a free project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** and run `scripts/schema.sql`
3. In **Storage**, create a bucket called `documents` (public)
4. Copy your project URL and keys

### 2. Backend

```bash
cd backend

# Create .env from template
cp .env.example .env
# Edit .env with your keys

# Install dependencies
pip install -r requirements.txt

# Install Playwright browsers
playwright install chromium

# Start the API server
uvicorn app.main:app --reload --port 8000
```

The API will be at `http://localhost:8000`. Docs at `http://localhost:8000/docs`.

### 3. Frontend

```bash
cd frontend

# Create env from template
cp .env.local.example .env.local
# Edit with your Supabase keys

# Install and run
npm install
npm run dev
```

The app will be at `http://localhost:3000`.

---

## Features

### Pipeline (Kanban board)
Track all your applications across: Saved → Applied → Phone screen → Interview → Offer → Rejected/Ghosted.

### Discover
Search Google Jobs, LinkedIn, and Indeed simultaneously. Every result is scored against your profile — only high-match jobs are shown.

### Keyword Gap Analyzer
Before applying, see exactly which keywords from the job description are missing from your CV. Click "Rewrite with AI" to fix each bullet point individually with approval.

### Documents
- **CV rewriter** — AI rewrites each bullet point to include missing keywords. You approve each change.
- **Cover letter** — standard AI generation, or Ghost Writer mode (mimics your personal writing voice).

### Ghost Writer mode
Upload 2–4 samples of your own writing (emails, blog posts, LinkedIn posts). The AI analyzes your tone, sentence length, vocabulary, and personality then writes cover letters that sound like you.

### Gmail sync
Connect Gmail via OAuth. The app scans your inbox for emails from tracked companies and automatically updates application statuses. Zero manual tracking.

### Interview prep
When an application reaches the interview stage, generate 10 role-specific questions: behavioral, technical, situational, and company-specific (optionally based on recent company news).

---

## API reference

Full interactive docs: `http://localhost:8000/docs`

Key endpoints:
- `POST /api/jobs/scrape` — trigger multi-platform scrape
- `POST /api/ai/match-score` — score a job against your profile
- `POST /api/ai/rewrite-cv` — rewrite all CV bullets for a job
- `POST /api/ai/cover-letter` — generate cover letter (+ Ghost Writer)
- `POST /api/ai/interview-prep` — generate 10 prep questions
- `POST /api/documents/generate` — export tailored CV + cover letter PDFs
- `POST /api/gmail/sync` — scan inbox and update statuses

---

## Adding more job sources

Edit `backend/app/services/scraper_service.py`. Each scraper returns the same normalized dict:
```python
{
  "title": str,
  "company": str,
  "location": str,
  "description": str,
  "source": str,   # "google" | "linkedin" | "indeed" | ...
  "url": str,
  "scraped_at": str,
}
```
Add your new scraper to `scrape_all_platforms()` alongside the existing three.

---

## Production deployment

- **Backend**: Deploy to Railway, Render, or Fly.io. Set all `.env` keys as environment variables.
- **Frontend**: Deploy to Vercel. Set `NEXT_PUBLIC_API_URL` to your production API URL.
- **Auto-apply**: Playwright requires a headless Chromium install — use a Docker container with `mcr.microsoft.com/playwright:v1.47.0-jammy` as the base image.
