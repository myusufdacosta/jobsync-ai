'use client'

import { useRef, useState, type ChangeEvent } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { MAX_CV_CHARS } from '@/lib/limits'
import { RESCORE_LIMITS, scoreTone, type Rescore } from '@/lib/analysis'
import { track } from '@/lib/analytics'

/**
 * Re-score an edited CV against the same job. `draft` is controlled by the
 * page so the tailored CV panel can drop its text in here.
 */
export default function RescorePanel({
  analysisId,
  originalScore,
  initial,
  used,
  isPro,
  draft,
  onDraftChange,
}: {
  analysisId: string
  originalScore: number
  initial: Rescore[]
  used: number
  isPro: boolean
  draft: string
  onDraftChange: (text: string) => void
}) {
  const [rescores, setRescores] = useState<Rescore[]>(initial)
  const [usedCount, setUsedCount] = useState(used)
  const [loading, setLoading] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [error, setError] = useState('')
  const [limitReached, setLimitReached] = useState(false)
  const [savedCvId, setSavedCvId] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [supabase] = useState(createClient)

  const limit = isPro ? RESCORE_LIMITS.pro : RESCORE_LIMITS.free
  const remaining = Math.max(0, limit - usedCount)
  const latest = rescores[rescores.length - 1]
  const tooLong = draft.length > MAX_CV_CHARS
  const history = [originalScore, ...rescores.map((r) => r.ats_score)]

  const onPdf = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setParsing(true)
    setError('')
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/parse-pdf', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) setError(data.error || 'Could not read that PDF.')
      else onDraftChange(data.text)
    } catch {
      setError('Could not upload that PDF. Paste the text instead.')
    } finally {
      setParsing(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const rescore = async () => {
    if (!draft.trim() || tooLong) return
    setLoading(true)
    setError('')
    setLimitReached(false)
    setSavedCvId(null)
    try {
      const res = await fetch('/api/rescore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysisId, cvText: draft }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Could not re-score your CV.')
        setLimitReached(Boolean(data.limitReached))
        return
      }
      setRescores((r) => [...r, data.rescore])
      setUsedCount(limit - data.remaining)
      track('rescore_completed', { score: data.rescore.ats_score, delta: data.rescore.ats_score - originalScore })
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Keep the improved version for future jobs.
  const saveAsCv = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data, error: dbError } = await supabase
      .from('cvs')
      .insert({ user_id: user.id, file_url: 'Improved CV', extracted_text: draft })
      .select('id')
      .single()
    if (dbError) setError('Could not save this CV. Please try again.')
    else setSavedCvId(data.id)
  }

  return (
    <section id="rescore" className="bg-white/5 border border-white/10 rounded-2xl p-6 sm:p-8 scroll-mt-8">
      <h2 className="text-white font-semibold mb-1">Made changes? Re-score your CV</h2>
      <p className="text-white/40 text-sm mb-5">
        Paste or upload your updated CV and we&apos;ll score it against this same job. Doesn&apos;t use your monthly analyses.
      </p>

      {rescores.length > 0 && (
        <div className="mb-6">
          <div className="flex flex-wrap items-center gap-2 mb-4" aria-label="Score history">
            {history.map((s, i) => (
              <span key={i} className="flex items-center gap-2">
                {i > 0 && <span className="text-white/30" aria-hidden>→</span>}
                <span className={`font-bold ${i === history.length - 1 ? `text-2xl ${scoreTone(s).text}` : 'text-white/50'}`}>{s}</span>
              </span>
            ))}
            {latest && (
              <span className={`ml-2 text-sm font-semibold ${latest.ats_score >= originalScore ? 'text-green-400' : 'text-red-400'}`}>
                {latest.ats_score >= originalScore ? '+' : ''}{latest.ats_score - originalScore} since your first version
              </span>
            )}
          </div>
          {latest && (
            <div className="space-y-4">
              <p className="text-white/70 text-sm leading-relaxed">{latest.summary}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {latest.score_breakdown.map((b) => (
                  <div key={b.label} className="bg-white/5 rounded-lg p-3">
                    <div className="text-white/50 text-xs">{b.label}</div>
                    <div className={`text-lg font-bold ${scoreTone(b.score).text}`}>{b.score}</div>
                  </div>
                ))}
              </div>
              {latest.missing_keywords.length > 0 && (
                <div>
                  <p className="text-white/50 text-xs mb-2">Still missing</p>
                  <div className="flex flex-wrap gap-2">
                    {latest.missing_keywords.map((k) => (
                      <span key={k} className="bg-red-500/10 border border-red-500/20 text-red-300 text-xs px-2.5 py-1 rounded-full">{k}</span>
                    ))}
                  </div>
                </div>
              )}
              {draft.trim() && (
                savedCvId ? (
                  <p className="text-green-300 text-sm">
                    Saved. <Link href={`/analysis?cv=${savedCvId}`} className="underline">Use it for another job →</Link>
                  </p>
                ) : (
                  <button onClick={saveAsCv} className="text-purple-300 hover:text-purple-200 text-sm underline">
                    Save this version as my CV
                  </button>
                )
              )}
            </div>
          )}
        </div>
      )}

      <div className="bg-black/20 border border-white/10 rounded-xl p-1 mb-3">
        <textarea
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          rows={8}
          placeholder="Paste your updated CV here…"
          className="w-full bg-transparent px-4 py-3 text-white placeholder-white/20 focus:outline-none resize-y text-sm leading-relaxed"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={rescore}
          disabled={loading || parsing || !draft.trim() || tooLong || remaining === 0}
          className="bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50"
        >
          {loading ? 'Scoring… (about 20 seconds)' : 'Re-score'}
        </button>
        <label className="bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 text-sm px-4 py-2.5 rounded-xl transition-colors cursor-pointer">
          {parsing ? 'Reading PDF…' : 'Upload PDF'}
          <input ref={fileRef} type="file" accept="application/pdf" onChange={onPdf} className="hidden" disabled={parsing} />
        </label>
        <span className={`text-xs ${tooLong ? 'text-red-400' : 'text-white/30'}`}>
          {tooLong ? `Too long (max ${MAX_CV_CHARS.toLocaleString()} characters)` : `${remaining} of ${limit} re-scores left for this job`}
        </span>
      </div>

      {error && (
        <p className="text-red-300 text-sm mt-3">
          {error} {limitReached && <Link href="/dashboard#upgrade" className="underline">Upgrade →</Link>}
        </p>
      )}
    </section>
  )
}
