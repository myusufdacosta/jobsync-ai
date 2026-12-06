'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { InterviewPrep } from '@/lib/analysis'

export default function InterviewPrepPanel({
  analysisId,
  initial,
  isPro,
}: {
  analysisId: string
  initial: InterviewPrep | null
  isPro: boolean
}) {
  const [prep, setPrep] = useState<InterviewPrep | null>(initial)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<number | null>(0)

  const generate = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/interview-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysisId }),
      })
      const data = await res.json()
      if (!res.ok) setError(data.error || 'Could not prepare questions.')
      else setPrep(data.interviewPrep)
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="bg-white/5 border border-white/10 rounded-2xl p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h2 className="text-white font-semibold">Interview prep</h2>
        {!isPro && <span className="text-xs font-semibold text-purple-300 bg-purple-500/20 px-2.5 py-0.5 rounded-full">PRO</span>}
      </div>
      <p className="text-white/40 text-sm mb-5">
        The questions you&apos;re most likely to be asked for this job, with answers built from your own experience.
      </p>

      {prep ? (
        <ol className="divide-y divide-white/10 border-y border-white/10">
          {prep.questions.map((q, i) => (
            <li key={i}>
              <button
                onClick={() => setOpen(open === i ? null : i)}
                aria-expanded={open === i}
                className="w-full text-left py-4 flex gap-3 items-start text-white hover:text-purple-200 transition-colors"
              >
                <span className="text-purple-400 text-sm font-semibold w-6 shrink-0">{i + 1}.</span>
                <span className="flex-1 text-sm font-medium leading-relaxed">{q.question}</span>
                <span className="text-white/40 text-sm">{open === i ? '−' : '+'}</span>
              </button>
              {open === i && (
                <div className="pl-9 pb-5 space-y-3">
                  <p className="text-white/40 text-xs"><span className="text-white/60">Why they ask:</span> {q.why_they_ask}</p>
                  <p className="text-white/75 text-sm leading-relaxed whitespace-pre-wrap">{q.suggested_answer}</p>
                </div>
              )}
            </li>
          ))}
        </ol>
      ) : isPro ? (
        <button
          onClick={generate}
          disabled={loading}
          className="bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50"
        >
          {loading ? 'Preparing your questions… (about 30 seconds)' : 'Prepare me for this interview'}
        </button>
      ) : (
        <div className="relative">
          <div className="space-y-3 blur-sm select-none" aria-hidden>
            {['Tell us about a time you…', 'How would you handle…', 'Why do you want to join…'].map((q) => (
              <div key={q} className="bg-white/5 rounded-lg p-3 text-white/60 text-sm">{q}</div>
            ))}
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <Link href="/dashboard#upgrade" className="bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors">
              Unlock with Pro or a 30-day pass
            </Link>
          </div>
        </div>
      )}
      {error && <p className="text-red-300 text-sm mt-3">{error}</p>}
    </section>
  )
}
