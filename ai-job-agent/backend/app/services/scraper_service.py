"""
Multi-platform job scraper.
Supports: Google Jobs (SerpApi), LinkedIn, Indeed RSS, Glassdoor.
All scrapers return a normalized list of job dicts.
"""
import httpx
import asyncio
from datetime import datetime
from app.config import get_settings
from app.services.ai_service import calculate_match_score

settings = get_settings()


async def scrape_google_jobs(
    query: str,
    location: str = "",
    max_results: int = 20
) -> list[dict]:
    """Fetch jobs via SerpApi Google Jobs endpoint."""
    if not settings.serpapi_key:
        return []

    params = {
        "engine": "google_jobs",
        "q": query,
        "location": location,
        "api_key": settings.serpapi_key,
        "num": max_results,
        "chips": "date_posted:week",  # last 7 days
    }

    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get("https://serpapi.com/search", params=params)
        data = resp.json()

    jobs = []
    for item in data.get("jobs_results", []):
        jobs.append({
            "title": item.get("title", ""),
            "company": item.get("company_name", ""),
            "location": item.get("location", ""),
            "description": item.get("description", ""),
            "source": "google",
            "url": item.get("share_link") or item.get("related_links", [{}])[0].get("link", ""),
            "scraped_at": datetime.utcnow().isoformat(),
        })

    return jobs


async def scrape_linkedin_jobs(
    query: str,
    location: str = "",
    max_results: int = 20
) -> list[dict]:
    """
    LinkedIn Jobs via RapidAPI (linkedin-jobs-search).
    Requires RAPIDAPI_KEY in .env.
    """
    rapid_key = getattr(settings, "rapidapi_key", "")
    if not rapid_key:
        return []

    headers = {
        "X-RapidAPI-Key": rapid_key,
        "X-RapidAPI-Host": "linkedin-jobs-search.p.rapidapi.com",
    }
    payload = {
        "search_terms": query,
        "location": location,
        "page": "1",
    }

    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.post(
            "https://linkedin-jobs-search.p.rapidapi.com/",
            json=payload,
            headers=headers
        )
        items = resp.json()

    jobs = []
    for item in items[:max_results]:
        jobs.append({
            "title": item.get("job_title", ""),
            "company": item.get("company_name", ""),
            "location": item.get("job_location", ""),
            "description": item.get("job_description", ""),
            "source": "linkedin",
            "url": item.get("linkedin_job_url_cleaned", ""),
            "scraped_at": datetime.utcnow().isoformat(),
        })

    return jobs


async def scrape_indeed_jobs(
    query: str,
    location: str = "",
    max_results: int = 20
) -> list[dict]:
    """
    Indeed jobs via RSS feed (no API key needed for basic queries).
    """
    import xml.etree.ElementTree as ET
    from urllib.parse import quote_plus

    q = quote_plus(query)
    loc = quote_plus(location)
    url = f"https://www.indeed.com/rss?q={q}&l={loc}&sort=date"

    async with httpx.AsyncClient(
        timeout=15,
        follow_redirects=True,
        headers={"User-Agent": "Mozilla/5.0 (compatible; JobAgent/1.0)"}
    ) as client:
        resp = await client.get(url)

    root = ET.fromstring(resp.text)
    channel = root.find("channel")
    jobs = []

    for item in (channel.findall("item") if channel else [])[:max_results]:
        title = item.findtext("title", "")
        company_location = item.findtext("source", "")
        link = item.findtext("link", "")
        desc = item.findtext("description", "")

        # Strip HTML tags from description
        import re
        desc_clean = re.sub(r"<[^>]+>", " ", desc).strip()

        jobs.append({
            "title": title.split(" - ")[0].strip(),
            "company": company_location,
            "location": location,
            "description": desc_clean[:2000],
            "source": "indeed",
            "url": link,
            "scraped_at": datetime.utcnow().isoformat(),
        })

    return jobs


async def scrape_all_platforms(
    query: str,
    location: str = "",
    max_per_source: int = 15
) -> list[dict]:
    """
    Run all scrapers concurrently and deduplicate by (title, company).
    """
    results = await asyncio.gather(
        scrape_google_jobs(query, location, max_per_source),
        scrape_linkedin_jobs(query, location, max_per_source),
        scrape_indeed_jobs(query, location, max_per_source),
        return_exceptions=True
    )

    all_jobs = []
    seen = set()

    for batch in results:
        if isinstance(batch, Exception):
            continue
        for job in batch:
            key = (job["title"].lower()[:40], job["company"].lower()[:30])
            if key not in seen:
                seen.add(key)
                all_jobs.append(job)

    return all_jobs


async def score_and_filter_jobs(
    jobs: list[dict],
    user_profile: dict,
    min_score: float = 50.0
) -> list[dict]:
    """
    Score each job against the user's profile and filter below min_score.
    Processes in batches of 5 to avoid rate limits.
    """
    scored = []

    async def score_one(job):
        try:
            result = calculate_match_score(user_profile, job)
            job["match_score"] = result.get("match_score", 0)
            job["missing_keywords"] = result.get("missing_keywords", [])
            job["matching_keywords"] = result.get("matching_keywords", [])
            job["recommendation"] = result.get("recommendation", "maybe")
            return job
        except Exception:
            job["match_score"] = 0
            return job

    # Batch to avoid hitting rate limits
    batch_size = 5
    for i in range(0, len(jobs), batch_size):
        batch = jobs[i:i + batch_size]
        results = await asyncio.gather(*[score_one(j) for j in batch])
        scored.extend(results)
        if i + batch_size < len(jobs):
            await asyncio.sleep(1)  # brief pause between batches

    return [j for j in scored if j["match_score"] >= min_score]
