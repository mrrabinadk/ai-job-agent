'use client'

import { useState } from 'react'
import { aiApi, documentsApi, applicationsApi, type Application } from '@/lib/api'
import { useStore } from '@/lib/store'
import { Spinner, StatusBadge } from '@/components/ui'

export default function DocumentsPage() {
  const { userId, profile, writingSamples } = useStore()
  const [apps, setApps] = useState<Application[]>([])
  const [selected, setSelected] = useState<Application | null>(null)
  const [tab, setTab] = useState<'cv' | 'cover-letter'>('cv')
  const [loading, setLoading] = useState(false)
  const [appsLoaded, setAppsLoaded] = useState(false)

  // CV rewrite state
  const [bullets, setBullets] = useState<string[]>([])
  const [rewrites, setRewrites] = useState<{ original: string; rewritten: string; keywords_added: string[] }[]>([])
  const [accepted, setAccepted] = useState<Set<number>>(new Set())

  // Cover letter state
  const [coverLetter, setCoverLetter] = useState('')
  const [ghostWriter, setGhostWriter] = useState(false)
  const [generating, setGenerating] = useState(false)

  // Docs
  const [docUrls, setDocUrls] = useState<{ cv?: string; cover_letter?: string }>({})

  async function loadApps() {
    if (appsLoaded) return
    setLoading(true)
    const data = await applicationsApi.list(userId)
    setApps(data)
    setAppsLoaded(true)
    setLoading(false)
  }

  async function selectApp(app: Application) {
    setSelected(app)
    setRewrites([])
    setCoverLetter('')
    setDocUrls({})
    setAccepted(new Set())

    // Pre-populate bullets from profile CV
    const exp = (profile?.master_cv_json as any)?.experience ?? []
    const allBullets: string[] = exp.flatMap((e: any) => e.bullets ?? [])
    setBullets(allBullets)
  }

  async function rewriteCV() {
    if (!selected?.jobs || !bullets.length) return
    setGenerating(true)
    try {
      const result = await aiApi.rewriteBullet
        ? [] // handled below
        : []

      // Use full CV rewrite endpoint
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/ai/rewrite-cv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cv_bullets: bullets,
          job: selected.jobs,
          missing_keywords: selected.jobs.missing_keywords ?? [],
        }),
      })
      const data = await res.json()
      setRewrites(Array.isArray(data) ? data : [])
    } finally {
      setGenerating(false)
    }
  }

  async function generateCoverLetter() {
    if (!selected?.jobs) return
    setGenerating(true)
    try {
      const result = await aiApi.coverLetter(
        selected.jobs,
        profile ?? {},
        ghostWriter ? writingSamples : []
      )
      setCoverLetter(result.cover_letter)
    } finally {
      setGenerating(false)
    }
  }

  async function exportPDFs() {
    if (!selected?.jobs) return
    setLoading(true)
    try {
      // Build CV with accepted rewrites
      const cvData = { ...(profile?.master_cv_json as any) }
      if (accepted.size > 0 && rewrites.length > 0) {
        let bulletIdx = 0
        cvData.experience = cvData.experience?.map((exp: any) => ({
          ...exp,
          bullets: exp.bullets?.map((_: string) => {
            const rewrite = rewrites[bulletIdx]
            const result = accepted.has(bulletIdx) && rewrite
              ? rewrite.rewritten
              : _
            bulletIdx++
            return result
          }),
        }))
      }

      const result = await documentsApi.generate(
        selected.id,
        selected.jobs,
        { ...profile, master_cv_json: cvData },
        ghostWriter ? writingSamples : []
      )
      setDocUrls({ cv: result.cv_url, cover_letter: result.cover_letter_url })
      if (!coverLetter) setCoverLetter(result.cover_letter_text)
    } finally {
      setLoading(false)
    }
  }

  // Load apps on first open
  if (!appsLoaded && typeof window !== 'undefined') loadApps()

  return (
    <div className="flex h-screen">
      {/* Left: application list */}
      <div className="w-64 shrink-0 border-r border-zinc-800 flex flex-col">
        <div className="px-4 py-4 border-b border-zinc-800">
          <h1 className="text-sm font-semibold">Documents</h1>
          <p className="text-xs text-zinc-500 mt-0.5">Generate tailored CV + cover letter</p>
        </div>
        <div className="flex-1 overflow-y-auto px-2 py-3">
          {loading ? (
            <div className="flex justify-center py-8"><Spinner /></div>
          ) : apps.length === 0 ? (
            <p className="text-xs text-zinc-600 px-3">No applications yet</p>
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

      {/* Right: doc editor */}
      {!selected ? (
        <div className="flex-1 flex items-center justify-center text-zinc-600">
          <div className="text-center">
            <p className="text-sm">Select an application to generate documents</p>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
            <div>
              <p className="text-xs text-zinc-500">{selected.jobs?.company}</p>
              <h2 className="text-sm font-semibold">{selected.jobs?.title}</h2>
            </div>
            <div className="flex items-center gap-2">
              {(docUrls.cv || docUrls.cover_letter) && (
                <div className="flex gap-2">
                  {docUrls.cv && (
                    <a href={docUrls.cv} target="_blank" className="btn-outline text-xs">↓ CV PDF</a>
                  )}
                  {docUrls.cover_letter && (
                    <a href={docUrls.cover_letter} target="_blank" className="btn-outline text-xs">↓ Cover letter PDF</a>
                  )}
                </div>
              )}
              <button
                onClick={exportPDFs}
                disabled={loading}
                className="btn-primary text-xs flex items-center gap-1.5"
              >
                {loading ? <Spinner size={12} /> : null}
                Export PDFs
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex border-b border-zinc-800 px-6">
            {(['cv', 'cover-letter'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`text-xs py-3 px-1 mr-5 border-b-2 transition-colors ${
                  tab === t
                    ? 'border-white text-white'
                    : 'border-transparent text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {t === 'cv' ? 'CV rewriter' : 'Cover letter'}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {tab === 'cv' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-zinc-400">
                    AI rewrites your CV bullets to include {selected.jobs?.missing_keywords?.length ?? 0} missing keywords.
                    Approve each change individually.
                  </p>
                  <button
                    onClick={rewriteCV}
                    disabled={generating || !bullets.length}
                    className="btn-primary text-xs flex items-center gap-1.5"
                  >
                    {generating ? <Spinner size={12} /> : null}
                    {generating ? 'Rewriting…' : 'Rewrite with AI'}
                  </button>
                </div>

                {/* Missing keywords */}
                {(selected.jobs?.missing_keywords?.length ?? 0) > 0 && (
                  <div className="card p-4">
                    <p className="text-xs text-zinc-400 mb-2">Keywords to add</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selected.jobs!.missing_keywords.map(kw => (
                        <span key={kw} className="text-xs px-2 py-0.5 rounded bg-red-950 text-red-400 font-mono">{kw}</span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Bullet rewrites */}
                {rewrites.length > 0 ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-zinc-400">{accepted.size}/{rewrites.length} changes accepted</p>
                      <button
                        onClick={() => setAccepted(new Set(rewrites.map((_, i) => i)))}
                        className="text-xs text-emerald-500 hover:text-emerald-400"
                      >
                        Accept all
                      </button>
                    </div>
                    {rewrites.map((r, i) => (
                      <div key={i} className="card p-4 space-y-2">
                        <p className="text-xs text-zinc-500 line-through leading-relaxed">{r.original}</p>
                        <p className="text-xs text-zinc-100 leading-relaxed">{r.rewritten}</p>
                        <div className="flex items-center justify-between">
                          <div className="flex flex-wrap gap-1">
                            {r.keywords_added?.map(kw => (
                              <span key={kw} className="text-xs px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-500 font-mono">+{kw}</span>
                            ))}
                          </div>
                          <button
                            onClick={() => {
                              const next = new Set(accepted)
                              accepted.has(i) ? next.delete(i) : next.add(i)
                              setAccepted(next)
                            }}
                            className={`text-xs px-3 py-1 rounded-lg transition-colors ${
                              accepted.has(i)
                                ? 'bg-emerald-900 text-emerald-400 border border-emerald-700'
                                : 'border border-zinc-700 text-zinc-500 hover:text-zinc-200'
                            }`}
                          >
                            {accepted.has(i) ? '✓ Accepted' : 'Accept'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : bullets.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs text-zinc-600">Current bullets:</p>
                    {bullets.map((b, i) => (
                      <div key={i} className="card p-3">
                        <p className="text-xs text-zinc-400 leading-relaxed">{b}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-600">Upload your CV in Profile to enable rewriting.</p>
                )}
              </div>
            ) : (
              /* Cover letter tab */
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <div
                        onClick={() => setGhostWriter(!ghostWriter)}
                        className={`w-8 h-4 rounded-full transition-colors relative ${ghostWriter ? 'bg-emerald-500' : 'bg-zinc-700'}`}
                      >
                        <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${ghostWriter ? 'translate-x-4' : 'translate-x-0.5'}`} />
                      </div>
                      <span className="text-xs text-zinc-400">
                        Ghost Writer mode
                        {ghostWriter && writingSamples.length > 0 && (
                          <span className="ml-1 text-emerald-500">({writingSamples.length} samples)</span>
                        )}
                      </span>
                    </label>
                    {ghostWriter && writingSamples.length === 0 && (
                      <span className="text-xs text-amber-500">Add writing samples in Profile →</span>
                    )}
                  </div>
                  <button
                    onClick={generateCoverLetter}
                    disabled={generating}
                    className="btn-primary text-xs flex items-center gap-1.5"
                  >
                    {generating ? <Spinner size={12} /> : null}
                    {generating ? 'Generating…' : 'Generate'}
                  </button>
                </div>

                {coverLetter ? (
                  <div className="space-y-3">
                    <textarea
                      value={coverLetter}
                      onChange={(e) => setCoverLetter(e.target.value)}
                      className="input w-full h-96 text-xs leading-relaxed font-mono resize-none"
                    />
                    <p className="text-xs text-zinc-600">You can edit the text above before exporting to PDF.</p>
                  </div>
                ) : (
                  <div className="card p-8 text-center">
                    <p className="text-sm text-zinc-500">
                      {ghostWriter
                        ? 'Click Generate to write a cover letter in your personal voice'
                        : 'Click Generate to write a tailored cover letter'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
