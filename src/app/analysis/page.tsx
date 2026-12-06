'use client'

import { useState, useEffect, Suspense } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import AppShell, { BackLink, CenteredMessage } from '@/components/AppShell'
import { MAX_JOB_CHARS } from '@/lib/limits'
import AnalysisReport from '@/components/AnalysisReport'
import { readNdjson } from '@/lib/ndjson'
import type { PartialAnalysis } from '@/lib/analysis'
import { clearPendingPart, usePendingPreview } from '@/lib/pending-preview'
import { track } from '@/lib/analytics'

// Only the site name goes to analytics, never the full link.
function safeHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return 'invalid'
  }
}

type CvOption ={ id: string; file_url: string | null; created_at: string }

function cvLabel(cv: CvOption) {
  const name = cv.file_url && cv.file_url !== 'text-only' ? cv.file_url : 'Pasted text'
  const date = new Date(cv.created_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })
  return `${name} — ${date}`
}

function AnalysisContent() {
  const [jobDescription, setJobDescription] = useState('')
  const [cvs, setCvs] = useState<CvOption[]>([])
  const [cvId, setCvId] = useState('')
  const [cvsLoaded, setCvsLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [limitReached, setLimitReached] = useState(false)
  const [partial, setPartial] = useState<PartialAnalysis | null>(null)
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestedCv = searchParams.get('cv')
  const [supabase] = useState(createClient)
  const pending = usePendingPreview()
  const [jobUrl, setJobUrl] = useState('')
  const [importing, setImporting] = useState(false)
  const [importMessage, setImportMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const handleImport = async () => {
    if (!jobUrl.trim()) return
    setImporting(true)
    setImportMessage(null)
    try {
      const res = await fetch('/api/import-job', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: jobUrl }),
      })
      const data = await res.json()
      if (!res.ok) {
        setImportMessage({ ok: false, text: data.error || 'Could not import that link. Paste the advert instead.' })
        track('job_import_failed', { host: safeHost(jobUrl) })
        return
      }
      setJobDescription(data.jobDescription)
      setImportMessage({ ok: true, text: `Imported${data.jobTitle ? `: ${data.jobTitle}` : ''}. Check it below before you analyse.` })
      track('job_imported', { host: safeHost(jobUrl) })
    } catch {
      setImportMessage({ ok: false, text: 'Could not reach the server. Paste the advert instead.' })
    } finally {
      setImporting(false)
    }
  }

  useEffect(() => {
    const loadCvs = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      const { data } = await supabase
        .from('cvs')
        .select('id, file_url, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20)

      const list = data ?? []
      setCvs(list)
      // Use the CV from the URL if it's one of the user's, otherwise the latest.
      setCvId(list.find((cv) => cv.id === requestedCv)?.id ?? list[0]?.id ?? '')
      setCvsLoaded(true)
    }
    loadCvs()
  }, [supabase, router, requestedCv])

  const tooLong = jobDescription.length > MAX_JOB_CHARS

  const handleAnalyze = async () => {
    if (!jobDescription.trim() || !cvId || tooLong) return
    setLoading(true)
    setError('')
    setLimitReached(false)
    setPartial(null)

    const stop = (message: string) => {
      setError(message)
      setPartial(null)
      setLoading(false)
    }

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cvId, jobDescription }),
      })

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}))
        setLimitReached(Boolean(data.limitReached))
        return stop(data.error || 'Something went wrong. Please try again.')
      }

      track('analysis_started')
      let finished = false
      await readNdjson(res.body, (raw) => {
        const event = raw as { type: string; data?: PartialAnalysis; analysisId?: string; error?: string }
        if (event.type === 'partial' && event.data) setPartial(event.data)
        if (event.type === 'error') { finished = true; track('analysis_failed'); stop(event.error || 'Something went wrong. Please try again.') }
        if (event.type === 'done' && event.analysisId) { finished = true; track('analysis_completed'); router.replace(`/results?id=${event.analysisId}`) }
      })
      if (!finished) stop('The connection dropped before the analysis finished. Check your dashboard — it may still have been saved.')
    } catch {
      stop('Could not reach the server. Please check your connection and try again.')
    }
  }

  if (partial) {
    return (
      <AppShell right={<span className="text-white/50 text-sm animate-pulse">Analysing…</span>}>
        <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12">
          <h1 className="text-3xl font-bold text-white mb-2">Analysing your CV</h1>
          <p className="text-white/50 mb-8">Your results appear as they&apos;re written — this takes about a minute.</p>
          <AnalysisReport analysis={partial} streaming />
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell right={<BackLink />}>
      <div className="max-w-2xl mx-auto px-4 sm:px-8 py-16">
        <div className="mb-10">
          <div className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-3">Step 2 of 2</div>
          <h1 className="text-3xl font-bold text-white mb-2">Paste Job Description</h1>
          <p className="text-white/50">Copy the full job posting and paste it below — the more detail the better</p>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mb-6">
            <p className="text-red-400 text-sm">
              {error}{' '}
              {limitReached && (
                <Link href="/dashboard" className="underline">Upgrade on your dashboard →</Link>
              )}
            </p>
          </div>
        )}

        {cvsLoaded && cvs.length === 0 && (
          <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-4 mb-6">
            <p className="text-yellow-400 text-sm">
              No CV found. <Link href="/upload" className="underline">Upload one first →</Link>
            </p>
          </div>
        )}

        {cvs.length > 0 && (
          <div className="mb-6">
            <label htmlFor="cv-select" className="block text-white/70 text-sm font-medium mb-2">CV to analyse</label>
            <div className="flex gap-3">
              <select
                id="cv-select"
                value={cvId}
                onChange={(e) => setCvId(e.target.value)}
                className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-purple-500"
              >
                {cvs.map((cv) => (
                  <option key={cv.id} value={cv.id} className="bg-slate-900">{cvLabel(cv)}</option>
                ))}
              </select>
              <Link href="/upload" className="shrink-0 bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-sm px-4 py-3 rounded-xl transition-colors">
                New CV
              </Link>
            </div>
          </div>
        )}

        {pending?.jobDescription && !jobDescription && (
          <div className="bg-purple-500/10 border border-purple-500/20 rounded-xl p-4 mb-6 flex items-center justify-between gap-4">
            <p className="text-purple-200 text-sm">You pasted a job on the home page.</p>
            <button
              onClick={() => { setJobDescription(pending.jobDescription); clearPendingPart('jobDescription') }}
              className="text-purple-200 hover:text-white text-sm font-medium underline whitespace-nowrap"
            >
              Use that job
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => { e.preventDefault(); handleImport() }}
          className="flex flex-col sm:flex-row gap-3 mb-2"
        >
          <label htmlFor="job-url" className="sr-only">Link to the job advert</label>
          <input
            id="job-url"
            type="url"
            inputMode="url"
            value={jobUrl}
            onChange={(e) => setJobUrl(e.target.value)}
            placeholder="Paste a link to the advert (PNet, Careers24, LinkedIn…)"
            className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/25 text-sm focus:outline-none focus:border-purple-500"
          />
          <button
            type="submit"
            disabled={!jobUrl.trim() || importing}
            className="shrink-0 bg-white/10 hover:bg-white/15 border border-white/10 text-white text-sm font-medium px-5 py-3 rounded-xl transition-colors disabled:opacity-50"
          >
            {importing ? 'Importing…' : 'Import job'}
          </button>
        </form>
        {importMessage && (
          <p className={`text-sm mb-2 ${importMessage.ok ? 'text-green-300' : 'text-yellow-300'}`}>{importMessage.text}</p>
        )}
        <p className="text-white/30 text-xs mb-4">…or paste the job description below.</p>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-1">
          <textarea
            value={jobDescription}
            onChange={e => setJobDescription(e.target.value)}
            rows={14}
            placeholder="Paste the full job description here...

Example:
We are looking for a Senior Software Engineer with 5+ years experience in React and Node.js..."
            className="w-full bg-transparent px-6 py-5 text-white placeholder-white/20 focus:outline-none resize-none text-sm leading-relaxed"
          />
        </div>

        <div className="flex items-center justify-between mt-4 mb-6">
          <span className={`text-sm ${tooLong ? 'text-red-400' : 'text-white/30'}`}>
            {jobDescription.length.toLocaleString()} / {MAX_JOB_CHARS.toLocaleString()} characters
          </span>
          {jobDescription.length > 0 && (
            <button onClick={() => setJobDescription('')} className="text-white/30 hover:text-white/60 text-sm transition-colors">
              Clear
            </button>
          )}
        </div>

        <button
          onClick={handleAnalyze}
          disabled={!jobDescription.trim() || !cvId || tooLong || loading}
          className="w-full bg-purple-600 hover:bg-purple-500 text-white font-semibold py-4 rounded-xl transition-colors disabled:opacity-50"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
              </svg>
              Starting your analysis…
            </span>
          ) : 'Analyze My CV →'}
        </button>
      </div>
    </AppShell>
  )
}

export default function AnalysisPage() {
  return (
    <Suspense fallback={<CenteredMessage>Loading...</CenteredMessage>}>
      <AnalysisContent />
    </Suspense>
  )
}
