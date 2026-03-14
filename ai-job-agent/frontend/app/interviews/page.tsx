'use client'

import { useEffect, useState } from 'react'
import { applicationsApi, aiApi, type Application, type Interview } from '@/lib/api'
import { useStore } from '@/lib/store'
import { Spinner, StatusBadge } from '@/components/ui'
import { format, parseISO } from 'date-fns'

const CATEGORY_COLORS: Record<string, string> = {
  behavioral:  'bg-blue-950 text-blue-400 border-blue-900',
  technical:   'bg-purple-950 text-purple-400 border-purple-900',
  situational: 'bg-amber-950 text-amber-400 border-amber-900',
  company:     'bg-emerald-950 text-emerald-400 border-emerald-900',
}

export default function InterviewsPage() {
  const { userId } = useStore()
  const [apps, setApps] = useState<Application[]>([])
  const [selected, setSelected] = useState<Application | null>(null)
  const [interview, setInterview] = useState<Interview | null>(null)
  const [questions, setQuestions] = useState<{ question: string; category: string; hint: string }[]>([])
  const [loading, setLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [scheduledAt, setScheduledAt] = useState('')
  const [stage, setStage] = useState('technical')

  useEffect(() => {
    applicationsApi.list(userId).then((data) => {
      const interviewApps = data.filter((a) =>
        ['phone_screen', 'interview', 'offer'].includes(a.status)
      )
      setApps(interviewApps)
    })
  }, [userId])

  async function selectApp(app: Application) {
    setSelected(app)
    setQuestions([])
    setInterview(null)
    const interviews = await applicationsApi.interviews(app.id)
    if (interviews.length > 0) {
      const latest = interviews[interviews.length - 1]
      setInterview(latest)
      setQuestions(latest.prep_questions ?? [])
      setScheduledAt(latest.scheduled_at ? latest.scheduled_at.slice(0, 16) : '')
      setStage(latest.stage || 'technical')
    }
  }

  async function generateQuestions() {
    if (!selected?.jobs) return
    setGenerating(true)
    try {
      const result = await aiApi.interviewPrep(selected.jobs)
      setQuestions(result.questions)

      // Save to DB
      const saved = await applicationsApi.addInterview(selected.id, {
        stage,
        scheduled_at: scheduledAt || undefined,
        prep_questions: result.questions,
      } as any)
      setInterview(saved)
    } finally {
      setGenerating(false)
    }
  }

  async function saveSchedule() {
    if (!selected || !scheduledAt) return
    setLoading(true)
    try {
      if (interview) {
        // Update existing
        await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/applications/${selected.id}/interviews`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...interview, scheduled_at: scheduledAt, stage }),
        })
      } else {
        const saved = await applicationsApi.addInterview(selected.id, {
          stage,
          scheduled_at: scheduledAt,
          prep_questions: questions,
        } as any)
        setInterview(saved)
      }
    } finally {
      setLoading(false)
    }
  }

  // Upcoming interviews sorted by date
  const upcoming = apps
    .filter((a) => a.status === 'interview' || a.status === 'phone_screen')
    .sort((a, b) => (a.applied_at ?? '') > (b.applied_at ?? '') ? 1 : -1)

  return (
    <div className="flex h-screen">
      {/* Left panel */}
      <div className="w-64 shrink-0 border-r border-zinc-800 flex flex-col">
        <div className="px-4 py-4 border-b border-zinc-800">
          <h1 className="text-sm font-semibold">Interviews</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Prep questions + calendar</p>
        </div>

        {/* Mini calendar section */}
        {upcoming.length > 0 && (
          <div className="px-4 py-3 border-b border-zinc-800">
            <p className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">Upcoming</p>
            <div className="space-y-1.5">
              {upcoming.map((app) => (
                <div key={app.id} className="flex items-center gap-2 text-xs">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="text-zinc-300 truncate">{app.jobs?.company}</span>
                  <StatusBadge status={app.status} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* All interview-stage apps */}
        <div className="flex-1 overflow-y-auto px-2 py-3">
          <p className="text-xs text-zinc-600 px-3 mb-2">All active</p>
          {apps.length === 0 ? (
            <p className="text-xs text-zinc-700 px-3">No interviews yet</p>
          ) : (
            apps.map((app) => (
              <button
                key={app.id}
                onClick={() => selectApp(app)}
                className={`w-full text-left px-3 py-3 rounded-lg mb-1 transition-colors ${
                  selected?.id === app.id
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <p className="text-xs font-medium truncate">{app.jobs?.company}</p>
                <p className="text-xs text-zinc-500 truncate mt-0.5">{app.jobs?.title}</p>
                <div className="mt-1.5">
                  <StatusBadge status={app.status} />
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right: interview detail */}
      {!selected ? (
        <div className="flex-1 flex items-center justify-center text-zinc-600">
          <p className="text-sm">Select an interview-stage application</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6">
          {/* Header */}
          <div>
            <p className="text-xs text-zinc-500">{selected.jobs?.company}</p>
            <h2 className="text-base font-semibold">{selected.jobs?.title}</h2>
            <StatusBadge status={selected.status} />
          </div>

          {/* Schedule */}
          <div className="card p-5 space-y-4">
            <h3 className="text-sm font-medium">Schedule interview</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-zinc-500 block mb-1.5">Date & time</label>
                <input
                  type="datetime-local"
                  className="input"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-zinc-500 block mb-1.5">Stage</label>
                <select
                  className="input"
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                >
                  {['phone_screen', 'recruiter_call', 'technical', 'system_design', 'take_home', 'final_round'].map((s) => (
                    <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button onClick={saveSchedule} disabled={loading || !scheduledAt} className="btn-outline text-xs">
                {loading ? <Spinner size={12} /> : 'Save to calendar'}
              </button>
            </div>
          </div>

          {/* Prep questions */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium">Prep questions</h3>
              <button
                onClick={generateQuestions}
                disabled={generating}
                className="btn-primary text-xs flex items-center gap-1.5"
              >
                {generating ? <Spinner size={12} /> : (
                  <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path d="M12 3v1m0 16v1M4.22 4.22l.7.7m14.16 14.16.7.7M3 12H4m16 0h1M4.22 19.78l.7-.7M19.07 4.93l-.7.7" strokeLinecap="round"/>
                  </svg>
                )}
                {generating ? 'Generating…' : questions.length > 0 ? 'Regenerate' : 'Generate 10 questions'}
              </button>
            </div>

            {questions.length > 0 ? (
              <div className="space-y-3">
                {questions.map((q, i) => (
                  <div key={i} className="card p-4">
                    <div className="flex items-start gap-3">
                      <span className="text-xs font-mono text-zinc-600 shrink-0 mt-0.5">{String(i + 1).padStart(2, '0')}</span>
                      <div className="flex-1 space-y-1.5">
                        <p className="text-sm text-zinc-200 leading-relaxed">{q.question}</p>
                        <p className="text-xs text-zinc-500 leading-relaxed">{q.hint}</p>
                        <span className={`inline-block text-xs px-2 py-0.5 rounded border ${CATEGORY_COLORS[q.category] ?? 'bg-zinc-800 text-zinc-400'}`}>
                          {q.category}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="card p-8 text-center">
                <p className="text-sm text-zinc-500">
                  Click "Generate 10 questions" to get role-specific interview prep
                </p>
                <p className="text-xs text-zinc-600 mt-1">Mix of behavioral, technical, situational, and company-specific</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
