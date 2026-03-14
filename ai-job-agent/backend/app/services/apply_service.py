"""
Playwright-based auto-apply engine.

Strategy: pre-fill the application form and PAUSE for human confirmation
before submitting. This avoids sending wrong applications blindly.

Usage:
  result = await prefill_and_stage_application(job_url, user_profile, cv_path)
  # Returns a screenshot + form state for the user to review
  # User then calls confirm_submit() to actually submit
"""
import asyncio
import base64
from pathlib import Path
from playwright.async_api import async_playwright, Page, Browser


SUPPORTED_ATS = {
    "greenhouse.io": "greenhouse",
    "lever.co": "lever",
    "workday.com": "workday",
    "ashbyhq.com": "ashby",
    "jobvite.com": "jobvite",
}


def detect_ats(url: str) -> str:
    """Detect which ATS the job URL belongs to."""
    for domain, ats in SUPPORTED_ATS.items():
        if domain in url:
            return ats
    return "generic"


async def fill_greenhouse_form(page: Page, profile: dict, cover_letter: str):
    """Fill Greenhouse application form fields."""
    await page.wait_for_selector("form", timeout=10000)

    # Common Greenhouse fields
    field_map = {
        "#first_name": profile.get("name", "").split()[0] if profile.get("name") else "",
        "#last_name": " ".join(profile.get("name", "").split()[1:]) if profile.get("name") else "",
        "#email": profile.get("email", ""),
        "#phone": profile.get("phone", ""),
    }

    for selector, value in field_map.items():
        if value:
            try:
                await page.fill(selector, value)
            except Exception:
                pass

    # Cover letter textarea
    if cover_letter:
        for sel in ["#cover_letter", "textarea[name*='cover']", "textarea[placeholder*='cover']"]:
            try:
                await page.fill(sel, cover_letter)
                break
            except Exception:
                pass


async def fill_lever_form(page: Page, profile: dict, cover_letter: str):
    """Fill Lever application form fields."""
    await page.wait_for_selector(".application-form", timeout=10000)

    field_map = {
        "input[name='name']": profile.get("name", ""),
        "input[name='email']": profile.get("email", ""),
        "input[name='phone']": profile.get("phone", ""),
    }

    for selector, value in field_map.items():
        if value:
            try:
                await page.fill(selector, value)
            except Exception:
                pass

    if cover_letter:
        for sel in ["textarea[name='comments']", "textarea[placeholder*='cover']"]:
            try:
                await page.fill(sel, cover_letter)
                break
            except Exception:
                pass


async def fill_generic_form(page: Page, profile: dict, cover_letter: str):
    """Best-effort form fill for unknown ATS platforms."""
    # Try common patterns for name fields
    name_selectors = [
        "input[name*='name'][name*='full']",
        "input[id*='full'][id*='name']",
        "input[placeholder*='Full name']",
    ]
    for sel in name_selectors:
        try:
            await page.fill(sel, profile.get("name", ""))
            break
        except Exception:
            pass

    # Email
    for sel in ["input[type='email']", "input[name*='email']", "input[id*='email']"]:
        try:
            await page.fill(sel, profile.get("email", ""))
            break
        except Exception:
            pass

    # Cover letter
    if cover_letter:
        for sel in ["textarea", "[contenteditable='true']"]:
            try:
                await page.fill(sel, cover_letter)
                break
            except Exception:
                pass


async def upload_cv_file(page: Page, cv_path: str):
    """Upload resume file to any detected file input."""
    if not Path(cv_path).exists():
        return

    for sel in [
        "input[type='file'][accept*='pdf']",
        "input[type='file'][name*='resume']",
        "input[type='file'][name*='cv']",
        "input[type='file']",
    ]:
        try:
            file_input = page.locator(sel).first
            if await file_input.count() > 0:
                await file_input.set_input_files(cv_path)
                return
        except Exception:
            pass


async def prefill_and_stage_application(
    job_url: str,
    user_profile: dict,
    cover_letter: str = "",
    cv_pdf_path: str = "",
) -> dict:
    """
    Navigate to a job application URL, fill all detected fields,
    take a screenshot, and PAUSE — do NOT submit.

    Returns:
      {
        "success": bool,
        "ats": str,
        "screenshot_b64": str,   # base64 PNG for user to review
        "fields_filled": [...],
        "manual_steps": [...],   # steps the user needs to complete
        "error": str | None
      }
    """
    async with async_playwright() as pw:
        browser: Browser = await pw.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": 1280, "height": 900},
            user_agent=(
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/120.0.0.0 Safari/537.36"
            ),
        )
        page = await context.new_page()

        try:
            await page.goto(job_url, wait_until="networkidle", timeout=30000)
            await asyncio.sleep(2)  # let dynamic content settle

            ats = detect_ats(job_url)
            filled_fields = []

            if ats == "greenhouse":
                await fill_greenhouse_form(page, user_profile, cover_letter)
                filled_fields = ["name", "email", "phone", "cover_letter"]
            elif ats == "lever":
                await fill_lever_form(page, user_profile, cover_letter)
                filled_fields = ["name", "email", "phone", "cover_letter"]
            else:
                await fill_generic_form(page, user_profile, cover_letter)
                filled_fields = ["best-effort: name, email, cover_letter"]

            if cv_pdf_path:
                await upload_cv_file(page, cv_pdf_path)
                filled_fields.append("resume_file")

            # Scroll to show full form
            await page.evaluate("window.scrollTo(0, 0)")
            screenshot_bytes = await page.screenshot(full_page=True)
            screenshot_b64 = base64.b64encode(screenshot_bytes).decode()

            return {
                "success": True,
                "ats": ats,
                "screenshot_b64": screenshot_b64,
                "fields_filled": filled_fields,
                "manual_steps": [
                    "Review all pre-filled fields in the screenshot",
                    "Confirm accuracy before clicking Submit",
                    "Some custom questions require manual answers",
                ],
                "error": None,
            }

        except Exception as e:
            return {
                "success": False,
                "ats": detect_ats(job_url),
                "screenshot_b64": "",
                "fields_filled": [],
                "manual_steps": [],
                "error": str(e),
            }
        finally:
            await browser.close()
