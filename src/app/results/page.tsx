'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

function ResultsContent() {
  const [analysis, setAnalysis] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const searchParams = useSearchParams()
  const router = useRouter()
  const supabase = createClient()
  const id = searchParams.get('id')

  useEffect(() => {
    const getAnalysis = async () => {
      if (!id) { setLoading(false); return }

      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      // Was previously fetching by id alone, so anyone with the URL could
      // view any user's analysis. Now scoped to the logged-in user.
      const { data } = await supabase
        .from('analyses')
        .select('*')
        .eq('id', id)
        .eq('user_id', user.id)
        .single()
      if (data) setAnalysis(data)
      setLoading(false)
    }
    getAnalysis()
  }, [id])

  if (loading) return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
      <div className="text-white/50 text-lg animate-pulse">Loading your results...</div>
    </div>
  )

  if (!analysis) return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
      <div className="text-white/50">No results found.</div>
    </div>
  )

  const score = analysis.ats_score
  const scoreColor = score >= 70 ? 'text-green-400' : score >= 40 ? 'text-yellow-400' : 'text-red-400'
  const scoreBg = score >= 70 ? 'bg-green-400/10 border-green-400/20' : score >= 40 ? 'bg-yellow-400/10 border-yellow-400/20' : 'bg-red-400/10 border-red-400/20'

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <nav className="border-b border-white/10 px-8 py-4 flex justify-between items-center">
        <span className="text-white font-bold text-xl tracking-tight">JobSync <span className="text-purple-400">AI</span></span>
        <button onClick={() => router.push('/dashboard')} className="text-white/50 hover:text-white text-sm transition-colors">
          ← Back to Dashboard
        </button>
      </nav>

      <div className="max-w-3xl mx-auto px-8 py-12 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Your CV Analysis</h1>
          <p className="text-white/50">Here's how your CV stacks up against the job description</p>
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

        <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
          <h2 className="text-white font-semibold mb-4">Missing Keywords</h2>
          <div className="flex flex-wrap gap-2">
            {analysis.missing_keywords?.map((kw: string, i: number) => (
              <span key={i} className="bg-red-500/10 border border-red-500/20 text-red-400 px-3 py-1.5 rounded-lg text-sm font-medium">
                {kw}
              </span>
            ))}
          </div>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
          <h2 className="text-white font-semibold mb-4">CV Improvements</h2>
          <p className="text-white/70 leading-relaxed whitespace-pre-wrap">{analysis.optimized_cv}</p>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-8">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-white font-semibold">Cover Letter</h2>
            <button
              onClick={() => navigator.clipboard.writeText(analysis.cover_letter)}
              className="text-purple-400 hover:text-purple-300 text-sm font-medium transition-colors"
            >
              Copy →
            </button>
          </div>
          <p className="text-white/70 leading-relaxed whitespace-pre-wrap">{analysis.cover_letter}</p>
        </div>

        <button
          onClick={() => router.push('/upload')}
          className="w-full bg-purple-600 hover:bg-purple-500 text-white font-semibold py-4 rounded-xl transition-colors"
        >
          Analyze Another CV
        </button>
      </div>
    </div>
  )
}

export default function ResultsPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
        <div className="text-white/50 text-lg animate-pulse">Loading...</div>
      </div>
    }>
      <ResultsContent />
    </Suspense>
  )
}