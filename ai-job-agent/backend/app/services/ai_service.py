"""
All Claude API interactions for the Job Agent.
Single file — easy to swap models or prompts centrally.
"""
import json
import re
from anthropic import Anthropic
from app.config import get_settings

settings = get_settings()
client = Anthropic(api_key=settings.anthropic_api_key)
MODEL = "claude-sonnet-4-20250514"


def _json(text: str) -> dict | list:
    """Strip markdown fences and parse JSON."""
    clean = re.sub(r"```(?:json)?|```", "", text).strip()
    return json.loads(clean)


# ── 1. Match Score + Keyword Gap ─────────────────────────────────────────────

def calculate_match_score(user_profile: dict, job: dict) -> dict:
    """
    Returns match_score (0-100), matching_keywords, missing_keywords,
    strengths, gaps, and a recommendation: apply | maybe | skip.
    """
    resp = client.messages.create(
        model=MODEL,
        max_tokens=1000,
        system=(
            "You are a precise job matching specialist. "
            "Respond ONLY in valid JSON with no markdown or extra text."
        ),
        messages=[{
            "role": "user",
            "content": f"""Candidate profile:
Skills: {user_profile.get('skills', [])}
Experience: {user_profile.get('years_experience', 0)} years
Target roles: {user_profile.get('target_roles', [])}
CV summary: {str(user_profile.get('master_cv_json', {}))[:1000]}

Job title: {job.get('title')}
Company: {job.get('company')}
Description: {job.get('description', '')[:2000]}

Return JSON:
{{
  "match_score": 0-100,
  "matching_keywords": ["..."],
  "missing_keywords": ["..."],
  "strengths": ["..."],
  "gaps": ["..."],
  "recommendation": "apply|maybe|skip"
}}"""
        }]
    )
    return _json(resp.content[0].text)


# ── 2. CV Bullet Rewriter ─────────────────────────────────────────────────────

def rewrite_bullet(
    original: str,
    job_description: str,
    target_keywords: list[str]
) -> dict:
    """
    Rewrites a single CV bullet to incorporate missing keywords.
    Returns: rewritten, keywords_added, explanation.
    Never fabricates metrics — preserves original numbers.
    """
    resp = client.messages.create(
        model=MODEL,
        max_tokens=400,
        system=(
            "You are an expert ATS resume writer. Rewrite bullet points to "
            "naturally incorporate keywords. Preserve all numbers and achievements. "
            "Never fabricate anything. Respond ONLY in valid JSON."
        ),
        messages=[{
            "role": "user",
            "content": f"""Original bullet: {original}

Job description (excerpt): {job_description[:800]}
Target keywords to weave in: {", ".join(target_keywords)}

Return JSON:
{{
  "rewritten": "...",
  "keywords_added": ["..."],
  "explanation": "one sentence on what changed"
}}"""
        }]
    )
    return _json(resp.content[0].text)


def rewrite_full_cv(cv_bullets: list[str], job: dict, missing_keywords: list[str]) -> list[dict]:
    """Rewrite all CV bullets in one pass. Returns list of {original, rewritten, keywords_added}."""
    bullets_text = "\n".join(f"{i+1}. {b}" for i, b in enumerate(cv_bullets))

    resp = client.messages.create(
        model=MODEL,
        max_tokens=2000,
        system=(
            "You are an expert ATS resume writer. "
            "Rewrite bullets to naturally incorporate missing keywords. "
            "Preserve all metrics and truthfulness. "
            "Respond ONLY in valid JSON array."
        ),
        messages=[{
            "role": "user",
            "content": f"""Job: {job['title']} at {job['company']}
Missing keywords to incorporate: {", ".join(missing_keywords[:12])}
Description excerpt: {job.get('description', '')[:1000]}

CV bullets:
{bullets_text}

Return a JSON array, one object per bullet:
[{{"original": "...", "rewritten": "...", "keywords_added": ["..."]}}]"""
        }]
    )
    return _json(resp.content[0].text)


# ── 3. Cover Letter — Ghost Writer ────────────────────────────────────────────

