const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`API ${res.status}: ${err}`)
  }
  return res.json()
}

// ── Jobs ──────────────────────────────────────────────────────────────────────

export type Job = {
  id: string
  title: string
  company: string
  location: string
  description: string
  source: string
  url: string
  match_score: number | null
  missing_keywords: string[]
  matching_keywords: string[]
  scraped_at: string
}

export const jobsApi = {
  list: (params?: { min_score?: number; limit?: number; source?: string }) => {
    const qs = new URLSearchParams()
    if (params?.min_score) qs.set('min_score', String(params.min_score))
    if (params?.limit) qs.set('limit', String(params.limit))
    if (params?.source) qs.set('source', params.source)
    return req<Job[]>(`/api/jobs?${qs}`)
  },
  get: (id: string) => req<Job>(`/api/jobs/${id}`),
  scrape: (body: {
    query: string
    location?: string
    min_score?: number
    user_profile?: object
  }) => req<{ inserted: number; jobs: Job[] }>('/api/jobs/scrape', {
    method: 'POST', body: JSON.stringify(body),
  }),
}

// ── Applications ──────────────────────────────────────────────────────────────

export type AppStatus =
  | 'saved' | 'applied' | 'phone_screen' | 'interview'
  | 'offer' | 'rejected' | 'ghosted'

export type Application = {
  id: string
  user_id: string
  job_id: string
  status: AppStatus
  keyword_gap_count: number
  notes: string
  applied_at: string | null
  updated_at: string
  jobs?: Job
}

export type KanbanBoard = Record<AppStatus, Application[]>

export const applicationsApi = {
  list: (userId: string) => req<Application[]>(`/api/applications?user_id=${userId}`),
  kanban: (userId: string) => req<KanbanBoard>(`/api/applications/kanban/${userId}`),
  create: (body: { user_id: string; job_id: string; status?: string }) =>
    req<Application>('/api/applications', { method: 'POST', body: JSON.stringify(body) }),
  updateStatus: (id: string, status: AppStatus, notes?: string) =>
    req<Application>(`/api/applications/${id}/status`, {
      method: 'PATCH', body: JSON.stringify({ status, notes }),
    }),
  interviews: (appId: string) => req<Interview[]>(`/api/applications/${appId}/interviews`),
  addInterview: (appId: string, data: Partial<Interview>) =>
    req<Interview>(`/api/applications/${appId}/interviews`, {
      method: 'POST', body: JSON.stringify(data),
    }),
}

export type Interview = {
  id: string
  application_id: string
  scheduled_at: string | null
  stage: string
  prep_questions: { question: string; category: string; hint: string }[]
}

// ── AI ────────────────────────────────────────────────────────────────────────

export const aiApi = {
  matchScore: (userProfile: object, job: Job) =>
    req<{
      match_score: number
      matching_keywords: string[]
      missing_keywords: string[]
      strengths: string[]
      gaps: string[]
      recommendation: 'apply' | 'maybe' | 'skip'
    }>('/api/ai/match-score', {
      method: 'POST', body: JSON.stringify({ user_profile: userProfile, job }),
    }),

  rewriteBullet: (original: string, jobDescription: string, targetKeywords: string[]) =>
    req<{ rewritten: string; keywords_added: string[]; explanation: string }>(
      '/api/ai/rewrite-bullet',
      { method: 'POST', body: JSON.stringify({ original, job_description: jobDescription, target_keywords: targetKeywords }) }
    ),

  coverLetter: (job: Job, userProfile: object, writingSamples: string[] = []) =>
    req<{ cover_letter: string; ghost_writer: boolean }>('/api/ai/cover-letter', {
      method: 'POST', body: JSON.stringify({ job, user_profile: userProfile, writing_samples: writingSamples }),
    }),

  interviewPrep: (job: Job, companyNews = '') =>
    req<{ questions: { question: string; category: string; hint: string }[] }>(
      '/api/ai/interview-prep',
      { method: 'POST', body: JSON.stringify({ job, company_news: companyNews }) }
    ),

  parseCV: (rawText: string) =>
    req<object>('/api/ai/parse-cv', { method: 'POST', body: JSON.stringify({ raw_text: rawText }) }),
}

// ── Documents ─────────────────────────────────────────────────────────────────

export const documentsApi = {
  generate: (applicationId: string, job: Job, userProfile: object, writingSamples: string[] = []) =>
    req<{ cv_url: string; cover_letter_url: string; cover_letter_text: string }>(
      '/api/documents/generate',
      {
        method: 'POST',
        body: JSON.stringify({ application_id: applicationId, job, user_profile: userProfile, writing_samples: writingSamples }),
      }
    ),
  list: (applicationId: string) => req<object[]>(`/api/documents/${applicationId}`),
}

// ── Profile ───────────────────────────────────────────────────────────────────

export type UserProfile = {
  id?: string
  user_id: string
  master_cv_json: Record<string, unknown>
  skills: string[]
  target_roles: string[]
  location: string
  years_experience: number
}

export const profileApi = {
  get: (userId: string) => req<UserProfile>(`/api/profile/${userId}`),
  update: (profile: UserProfile) =>
    req<UserProfile>('/api/profile', { method: 'PUT', body: JSON.stringify(profile) }),
  parseCV: (userId: string, rawText: string) =>
    req<object>('/api/profile/parse-cv', { method: 'POST', body: JSON.stringify({ user_id: userId, raw_cv_text: rawText }) }),
  writingSamples: (userId: string) => req<{ id: string; content: string; label: string }[]>(`/api/profile/${userId}/writing-samples`),
  addWritingSample: (userId: string, content: string, label = '') =>
    req<object>('/api/profile/writing-samples', { method: 'POST', body: JSON.stringify({ user_id: userId, content, label }) }),
}

// ── Gmail ─────────────────────────────────────────────────────────────────────

export const gmailApi = {
  sync: (userId: string, tokenDict: object) =>
    req<{ updates_applied: number; updates: object[] }>('/api/gmail/sync', {
      method: 'POST', body: JSON.stringify({ user_id: userId, token_dict: tokenDict }),
    }),
}
