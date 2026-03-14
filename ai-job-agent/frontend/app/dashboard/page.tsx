'use client'

import { useEffect, useState, useCallback } from 'react'
import { applicationsApi, aiApi, type Application, type AppStatus, type KanbanBoard } from '@/lib/api'
import { useStore } from '@/lib/store'
import { StatusBadge, ScorePill, Spinner, EmptyState, KeywordGapBar } from '@/components/ui'
import clsx from 'clsx'

const COLUMNS: { status: AppStatus; label: string }[] = [
  { status: 'saved',        label: 'Saved' },
  { status: 'applied',      label: 'Applied' },
  { status: 'phone_screen', label: 'Phone screen' },
  { status: 'interview',    label: 'Interview' },
  { status: 'offer',        label: 'Offer' },
  { status: 'rejected',     label: 'Rejected' },
]

export default function DashboardPage() {
  const { userId, board, setBoard, profile } = useStore()
  const [loading, setLoading] = useState(true)
  const [activeApp, setActiveApp] = useState<Application | null>(null)
  const [prepLoading, setPrepLoading] = useState(false)
  const [prepQuestions, setPrepQuestions] = useState<{ question: string; category: string; hint: string }[]>([])
  const [gmailSyncing, setGmailSyncing] = useState(false)
  const [stats, setStats] = useState({ scraped: 0, applied: 0, interviews: 0, avgScore: 0 })

  const loadBoard = useCallback(async () => {
    setLoading(true)
    try {
      const data = await applicationsApi.kanban(userId)
      setBoard(data)
      // Compute stats
      const all = Object.values(data).flat()
      const applied = (data.applied?.length ?? 0) + (data.phone_screen?.length ?? 0) + (data.interview?.length ?? 0) + (data.offer?.length ?? 0)
      const interviews = (data.interview?.length ?? 0) + (data.offer?.length ?? 0)
      const scores = all.map(a => a.jobs?.match_score).filter((s): s is number => s != null)
      setStats({
        scraped: all.length,
        applied,
        interviews,
        avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
      })
    } catch {
      // Use empty board on error
      setBoard({ saved: [], applied: [], phone_screen: [], interview: [], offer: [], rejected: [], ghosted: [] } as KanbanBoard)
    } finally {
      setLoading(false)
    }
  }, [userId, setBoard])

  useEffect(() => { loadBoard() }, [loadBoard])

  async function moveCard(app: Application, newStatus: AppStatus) {
    await applicationsApi.updateStatus(app.id, newStatus)
    loadBoard()
    if (activeApp?.id === app.id) setActiveApp({ ...activeApp, status: newStatus })
  }

  async function generatePrep() {
    if (!activeApp?.jobs) return
    setPrepLoading(true)
    try {
      const result = await aiApi.interviewPrep(activeApp.jobs)
      setPrepQuestions(result.questions)
    } finally {
      setPrepLoading(false)
    }
  }

  return (
    <div className="flex h-screen">
      {/* Main kanban area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <div>
            <h1 className="text-base font-semibold">Pipeline</h1>
            <p className="text-xs text-zinc-500 mt-0.5">Track every application in one board</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadBoard}
              className="btn-ghost text-xs flex items-center gap-1.5"
            >
              <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
                <path d="M23 4v6h-6M1 20v-6h6" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Refresh
            </button>
          </div>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-4 gap-3 px-6 py-4 border-b border-zinc-800">
          {[
            { label: 'Tracked', value: stats.scraped },
            { label: 'Applied', value: stats.applied },
            { label: 'Interviews', value: stats.interviews },
            { label: 'Avg match', value: stats.avgScore ? `${stats.avgScore}%` : '—' },
          ].map(({ label, value }) => (
            <div key={label} className="bg-zinc-900 rounded-lg px-4 py-3 border border-zinc-800">
              <div className="text-xl font-semibold">{value}</div>
              <div className="text-xs text-zinc-500 mt-0.5">{label}</div>
            </div>
          ))}
        </div>

        {/* Kanban board */}
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Spinner size={24} />
          </div>
        ) : (
          <div className="flex-1 overflow-x-auto">
            <div className="flex gap-3 px-6 py-4 h-full" style={{ minWidth: `${COLUMNS.length * 220}px` }}>
              {COLUMNS.map(({ status, label }) => {
                const cards = board?.[status] ?? []
                return (
                  <div key={status} className="flex flex-col w-52 shrink-0">
                    {/* Column header */}
                    <div className="flex items-center justify-between mb-2 px-1">
                      <span className="text-xs font-medium text-zinc-400">{label}</span>
                      <span className="text-xs text-zinc-600 bg-zinc-800 px-1.5 py-0.5 rounded-full">
                        {cards.length}
                      </span>
                    </div>

                    {/* Cards */}
                    <div className="kanban-col flex-1">
                      {cards.length === 0 && (
                        <div className="border border-dashed border-zinc-800 rounded-lg h-16 flex items-center justify-center">
                          <span className="text-xs text-zinc-700">Empty</span>
                        </div>
                      )}
                      {cards.map((app) => (
                        <JobCard
                          key={app.id}
                          app={app}
                          active={activeApp?.id === app.id}
                          onClick={() => {
                            setActiveApp(app)
                            setPrepQuestions([])
                          }}
                          onMove={moveCard}
                          columns={COLUMNS}
                        />
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Right panel — job detail */}
      {activeApp && (
        <aside className="w-80 shrink-0 border-l border-zinc-800 flex flex-col overflow-y-auto bg-zinc-950">
          <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
            <h3 className="text-sm font-semibold truncate">{activeApp.jobs?.company}</h3>
            <button onClick={() => setActiveApp(null)} className="text-zinc-600 hover:text-zinc-300 text-lg leading-none">×</button>
          </div>

          <div className="px-5 py-4 space-y-5">
            {/* Job info */}
            <div>
              <p className="text-sm font-medium text-zinc-100">{activeApp.jobs?.title}</p>
              <p className="text-xs text-zinc-500 mt-1">{activeApp.jobs?.location}</p>
              <div className="flex items-center gap-2 mt-2">
                <StatusBadge status={activeApp.status} />
                {activeApp.jobs?.match_score != null && (
                  <ScorePill score={activeApp.jobs.match_score} />
                )}
              </div>
            </div>

            {/* Keyword gap */}
            {(activeApp.jobs?.missing_keywords?.length ?? 0) > 0 && (
              <div>
                <p className="text-xs font-medium text-zinc-400 mb-2 uppercase tracking-wider">Keyword gap</p>
                <KeywordGapBar keywords={activeApp.jobs!.missing_keywords.slice(0, 8)} present={false} />
                {(activeApp.jobs?.matching_keywords?.length ?? 0) > 0 && (
                  <div className="mt-2">
                    <KeywordGapBar keywords={activeApp.jobs!.matching_keywords.slice(0, 5)} present={true} />
                  </div>
                )}
              </div>
            )}

            {/* Move status */}
            <div>
              <p className="text-xs font-medium text-zinc-400 mb-2 uppercase tracking-wider">Move to</p>
              <div className="flex flex-wrap gap-1.5">
                {COLUMNS.filter(c => c.status !== activeApp.status).map(({ status, label }) => (
                  <button
                    key={status}
                    onClick={() => moveCard(activeApp, status)}
                    className="text-xs px-2 py-1 rounded bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200 transition-colors"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Interview prep */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Interview prep</p>
                <button
                  onClick={generatePrep}
                  disabled={prepLoading}
                  className="text-xs text-emerald-500 hover:text-emerald-400 disabled:opacity-50 flex items-center gap-1"
                >
                  {prepLoading ? <Spinner size={12} /> : null}
                  Generate
                </button>
              </div>
              {prepQuestions.length > 0 ? (
                <div className="space-y-2">
                  {prepQuestions.slice(0, 5).map((q, i) => (
                    <div key={i} className="bg-zinc-900 rounded-lg p-3 border border-zinc-800">
                      <p className="text-xs text-zinc-300 leading-relaxed">{q.question}</p>
                      <p className="text-xs text-zinc-600 mt-1">{q.hint}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-600">
                  Click Generate to create 10 role-specific questions
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-2">
              <a
                href={activeApp.jobs?.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline w-full text-center block"
              >
                View job posting ↗
              </a>
            </div>
          </div>
        </aside>
      )}
    </div>
  )
}

function JobCard({
  app,
  active,
  onClick,
  onMove,
  columns,
}: {
  app: Application
  active: boolean
  onClick: () => void
  onMove: (app: Application, status: AppStatus) => void
  columns: { status: AppStatus; label: string }[]
}) {
  const job = app.jobs
  return (
    <div
      onClick={onClick}
      className={clsx(
        'card p-3 cursor-pointer transition-all animate-fade-in',
        active ? 'border-zinc-600 bg-zinc-800' : 'hover:border-zinc-700 hover:bg-zinc-800/50'
      )}
    >
      <p className="text-xs text-zinc-500 mb-0.5 truncate">{job?.company}</p>
      <p className="text-sm font-medium text-zinc-100 leading-tight truncate">{job?.title}</p>
      <div className="flex items-center gap-1.5 mt-2">
        {job?.match_score != null && <ScorePill score={job.match_score} />}
        {(job?.missing_keywords?.length ?? 0) > 0 && (
          <span className="text-xs text-red-500 font-mono">
            -{job!.missing_keywords.length} kw
          </span>
        )}
      </div>
    </div>
  )
}