def analyze_writing_voice(samples: list[str]) -> dict:
    """Extract a voice fingerprint from 2-4 writing samples."""
    joined = "\n---\n".join(samples[:4])
    resp = client.messages.create(
        model=MODEL,
        max_tokens=500,
        system="Analyze writing style precisely. Respond ONLY in valid JSON.",
        messages=[{
            "role": "user",
            "content": f"""Analyze this person's writing style from these samples:

{joined}

Return JSON:
{{
  "tone": "...",
  "sentence_length": "short|medium|long|mixed",
  "vocabulary_level": "casual|professional|technical|mixed",
  "personality_traits": ["..."],
  "punctuation_habits": "...",
  "openings_style": "...",
  "phrases_to_use": ["..."],
  "phrases_to_avoid": ["..."]
}}"""
        }]
    )
    return _json(resp.content[0].text)


def generate_cover_letter(
    job: dict,
    user_profile: dict,
    voice_fingerprint: dict | None = None
) -> str:
    """Generate a cover letter. If voice_fingerprint provided, mimics user's style."""
    style_instructions = ""
    if voice_fingerprint:
        style_instructions = f"""
Mirror this person's exact writing style:
- Tone: {voice_fingerprint.get('tone')}
- Sentence length: {voice_fingerprint.get('sentence_length')}
- Vocabulary: {voice_fingerprint.get('vocabulary_level')}
- Personality: {', '.join(voice_fingerprint.get('personality_traits', []))}
- Use phrases like: {', '.join(voice_fingerprint.get('phrases_to_use', [])[:5])}
- Avoid: {', '.join(voice_fingerprint.get('phrases_to_avoid', [])[:5])}
"""

    resp = client.messages.create(
        model=MODEL,
        max_tokens=800,
        system=f"""You are a ghostwriter crafting a job cover letter.
{style_instructions}
Rules:
- Sound human and genuine, not corporate
- Never open with "I am writing to express my interest"
- Reference something specific about the company
- Keep it under 300 words
- No generic filler phrases""",
        messages=[{
            "role": "user",
            "content": f"""Write a cover letter for:
Role: {job['title']} at {job['company']}
Location: {job.get('location', '')}
Job description: {job.get('description', '')[:800]}

My background:
Skills: {user_profile.get('skills', [])}
Experience: {user_profile.get('years_experience', 0)} years
Summary: {str(user_profile.get('master_cv_json', {}))[:600]}"""
        }]
    )
    return resp.content[0].text


# ── 4. Interview Prep Generator ───────────────────────────────────────────────

def generate_interview_questions(job: dict, company_news: str = "") -> list[dict]:
    """
    Generate 10 role-specific interview questions.
    Optionally enriched with recent company news.
    Returns list of {question, category, hint}.
    """
    news_section = f"\nRecent company news:\n{company_news[:600]}" if company_news else ""

    resp = client.messages.create(
        model=MODEL,
        max_tokens=1500,
        system="You are an expert interview coach. Respond ONLY in valid JSON array.",
        messages=[{
            "role": "user",
            "content": f"""Generate 10 interview questions for:
Role: {job['title']} at {job['company']}
Job description: {job.get('description', '')[:1200]}
{news_section}

Mix of: behavioral, technical, situational, company-specific.
Return JSON array:
[{{
  "question": "...",
  "category": "behavioral|technical|situational|company",
  "hint": "what to focus on in your answer (1 sentence)"
}}]"""
        }]
    )
    return _json(resp.content[0].text)


# ── 5. CV Structured Parser ───────────────────────────────────────────────────

def parse_cv_text(raw_cv_text: str) -> dict:
    """
    Parse a raw CV text paste into structured JSON.
    Used when user uploads their master CV.
    """
    resp = client.messages.create(
        model=MODEL,
        max_tokens=2000,
        system="Parse CVs into structured JSON. Respond ONLY in valid JSON.",
        messages=[{
            "role": "user",
            "content": f"""Parse this CV into structured data:

{raw_cv_text[:4000]}

Return JSON:
{{
  "name": "...",
  "email": "...",
  "phone": "...",
  "summary": "...",
  "skills": ["..."],
  "experience": [{{
    "title": "...",
    "company": "...",
    "start": "...",
    "end": "...",
    "bullets": ["..."]
  }}],
  "education": [{{
    "degree": "...",
    "institution": "...",
    "year": "..."
  }}],
  "years_experience": 0
}}"""
        }]
    )
    return _json(resp.content[0].text)
