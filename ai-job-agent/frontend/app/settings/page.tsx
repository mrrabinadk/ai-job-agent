'use client'

import { useState } from 'react'
import { gmailApi } from '@/lib/api'
import { useStore } from '@/lib/store'
import { Spinner } from '@/components/ui'

export default function SettingsPage() {
  const { userId, gmailToken, setGmailToken } = useStore()
  const [syncing, setSyncing] = useState(false)
  const [syncResult, setSyncResult] = useState<{ updates_applied: number } | null>(null)
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

  async function syncGmail() {
    if (!gmailToken) return
    setSyncing(true)
    try {
      const result = await gmailApi.sync(userId, gmailToken)
      setSyncResult(result)
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-8 space-y-8">
      <div>
        <h1 className="text-base font-semibold">Settings</h1>
        <p className="text-xs text-zinc-500 mt-0.5">Integrations and preferences</p>
      </div>

      {/* Gmail sync */}
      <div className="card p-6 space-y-4" id="gmail">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-red-950 border border-red-900 flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" stroke="#ef4444" strokeWidth="1.5"/>
              <polyline points="22,6 12,13 2,6" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </div>
          <div>
            <h3 className="text-sm font-medium">Gmail sync</h3>
            <p className="text-xs text-zinc-500">Auto-update application statuses from your inbox</p>
          </div>
          <div className="ml-auto">
            {gmailToken ? (
              <span className="flex items-center gap-1.5 text-xs text-emerald-500">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Connected
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs text-zinc-500">
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
                Not connected
              </span>
            )}
          </div>
        </div>

        <p className="text-xs text-zinc-500 leading-relaxed">
          When connected, JobAgent scans your inbox for emails matching tracked companies and
          automatically updates statuses like "Applied → Interview" or "→ Rejected".
          Only reads email subjects and snippets — never full content.
        </p>

        <div className="flex gap-2">
          <a
            href={`${apiUrl}/api/gmail/connect`}
            className="btn-outline text-xs"
          >
            {gmailToken ? 'Reconnect Gmail' : 'Connect Gmail'}
          </a>
          {gmailToken && (
            <button
              onClick={syncGmail}
              disabled={syncing}
              className="btn-primary text-xs flex items-center gap-1.5"
            >
              {syncing ? <Spinner size={12} /> : null}
              {syncing ? 'Syncing…' : 'Sync now'}
            </button>
          )}
        </div>

        {syncResult && (
          <div className="p-3 rounded-lg bg-emerald-950 border border-emerald-900">
            <p className="text-xs text-emerald-400">
              ✓ Sync complete — {syncResult.updates_applied} status update{syncResult.updates_applied !== 1 ? 's' : ''} applied
            </p>
          </div>
        )}
      </div>

      {/* API keys info */}
      <div className="card p-6 space-y-4">
        <h3 className="text-sm font-medium">API configuration</h3>
        <p className="text-xs text-zinc-500 leading-relaxed">
          Configure your API keys in the backend <code className="text-zinc-300 bg-zinc-800 px-1 py-0.5 rounded">.env</code> file.
          These are never exposed to the frontend.
        </p>
        <div className="space-y-2">
          {[
            { key: 'ANTHROPIC_API_KEY', desc: 'Required — powers all AI features', required: true },
            { key: 'SUPABASE_URL + SUPABASE_ANON_KEY', desc: 'Required — database and auth', required: true },
            { key: 'SERPAPI_KEY', desc: 'Google Jobs scraping', required: false },
            { key: 'RAPIDAPI_KEY', desc: 'LinkedIn Jobs scraping', required: false },
            { key: 'GOOGLE_CLIENT_ID + SECRET', desc: 'Gmail OAuth sync', required: false },
          ].map(({ key, desc, required }) => (
            <div key={key} className="flex items-center gap-3 py-2 border-b border-zinc-800 last:border-0">
              <code className="text-xs font-mono text-zinc-300 min-w-0">{key}</code>
              <span className="text-xs text-zinc-600 flex-1">{desc}</span>
              <span className={`text-xs px-1.5 py-0.5 rounded ${required ? 'bg-red-950 text-red-400' : 'bg-zinc-800 text-zinc-500'}`}>
                {required ? 'Required' : 'Optional'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Danger zone */}
      <div className="card p-6 space-y-3 border-red-900/30">
        <h3 className="text-sm font-medium text-red-400">Danger zone</h3>
        <p className="text-xs text-zinc-500">Permanently delete all your data.</p>
        <button className="btn-danger text-xs">Delete all data</button>
      </div>
    </div>
  )
}
