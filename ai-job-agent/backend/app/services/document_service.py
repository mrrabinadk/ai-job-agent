"""
Generates ATS-friendly PDF CVs and cover letters.
Uses Jinja2 templates + WeasyPrint for PDF rendering.
"""
import os
import re
from pathlib import Path
from jinja2 import Environment, BaseLoader

TEMPLATE_DIR = Path(__file__).parent.parent / "templates"

CV_HTML_TEMPLATE = """
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Arial', sans-serif;
    font-size: 11pt;
    color: #111;
    line-height: 1.45;
    padding: 28px 32px;
  }
  h1 { font-size: 20pt; font-weight: bold; margin-bottom: 2px; }
  .contact { font-size: 10pt; color: #444; margin-bottom: 12px; }
  .contact a { color: #444; }
  h2 {
    font-size: 11pt;
    font-weight: bold;
    text-transform: uppercase;
    letter-spacing: .08em;
    border-bottom: 1px solid #111;
    margin: 14px 0 6px;
    padding-bottom: 2px;
  }
  .summary { margin-bottom: 8px; }
  .job { margin-bottom: 10px; }
  .job-header { display: flex; justify-content: space-between; }
  .job-title { font-weight: bold; }
  .job-date { color: #555; font-size: 10pt; }
  .job-company { color: #333; font-size: 10pt; margin-bottom: 3px; }
  ul { padding-left: 16px; }
  li { margin-bottom: 2px; }
  .skills-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 2px 16px;
    font-size: 10pt;
  }
  .edu { margin-bottom: 6px; }
</style>
</head>
<body>
  <h1>{{ cv.name }}</h1>
  <div class="contact">
    {{ cv.email }}{% if cv.phone %} · {{ cv.phone }}{% endif %}
    {% if cv.location %} · {{ cv.location }}{% endif %}
  </div>

  {% if cv.summary %}
  <h2>Summary</h2>
  <p class="summary">{{ cv.summary }}</p>
  {% endif %}

  {% if cv.experience %}
  <h2>Experience</h2>
  {% for job in cv.experience %}
  <div class="job">
    <div class="job-header">
      <span class="job-title">{{ job.title }}</span>
      <span class="job-date">{{ job.start }} – {{ job.end or 'Present' }}</span>
    </div>
    <div class="job-company">{{ job.company }}{% if job.location %} · {{ job.location }}{% endif %}</div>
    {% if job.bullets %}
    <ul>
      {% for bullet in job.bullets %}<li>{{ bullet }}</li>{% endfor %}
    </ul>
    {% endif %}
  </div>
  {% endfor %}
  {% endif %}

  {% if cv.skills %}
  <h2>Skills</h2>
  <div class="skills-grid">
    {% for skill in cv.skills %}<div>{{ skill }}</div>{% endfor %}
  </div>
  {% endif %}

  {% if cv.education %}
  <h2>Education</h2>
  {% for edu in cv.education %}
  <div class="edu">
    <strong>{{ edu.degree }}</strong> — {{ edu.institution }}{% if edu.year %}, {{ edu.year }}{% endif %}
  </div>
  {% endfor %}
  {% endif %}
</body>
</html>
"""

COVER_LETTER_TEMPLATE = """
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  body {
    font-family: 'Arial', sans-serif;
    font-size: 11pt;
    color: #111;
    line-height: 1.6;
    padding: 40px 48px;
    max-width: 680px;
    margin: 0 auto;
  }
  .header { margin-bottom: 28px; }
  .name { font-size: 14pt; font-weight: bold; margin-bottom: 2px; }
  .contact { font-size: 10pt; color: #555; }
  .date { margin: 20px 0 16px; color: #555; font-size: 10pt; }
  .company-addr { margin-bottom: 20px; }
  p { margin-bottom: 14px; }
  .closing { margin-top: 28px; }
</style>
</head>
<body>
  <div class="header">
    <div class="name">{{ cv.name }}</div>
    <div class="contact">{{ cv.email }}{% if cv.phone %} · {{ cv.phone }}{% endif %}</div>
  </div>
  <div class="date">{{ date }}</div>
  <div class="company-addr">
    <strong>{{ job.company }}</strong><br>
    {{ job.location }}
  </div>
  <p>Dear Hiring Team,</p>
  {% for para in paragraphs %}
  <p>{{ para }}</p>
  {% endfor %}
  <div class="closing">
    <p>Sincerely,<br><strong>{{ cv.name }}</strong></p>
  </div>
</body>
</html>
"""


def render_cv_pdf(cv_data: dict, output_path: str) -> str:
    """
    Render a structured CV dict to a PDF file.
    Returns the output path.
    """
    from weasyprint import HTML  # import here so server can start without weasyprint in dev

    env = Environment(loader=BaseLoader())
    tmpl = env.from_string(CV_HTML_TEMPLATE)
    html_content = tmpl.render(cv=cv_data)

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    HTML(string=html_content).write_pdf(output_path)
    return output_path


def render_cover_letter_pdf(
    cv_data: dict,
    job: dict,
    cover_letter_text: str,
    output_path: str
) -> str:
    """
    Render a cover letter to PDF.
    Splits text into paragraphs on double newlines.
    """
    from weasyprint import HTML
    from datetime import datetime

    # Split cover letter into paragraphs, strip salutation if present
    text = cover_letter_text.strip()
    # Remove any leading "Dear ..." line since template adds it
    text = re.sub(r"^Dear .+?,?\n+", "", text).strip()
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]

    env = Environment(loader=BaseLoader())
    tmpl = env.from_string(COVER_LETTER_TEMPLATE)
    html_content = tmpl.render(
        cv=cv_data,
        job=job,
        paragraphs=paragraphs,
        date=datetime.now().strftime("%B %d, %Y"),
    )

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    HTML(string=html_content).write_pdf(output_path)
    return output_path
