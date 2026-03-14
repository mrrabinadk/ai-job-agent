'use client'

import { useState, useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { profileApi } from '@/lib/api'
import { useStore } from '@/lib/store'
import { Spinner } from '@/components/ui'

export default function ProfilePage() {
  const { userId, profile, setProfile, writingSamples, setWritingSamples } = useStore()
  const [tab, setTab] = useState<'cv' | 'skills' | 'voice'>('cv')
  const [saving, setSaving] = useState(false)
  const [cvText, setCvText] = useState('')
  const [parsing, setParsing] = useState(false)
  const [newSample, setNewSample] = useState('')
  const [sampleLabel, setSampleLabel] = useState('')
  const [skills, setSkills] = useState<string[]>(profile?.skills ?? [])
  const [newSkill, setNewSkill] = useState('')
  const [roles, setRoles] = useState<string[]>(profile?.target_roles ?? [])
  const [newRole, setNewRole] = useState('')
  const [location, setLocation] = useState(profile?.location ?? '')
  const [years, setYears] = useState(profile?.years_experience ?? 0)

  const onDrop = useCallback(async (files: File[]) => {
    const file = files[0]
    if (!file) return
    // Read as text (works for .txt; for PDF use a parser)
    const text = await file.text()
    setCvText(text)
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'text/plain': ['.txt'], 'application/pdf': ['.pdf'] },
    maxFiles: 1,
  })

  async function parseCV() {
    if (!cvText.trim()) return
    setParsing(true)
    try {
      const parsed = await profileApi.parseCV(userId, cvText) as any
      const updated = {
        user_id: userId,
        master_cv_json: parsed,
        skills: parsed.skills ?? [],
        target_roles: profile?.target_roles ?? [],
        location: profile?.location ?? '',
        years_experience: parsed.years_experience ?? 0,
      }
      await profileApi.update(updated as any)
      setProfile(updated as any)
      setSkills(parsed.skills ?? [])
      setYears(parsed.years_experience ?? 0)
      alert('CV parsed and saved!')
    } finally {
      setParsing(false)
    }
  }

  async function saveProfile() {
    setSaving(true)
    try {
      const updated = {
        user_id: userId,
        master_cv_json: profile?.master_cv_json ?? {},
        skills,
        target_roles: roles,
        location,
        years_experience: years,
      }
      const saved = await profileApi.update(updated as any)
      setProfile(saved)
    } finally {
      setSaving(false)
    }
  }

  async function addSample() {
    if (!newSample.trim()) return
    const updated = [...writingSamples, newSample.trim()]
    setWritingSamples(updated)
    await profileApi.addWritingSample(userId, newSample.trim(), sampleLabel)
    setNewSample('')
    setSampleLabel('')
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-8">
      <div className="mb-6">
        <h1 className="text-base font-semibold">Profile</h1>
        <p className="text-xs text-zinc-500 mt-0.5">Your master CV, skills, and writing voice</p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-800 mb-6">
        {(['cv', 'skills', 'voice'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`text-xs py-2.5 px-1 mr-5 border-b-2 transition-colors capitalize ${
              tab === t ? 'border-white text-white' : 'border-transparent text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {t === 'cv' ? 'Master CV' : t === 'voice' ? 'Ghost Writer samples' : 'Skills & preferences'}
          </button>
        ))}
      </div>

      {/* CV tab */}
      {tab === 'cv' && (
        <div className="space-y-4">
          <p className="text-xs text-zinc-400 leading-relaxed">
            Paste or upload your full CV. The AI will parse it into structured data used for match scoring and document generation.
          </p>

          {/* Dropzone */}
          <div
            {...getRootProps()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              isDragActive ? 'border-zinc-500 bg-zinc-900' : 'border-zinc-800 hover:border-zinc-700'
            }`}
          >
            <input {...getInputProps()} />
            <p className="text-sm text-zinc-500">
              {isDragActive ? 'Drop it here' : 'Drop your CV here, or click to browse'}
            </p>
            <p className="text-xs text-zinc-700 mt-1">.txt or .pdf</p>
          </div>

          <p className="text-xs text-zinc-600 text-center">— or paste text below —</p>

          <textarea
            className="input w-full h-64 text-xs font-mono leading-relaxed resize-none"
            placeholder="Paste your CV text here…"
            value={cvText}
            onChange={(e) => setCvText(e.target.value)}
          />

          <div className="flex justify-end">
            <button
              onClick={parseCV}
              disabled={parsing || !cvText.trim()}
              className="btn-primary flex items-center gap-2"
            >
              {parsing ? <Spinner size={14} /> : null}
              {parsing ? 'Parsing…' : 'Parse & save CV'}
            </button>
          </div>

          {profile?.master_cv_json && Object.keys(profile.master_cv_json).length > 0 && (
            <div className="card p-4">
              <p className="text-xs font-medium text-zinc-400 mb-2">Parsed CV summary</p>
              <div className="text-xs text-zinc-500 font-mono bg-zinc-950 rounded-lg p-3 max-h-40 overflow-y-auto">
                {JSON.stringify(profile.master_cv_json, null, 2)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Skills tab */}
      {tab === 'skills' && (
        <div className="space-y-6">
          {/* Skills */}
          <div>
            <p className="text-xs font-medium text-zinc-400 mb-3 uppercase tracking-wider">Skills</p>
            <div className="flex flex-wrap gap-2 mb-3">
              {skills.map((s) => (
                <span
                  key={s}
                  className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300"
                >
                  {s}
                  <button
                    onClick={() => setSkills(skills.filter((x) => x !== s))}
                    className="text-zinc-600 hover:text-zinc-300"
                  >×</button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                className="input flex-1"
                placeholder="Add a skill…"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && newSkill.trim()) { setSkills([...skills, newSkill.trim()]); setNewSkill('') } }}
              />
              <button
                onClick={() => { if (newSkill.trim()) { setSkills([...skills, newSkill.trim()]); setNewSkill('') } }}
                className="btn-outline"
              >Add</button>
            </div>
          </div>

          {/* Target roles */}
          <div>
            <p className="text-xs font-medium text-zinc-400 mb-3 uppercase tracking-wider">Target roles</p>
            <div className="flex flex-wrap gap-2 mb-3">
              {roles.map((r) => (
                <span key={r} className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300">
                  {r}
                  <button onClick={() => setRoles(roles.filter((x) => x !== r))} className="text-zinc-600 hover:text-zinc-300">×</button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input className="input flex-1" placeholder="e.g. Senior Engineer" value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && newRole.trim()) { setRoles([...roles, newRole.trim()]); setNewRole('') } }} />
              <button onClick={() => { if (newRole.trim()) { setRoles([...roles, newRole.trim()]); setNewRole('') } }} className="btn-outline">Add</button>
            </div>
          </div>

          {/* Location & experience */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-zinc-400 block mb-1.5">Location</label>
              <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Helsinki, FI" />
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1.5">Years of experience</label>
              <input type="number" className="input" value={years} onChange={(e) => setYears(Number(e.target.value))} min={0} max={40} />
            </div>
          </div>

          <div className="flex justify-end">
            <button onClick={saveProfile} disabled={saving} className="btn-primary flex items-center gap-2">
              {saving ? <Spinner size={14} /> : null}
              {saving ? 'Saving…' : 'Save profile'}
            </button>
          </div>
        </div>
      )}

      {/* Ghost Writer tab */}
      {tab === 'voice' && (
        <div className="space-y-4">
          <p className="text-xs text-zinc-400 leading-relaxed">
            Add 2–4 samples of your own writing (emails, blog posts, LinkedIn posts, Slack messages).
            The AI will analyze your voice and mimic it when generating cover letters.
          </p>

          {writingSamples.map((s, i) => (
            <div key={i} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs text-zinc-400 leading-relaxed flex-1 line-clamp-4">{s}</p>
                <button
                  onClick={() => setWritingSamples(writingSamples.filter((_, j) => j !== i))}
                  className="text-zinc-600 hover:text-zinc-300 shrink-0"
                >×</button>
              </div>
            </div>
          ))}

          <div className="card p-4 space-y-3">
            <input
              className="input"
              placeholder="Sample label (optional) — e.g. 'Work email'"
              value={sampleLabel}
              onChange={(e) => setSampleLabel(e.target.value)}
            />
            <textarea
              className="input h-32 resize-none text-xs leading-relaxed"
              placeholder="Paste a sample of your writing here…"
              value={newSample}
              onChange={(e) => setNewSample(e.target.value)}
            />
            <div className="flex justify-end">
              <button onClick={addSample} disabled={!newSample.trim()} className="btn-primary text-xs">
                Add sample
              </button>
            </div>
          </div>

          {writingSamples.length >= 2 && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-950 border border-emerald-900">
              <span className="text-emerald-500 text-sm">✓</span>
              <p className="text-xs text-emerald-400">
                Ghost Writer ready — {writingSamples.length} samples loaded. Enable in Documents → Cover letter tab.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
