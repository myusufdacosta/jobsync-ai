'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { scoreTone } from '@/lib/analysis'
import { MAX_CV_CHARS, MAX_JOB_CHARS } from '@/lib/limits'
import { savePendingPreview } from '@/lib/pending-preview'
import { track } from '@/lib/analytics'

type Preview = { job_title: string; ats_score: number; verdict: string; top_missing_keywords: string[] }

const field = 'w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/25 focus:outline-none focus:border-purple-500 resize-none text-sm leading-relaxed'

// Landing page "try it now": a quick score without an account.
export default function PreviewBox() {
  const [cvText, setCvText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [job, setJob] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const hasCv = Boolean(cvText.trim() || file)
  const tooLong = cvText.length > MAX_CV_CHARS || job.length > MAX_JOB_CHARS

  const run = async () => {
    if (!hasCv || !job.trim() || tooLong) return
    setLoading(true)
    setError('')
    setPreview(null)
    try {
      const form = new FormData()
      form.append('jobDescription', job)
      if (cvText.trim()) form.append('cvText', cvText)
      else if (file) form.append('file', file)
      const res = await fetch('/api/preview', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Something went wrong. Please try again.')
        return
      }
      setPreview(data.preview)
      // Keep what they pasted so the full analysis after sign-up is one click.
      savePendingPreview({ cvText: cvText.trim(), jobDescription: job.trim() })
      track('preview_completed', { score: data.preview.ats_score, source: cvText.trim() ? 'text' : 'pdf' })
    } catch {
      setError('Could not reach the server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (preview) {
    const tone = scoreTone(preview.ats_score)
    return (
      <div className="bg-white/5 border border-white/10 rounded-3xl p-6 sm:p-8 text-left">
        <p className="text-white/40 text-xs uppercase tracking-wider mb-2">{preview.job_title || 'Your match'}</p>
        <div className="flex items-baseline gap-1 mb-3">
          <span className={`text-6xl font-black ${tone.text}`}>{preview.ats_score}</span>
          <span className="text-white/30 text-xl">/100</span>
        </div>
        <p className="text-white/80 leading-relaxed mb-5">{preview.verdict}</p>
        {preview.top_missing_keywords.length > 0 && (
          <div className="mb-6">
            <p className="text-white/50 text-sm mb-2">Top things your CV is missing</p>
            <div className="flex flex-wrap gap-2">
              {preview.top_missing_keywords.map((k) => (
                <span key={k} className="bg-red-500/10 border border-red-500/20 text-red-300 text-sm px-3 py-1 rounded-full">{k}</span>
              ))}
            </div>
          </div>
        )}
        <div className="bg-purple-600/20 border border-purple-500/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-white/80 text-sm">
            The full report shows every missing keyword and where it goes, rewrites your CV lines and writes your cover letter.
          </p>
          <Link
            href="/signup"
            onClick={() => track('preview_signup_clicked')}
            className="shrink-0 text-center bg-purple-600 hover:bg-purple-500 text-white font-semibold px-6 py-3 rounded-xl transition-colors"
          >
            See the full report free →
          </Link>
        </div>
        <button onClick={() => setPreview(null)} className="text-white/40 hover:text-white/70 text-sm mt-4">
          Try a different job
        </button>
      </div>
    )
  }

  return (
    <div className="bg-white/5 border border-white/10 rounded-3xl p-5 sm:p-6 text-left">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="preview-cv" className="text-white/70 text-sm font-medium">Your CV</label>
            <label className="text-purple-300 hover:text-purple-200 text-xs cursor-pointer">
              {file ? `📄 ${file.name}` : 'or upload a PDF'}
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); setCvText('') }}
              />
            </label>
          </div>
          <textarea
            id="preview-cv"
            value={cvText}
            onChange={(e) => { setCvText(e.target.value); if (file) { setFile(null); if (fileRef.current) fileRef.current.value = '' } }}
            rows={7}
            placeholder={file ? 'Using your PDF — or paste text here instead' : 'Paste your CV text…'}
            className={field}
          />
        </div>
        <div>
          <label htmlFor="preview-job" className="block text-white/70 text-sm font-medium mb-2">The job</label>
          <textarea
            id="preview-job"
            value={job}
            onChange={(e) => setJob(e.target.value)}
            rows={7}
            placeholder="Paste the job description…"
            className={field}
          />
        </div>
      </div>
      <button
        onClick={run}
        disabled={loading || !hasCv || !job.trim() || tooLong}
        className="w-full bg-purple-600 hover:bg-purple-500 text-white font-semibold py-4 rounded-xl transition-colors disabled:opacity-50"
      >
        {loading ? 'Scoring your CV… (about 15 seconds)' : 'Get my free score — no sign-up'}
      </button>
      <p className="text-white/30 text-xs mt-3 text-center">
        {tooLong ? 'That text is too long.' : 'Your CV isn’t saved unless you create an account.'}
      </p>
      {error && <p className="text-red-300 text-sm mt-3 text-center">{error}</p>}
    </div>
  )
}
