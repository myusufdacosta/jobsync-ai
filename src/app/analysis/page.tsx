'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export default function AnalysisPage() {
  const [jobDescription, setJobDescription] = useState('')
  const [cvId, setCvId] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const getLatestCV = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      const { data } = await supabase
        .from('cvs')
        .select('id')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

      if (data) setCvId(data.id)
    }
    getLatestCV()
  }, [])

  const handleAnalyze = async () => {
    if (!jobDescription || !cvId) return
    setLoading(true)
    setError('')

    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cvId, jobDescription }),
    })

    const data = await res.json()
    if (data.error) {
      setError(data.error)
      setLoading(false)
    } else {
      router.push(`/results?id=${data.analysisId}`)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <nav className="border-b border-white/10 px-8 py-4 flex justify-between items-center">
        <span className="text-white font-bold text-xl tracking-tight">JobSync <span className="text-purple-400">AI</span></span>
        <button onClick={() => router.push('/dashboard')} className="text-white/50 hover:text-white text-sm transition-colors">
          ← Back
        </button>
      </nav>

      <div className="max-w-2xl mx-auto px-8 py-16">
        <div className="mb-10">
          <div className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-3">Step 2 of 2</div>
          <h1 className="text-3xl font-bold text-white mb-2">Paste Job Description</h1>
          <p className="text-white/50">Copy the full job posting and paste it below — the more detail the better</p>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mb-6">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}

        {!cvId && (
          <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-4 mb-6">
            <p className="text-yellow-400 text-sm">No CV found. <span className="underline cursor-pointer" onClick={() => router.push('/upload')}>Upload one first →</span></p>
          </div>
        )}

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
          <span className="text-white/30 text-sm">{jobDescription.length} characters</span>
          {jobDescription.length > 0 && (
            <button onClick={() => setJobDescription('')} className="text-white/30 hover:text-white/60 text-sm transition-colors">
              Clear
            </button>
          )}
        </div>

        <button
          onClick={handleAnalyze}
          disabled={!jobDescription || !cvId || loading}
          className="w-full bg-purple-600 hover:bg-purple-500 text-white font-semibold py-4 rounded-xl transition-colors disabled:opacity-50"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
              </svg>
              Analyzing... this may take 30 seconds
            </span>
          ) : 'Analyze My CV →'}
        </button>
      </div>
    </div>
  )
}