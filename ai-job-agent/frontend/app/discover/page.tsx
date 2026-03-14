'use client'

import { useState } from 'react'
import { jobsApi, applicationsApi, type Job } from '@/lib/api'
import { useStore } from '@/lib/store'
import { ScorePill, Spinner, EmptyState } from '@/components/ui'

export default function DiscoverPage() {
  const { userId, profile } = useStore()
  const [query, setQuery] = useState(profile?.target_roles?.[0] ?? '')
  const [location, setLocation] = useState(profile?.location ?? '')
  const [minScore, setMinScore] = useState(60)
  const [loading, setLoading] = useState(false)
  const [jobs, setJobs] = useState<Job[]>([])
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())
  const [savingId, setSavingId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Job | null>(null)

  async function scrape() {
    if (!query.trim()) return
    setLoading(true)
    setJobs([])
    try {
      const result = await jobsApi.scrape({
        query,
        location,
        min_score: minScore,
        user_profile: profile ?? {},
      })
      setJobs(result.jobs)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  async function saveJob(job: Job) {
    setSavingId(job.id)
    try {
      await applicationsApi.create({ user_id: userId, job_id: job.id, status: 'saved' })
      setSavedIds((s) => new Set([...s, job.id]))
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="flex h-screen">
      {/* Left: search + results */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-800">
          <h1 className="text-base font-semibold">Discover jobs</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Search across Google Jobs, LinkedIn, and Indeed simultaneously</p>
        </div>

        {/* Search form */}
        <div className="px-6 py-4 border-b border-zinc-800 bg-zinc-900/40">
          <div className="flex gap-3">
            <input
              className="input flex-1"
              placeholder="Job title, role, or keywords…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && scrape()}
            />
            <input
              className="input w-44"
              placeholder="Location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-500 whitespace-nowrap">Min match</span>
              <input
                type="range" min="0" max="90" step="5"
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="w-24"
              />
              <span className="text-xs font-mono text-zinc-400 w-8">{minScore}%</span>
            </div>
            <button
              className="btn-primary flex items-center gap-2 whitespace-nowrap"
              onClick={scrape}
              disabled={loading}
            >
              {loading ? <Spinner size={14} /> : (
                <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35" strokeLinecap="round"/>
                </svg>
              )}
              {loading ? 'Searching…' : 'Search'}
            </button>
          </div>
        </div>

        {/* Results list */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <div className="flex flex-col items-center py-20 gap-3">
              <Spinner size={28} />
              <p className="text-sm text-zinc-500">Scraping all platforms and scoring against your profile…</p>
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState
              title="No jobs yet"
              subtitle="Enter a search query above to pull jobs from Google, LinkedIn, and Indeed"
            />
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-zinc-600 mb-3">{jobs.length} jobs found</p>
              {jobs.map((job) => (
                <div
                  key={job.id}
                  onClick={() => setSelected(job)}
                  className={`card p-4 cursor-pointer transition-all hover:border-zinc-700 ${selected?.id === job.id ? 'border-zinc-600 bg-zinc-800/60' : ''}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-500 mb-0.5">{job.company} · {job.location}</p>
                      <p className="text-sm font-medium text-zinc-100 truncate">{job.title}</p>
                      <div className="flex items-center gap-2 mt-1.5">
                        <ScorePill score={job.match_score} />
                        <span className="text-xs text-zinc-600 capitalize">{job.source}</span>
                        {(job.missing_keywords?.length ?? 0) > 0 && (
                          <span className="text-xs text-red-500">
                            {job.missing_keywords.length} missing keywords
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); saveJob(job) }}
                      disabled={savedIds.has(job.id) || savingId === job.id}
                      className={`shrink-0 text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                        savedIds.has(job.id)
                          ? 'border-emerald-800 text-emerald-600 bg-emerald-950 cursor-default'
                          : 'border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      {savingId === job.id ? <Spinner size={12} /> : savedIds.has(job.id) ? '✓ Saved' : 'Save'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: job detail */}
      {selected && (
        <aside className="w-96 shrink-0 border-l border-zinc-800 flex flex-col overflow-y-auto">
          <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800 sticky top-0 bg-zinc-950 z-10">
            <div>
              <p className="text-xs text-zinc-500">{selected.company}</p>
              <h3 className="text-sm font-semibold">{selected.title}</h3>
            </div>
            <button onClick={() => setSelected(null)} className="text-zinc-600 hover:text-zinc-300 text-lg leading-none">×</button>
          </div>

          <div className="px-5 py-4 space-y-4">
            {/* Score breakdown */}
            {selected.match_score != null && (
              <div className="card p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-zinc-400">Match score</span>
                  <ScorePill score={selected.match_score} />
                </div>

                {selected.matching_keywords?.length > 0 && (
                  <div className="mb-3">
                    <p className="text-xs text-zinc-600 mb-1.5">Present in your CV</p>
                    <div className="flex flex-wrap gap-1">
                      {selected.matching_keywords.map(kw => (
                        <span key={kw} className="text-xs px-2 py-0.5 rounded bg-emerald-950 text-emerald-500 font-mono">{kw}</span>
                      ))}
                    </div>
                  </div>
                )}

                {selected.missing_keywords?.length > 0 && (
                  <div>
                    <p className="text-xs text-zinc-600 mb-1.5">Missing — add to your CV</p>
                    <div className="flex flex-wrap gap-1">
                      {selected.missing_keywords.map(kw => (
                        <span key={kw} className="text-xs px-2 py-0.5 rounded bg-red-950 text-red-400 font-mono">{kw}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Description */}
            <div>
              <p className="text-xs font-medium text-zinc-400 mb-2 uppercase tracking-wider">Description</p>
              <p className="text-xs text-zinc-400 leading-relaxed whitespace-pre-wrap line-clamp-[20]">
                {selected.description}
              </p>
            </div>

            {/* CTA */}
            <div className="space-y-2 pt-2">
              <button
                onClick={() => saveJob(selected)}
                disabled={savedIds.has(selected.id)}
                className={savedIds.has(selected.id) ? 'btn-outline w-full opacity-50 cursor-default' : 'btn-primary w-full'}
              >
                {savedIds.has(selected.id) ? '✓ Saved to pipeline' : 'Save to pipeline'}
              </button>
              <a
                href={selected.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost w-full text-center block text-xs"
              >
                View on {selected.source} ↗
              </a>
            </div>
          </div>
        </aside>
      )}
    </div>
  )
}
