import clsx from 'clsx'
import { AppStatus } from '@/lib/api'

// ── Status Badge ──────────────────────────────────────────────────────────────

const STATUS_LABELS: Record<AppStatus, string> = {
  saved: 'Saved',
  applied: 'Applied',
  phone_screen: 'Phone screen',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  ghosted: 'Ghosted',
}

const STATUS_CLASS: Record<AppStatus, string> = {
  saved: 'badge-saved',
  applied: 'badge-applied',
  phone_screen: 'badge-phone',
  interview: 'badge-interview',
  offer: 'badge-offer',
  rejected: 'badge-rejected',
  ghosted: 'badge-ghosted',
}

export function StatusBadge({ status }: { status: AppStatus }) {
  return (
    <span className={clsx('badge', STATUS_CLASS[status])}>
      {STATUS_LABELS[status]}
    </span>
  )
}

// ── Match Score ───────────────────────────────────────────────────────────────

export function ScorePill({ score }: { score: number | null }) {
  if (score === null) return null
  const cls =
    score >= 80 ? 'score-high' : score >= 60 ? 'score-medium' : 'score-low'
  return <span className={clsx('score-pill', cls)}>{Math.round(score)}%</span>
}

// ── Spinner ───────────────────────────────────────────────────────────────────

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="animate-spin"
    >
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
    </svg>
  )
}

// ── Empty state ───────────────────────────────────────────────────────────────

export function EmptyState({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center mb-3">
        <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" className="text-zinc-500">
          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35" strokeLinecap="round"/>
        </svg>
      </div>
      <p className="text-sm font-medium text-zinc-300">{title}</p>
      {subtitle && <p className="text-xs text-zinc-600 mt-1 max-w-xs">{subtitle}</p>}
    </div>
  )
}

// ── Keyword gap bar ───────────────────────────────────────────────────────────

export function KeywordGapBar({
  keywords,
  present = false,
}: {
  keywords: string[]
  present?: boolean
}) {
  if (!keywords.length) return null
  return (
    <div className="space-y-1.5">
      {keywords.map((kw) => (
        <div key={kw} className="flex items-center gap-2">
          <span
            className={clsx(
              'text-xs px-1.5 py-0.5 rounded font-mono shrink-0',
              present
                ? 'bg-emerald-950 text-emerald-500'
                : 'bg-red-950 text-red-400'
            )}
          >
            {present ? '✓' : '✗'}
          </span>
          <span className="text-xs text-zinc-400 truncate">{kw}</span>
        </div>
      ))}
    </div>
  )
}

// ── Section header ────────────────────────────────────────────────────────────

export function SectionHeader({
  title,
  action,
}: {
  title: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between mb-4">
      <h2 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider">{title}</h2>
      {action}
    </div>
  )
}
