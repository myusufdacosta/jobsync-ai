'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { APPLICATION_STATUSES, type ApplicationStatus } from '@/lib/analysis'

export const STATUS_STYLES: Record<ApplicationStatus, string> = {
  saved: 'bg-white/5 border-white/10 text-white/70',
  applied: 'bg-blue-500/10 border-blue-500/30 text-blue-300',
  interviewing: 'bg-purple-500/15 border-purple-500/30 text-purple-200',
  offer: 'bg-green-500/10 border-green-500/30 text-green-300',
  rejected: 'bg-red-500/10 border-red-500/20 text-red-300',
}

// Application tracker: where this job application stands. Saved straight to
// the user's own analysis row (RLS + column grants allow only this field).
export default function StatusSelect({
  analysisId,
  initial,
  onChange,
  compact = false,
}: {
  analysisId: string
  initial: ApplicationStatus
  onChange?: (status: ApplicationStatus) => void
  compact?: boolean
}) {
  const [supabase] = useState(createClient)
  const [status, setStatus] = useState<ApplicationStatus>(initial)
  const [failed, setFailed] = useState(false)

  const update = async (next: ApplicationStatus) => {
    const previous = status
    setStatus(next)
    setFailed(false)
    const { error } = await supabase
      .from('analyses')
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq('id', analysisId)
    if (error) {
      setStatus(previous)
      setFailed(true)
    } else {
      onChange?.(next)
    }
  }

  return (
    <div className={compact ? '' : 'shrink-0 text-right'}>
      {!compact && <label htmlFor={`status-${analysisId}`} className="block text-white/40 text-xs mb-1">Application</label>}
      <select
        id={`status-${analysisId}`}
        aria-label="Application status"
        value={status}
        onChange={(e) => update(e.target.value as ApplicationStatus)}
        onClick={(e) => e.stopPropagation()}
        className={`border rounded-lg px-2 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500 ${STATUS_STYLES[status]}`}
      >
        {APPLICATION_STATUSES.map((s) => (
          <option key={s.value} value={s.value} className="bg-slate-900 text-white">{s.label}</option>
        ))}
      </select>
      {failed && <p className="text-red-300 text-xs mt-1">Couldn&apos;t save</p>}
    </div>
  )
}
