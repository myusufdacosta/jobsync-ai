'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import StatusSelect from '@/components/StatusSelect'
import { APPLICATION_STATUSES, jobLabel, scoreTone, type ApplicationStatus } from '@/lib/analysis'

type HistoryRow = {
  id: string
  created_at: string
  job_title: string | null
  company: string | null
  ats_score: number
  status: ApplicationStatus
}

type Filter = 'all' | ApplicationStatus

// Past analyses doubling as a job-application tracker.
export default function AnalysisHistory({ userId }: { userId: string }) {
  const [supabase] = useState(createClient)
  const [rows, setRows] = useState<HistoryRow[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')

  useEffect(() => {
    supabase
      .from('analyses')
      .select('id, created_at, job_title, company, ats_score, status')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => setRows((data as HistoryRow[] | null) ?? []))
  }, [supabase, userId])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows?.length ?? 0 }
    for (const r of rows ?? []) c[r.status] = (c[r.status] ?? 0) + 1
    return c
  }, [rows])

  const setStatus = (id: string, status: ApplicationStatus) =>
    setRows((current) => current?.map((r) => (r.id === id ? { ...r, status } : r)) ?? null)

  const visible = (rows ?? []).filter((r) => filter === 'all' || r.status === filter)

  return (
    <section className="mt-6 bg-white/5 border border-white/10 rounded-2xl p-6 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-5">
        <h2 className="text-white font-semibold text-lg">Your applications</h2>
        {rows && rows.length > 0 && (
          <p className="text-white/40 text-sm">
            {counts.applied ?? 0} applied · {counts.interviewing ?? 0} interviewing · {counts.offer ?? 0} offers
          </p>
        )}
      </div>

      {rows === null ? (
        <div className="space-y-3 animate-pulse" aria-hidden>
          {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl bg-white/5" />)}
        </div>
      ) : rows.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-white/50 mb-4">No analyses yet. Your results will be saved here so you can track each application.</p>
          <Link href="/upload" className="inline-block bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors">
            Analyse your first CV
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-4" role="tablist" aria-label="Filter by status">
            {([{ value: 'all', label: 'All' }, ...APPLICATION_STATUSES] as { value: Filter; label: string }[]).map((f) => (
              <button
                key={f.value}
                role="tab"
                aria-selected={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                  filter === f.value ? 'bg-purple-600 border-purple-500 text-white' : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                }`}
              >
                {f.label} {counts[f.value] ? <span className="opacity-60">{counts[f.value]}</span> : null}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <p className="text-white/40 text-sm py-6 text-center">Nothing here yet.</p>
          ) : (
            <ul className="divide-y divide-white/10">
              {visible.map((r) => {
                const tone = scoreTone(r.ats_score)
                return (
                  <li key={r.id} className="flex items-center gap-4 py-3">
                    <div className={`w-12 h-12 shrink-0 rounded-xl border flex items-center justify-center font-bold ${tone.panel} ${tone.text}`}>
                      {r.ats_score}
                    </div>
                    <Link href={`/results?id=${r.id}`} className="flex-1 min-w-0 group">
                      <p className="text-white text-sm font-medium truncate group-hover:text-purple-200 transition-colors">{jobLabel(r)}</p>
                      <p className="text-white/40 text-xs">
                        {new Date(r.created_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </Link>
                    <StatusSelect analysisId={r.id} initial={r.status ?? 'saved'} compact onChange={(s) => setStatus(r.id, s)} />
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
