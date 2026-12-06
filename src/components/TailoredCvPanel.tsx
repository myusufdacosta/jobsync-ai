'use client'

import { useState } from 'react'
import Link from 'next/link'
import CopyButton from '@/components/CopyButton'
import { tailoredCvToText, type TailoredCv } from '@/lib/analysis'
import { downloadCvDocx, printCv } from '@/lib/cv-export'
import { track } from '@/lib/analytics'

const smallButton =
  'bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white text-sm px-4 py-2 rounded-lg transition-colors disabled:opacity-50'

export default function TailoredCvPanel({
  analysisId,
  initial,
  isPro,
  fileName,
  onRescore,
}: {
  analysisId: string
  initial: TailoredCv | null
  isPro: boolean
  fileName: string
  onRescore: (cvText: string) => void
}) {
  const [cv, setCv] = useState<TailoredCv | null>(initial)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)

  const generate = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/tailored-cv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysisId }),
      })
      const data = await res.json()
      if (!res.ok) setError(data.error || 'Could not write your tailored CV.')
      else {
        setCv(data.tailoredCv)
        track('tailored_cv_generated')
      }
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const download = async () => {
    if (!cv) return
    setDownloading(true)
    try {
      await downloadCvDocx(cv, fileName)
      track('tailored_cv_downloaded', { format: 'docx' })
    } catch {
      setError('Could not create the Word file. Try "Save as PDF" instead.')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section className="bg-white/5 border border-white/10 rounded-2xl p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h2 className="text-white font-semibold">Your CV, tailored for this job</h2>
        {!isPro && <span className="text-xs font-semibold text-purple-300 bg-purple-500/20 px-2.5 py-0.5 rounded-full">PRO</span>}
      </div>
      <p className="text-white/40 text-sm mb-5">
        Every change above applied to your whole CV, ready to download. Only your real experience — nothing made up.
      </p>

      {cv ? (
        <>
          <div className="flex flex-wrap gap-2 mb-5">
            <button onClick={download} disabled={downloading} className="bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors disabled:opacity-50">
              {downloading ? 'Preparing…' : 'Download Word'}
            </button>
            <button
              onClick={() => {
                if (printCv(cv, fileName)) track('tailored_cv_downloaded', { format: 'pdf' })
                else setError('Allow pop-ups for this site to save as PDF.')
              }}
              className={smallButton}
            >
              Save as PDF
            </button>
            <CopyButton text={tailoredCvToText(cv)} label="Copy text" className={smallButton} />
            <button onClick={() => onRescore(tailoredCvToText(cv))} className={smallButton}>
              Re-score this version ↓
            </button>
          </div>

          {cv.changes.length > 0 && (
            <div className="bg-purple-500/10 border border-purple-500/20 rounded-xl p-4 mb-5">
              <p className="text-purple-200 text-sm font-medium mb-2">What changed — check each one before you send it</p>
              <ul className="space-y-1">
                {cv.changes.map((c, i) => (
                  <li key={i} className="text-white/70 text-sm flex gap-2"><span className="text-purple-400" aria-hidden>•</span>{c}</li>
                ))}
              </ul>
            </div>
          )}

          <article className="bg-white text-slate-900 rounded-xl p-6 sm:p-8 text-sm leading-relaxed max-h-[36rem] overflow-y-auto">
            <h3 className="text-center text-xl font-bold">{cv.name}</h3>
            {cv.contact_line && <p className="text-center text-slate-500 text-xs mt-1">{cv.contact_line}</p>}
            {cv.summary && <p className="mt-4">{cv.summary}</p>}
            {cv.sections.map((section, si) => (
              <div key={si} className="mt-5">
                <h4 className="text-xs font-bold uppercase tracking-wider border-b border-slate-300 pb-1 mb-2">{section.title}</h4>
                {section.entries.map((entry, ei) => (
                  <div key={ei} className="mb-3">
                    {entry.heading && <p className="font-semibold">{entry.heading}</p>}
                    {entry.subheading && <p className="text-slate-500 italic text-xs">{entry.subheading}</p>}
                    {entry.bullets.length > 0 && (
                      <ul className="list-disc pl-5 mt-1 space-y-0.5">
                        {entry.bullets.map((b, bi) => <li key={bi}>{b}</li>)}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </article>
        </>
      ) : isPro ? (
        <button
          onClick={generate}
          disabled={loading}
          className="bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50"
        >
          {loading ? 'Writing your tailored CV… (about a minute)' : 'Write my tailored CV'}
        </button>
      ) : (
        <div className="relative">
          <div className="bg-white/90 rounded-xl p-6 space-y-2 blur-sm select-none" aria-hidden>
            <div className="h-4 w-40 mx-auto rounded bg-slate-400" />
            <div className="h-3 w-64 mx-auto rounded bg-slate-300" />
            {[90, 75, 85, 60].map((w) => <div key={w} className="h-3 rounded bg-slate-300" style={{ width: `${w}%` }} />)}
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
