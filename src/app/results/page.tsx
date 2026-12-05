'use client'

import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import AppShell, { BackLink, CenteredMessage } from '@/components/AppShell'

type Analysis = {
  id: string
  cv_id: string
  ats_score: number
  missing_keywords: string[] | null
  optimized_cv: string | null
  cover_letter: string | null
}

function ResultsContent() {
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const searchParams = useSearchParams()
  const router = useRouter()
  const [supabase] = useState(createClient)
  const id = searchParams.get('id')

  useEffect(() => {
    const getAnalysis = async () => {
      if (!id) { setLoading(false); return }

      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      const { data } = await supabase
        .from('analyses')
        .select('id, cv_id, ats_score, missing_keywords, optimized_cv, cover_letter')
        .eq('id', id)
        .eq('user_id', user.id)
        .maybeSingle()
      setAnalysis(data)
      setLoading(false)
    }
    getAnalysis()
  }, [id, supabase, router])

  if (loading) return <CenteredMessage><span className="animate-pulse">Loading your results...</span></CenteredMessage>
  if (!analysis) return <CenteredMessage>No results found.</CenteredMessage>

  const score = analysis.ats_score
  const scoreColor = score >= 70 ? 'text-green-400' : score >= 40 ? 'text-yellow-400' : 'text-red-400'
  const scoreBg = score >= 70 ? 'bg-green-400/10 border-green-400/20' : score >= 40 ? 'bg-yellow-400/10 border-yellow-400/20' : 'bg-red-400/10 border-red-400/20'

  const copyCoverLetter = async () => {
    if (!analysis.cover_letter) return
    try {
      await navigator.clipboard.writeText(analysis.cover_letter)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard can be blocked by the browser; the text is still selectable.
    }
  }

  return (
    <AppShell right={<BackLink label="← Back to Dashboard" />}>
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Your CV Analysis</h1>
          <p className="text-white/50">Here&apos;s how your CV stacks up against the job description</p>
        </div>

        <div className={`border rounded-2xl p-8 ${scoreBg}`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-white/50 text-sm font-medium uppercase tracking-wider mb-1">ATS Score</p>
              <div className={`text-6xl font-bold ${scoreColor}`}>
                {score}<span className="text-2xl text-white/30">/100</span>
              </div>
              <p className="text-white/50 text-sm mt-2">
                {score >= 70 ? 'Great match! Your CV is well optimized.' : score >= 40 ? 'Room for improvement — add the missing keywords.' : 'Needs work — your CV needs significant updates for this role.'}
              </p>
            </div>
            <div className={`text-6xl ${scoreColor} opacity-20 font-black`}>
              {score >= 70 ? '✓' : score >= 40 ? '~' : '✗'}
            </div>
          </div>
        </div>

        {analysis.missing_keywords && analysis.missing_keywords.length > 0 && (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
            <h2 className="text-white font-semibold mb-4">Missing Keywords</h2>
            <div className="flex flex-wrap gap-2">
              {analysis.missing_keywords.map((kw, i) => (
                <span key={i} className="bg-red-500/10 border border-red-500/20 text-red-400 px-3 py-1.5 rounded-lg text-sm font-medium">
                  {kw}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
          <h2 className="text-white font-semibold mb-4">CV Improvements</h2>
          <p className="text-white/70 leading-relaxed whitespace-pre-wrap">{analysis.optimized_cv}</p>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-white font-semibold">Cover Letter</h2>
            <button
              onClick={copyCoverLetter}
              className="text-purple-400 hover:text-purple-300 text-sm font-medium transition-colors"
            >
              {copied ? 'Copied ✓' : 'Copy →'}
            </button>
          </div>
          <p className="text-white/70 leading-relaxed whitespace-pre-wrap">{analysis.cover_letter}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link
            href={`/analysis?cv=${analysis.cv_id}`}
            className="text-center bg-purple-600 hover:bg-purple-500 text-white font-semibold py-4 rounded-xl transition-colors"
          >
            Try Another Job
          </Link>
          <Link
            href="/upload"
            className="text-center bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold py-4 rounded-xl transition-colors"
          >
            Use a Different CV
          </Link>
        </div>
      </div>
    </AppShell>
  )
}

export default function ResultsPage() {
  return (
    <Suspense fallback={<CenteredMessage><span className="animate-pulse">Loading...</span></CenteredMessage>}>
      <ResultsContent />
    </Suspense>
  )
}
