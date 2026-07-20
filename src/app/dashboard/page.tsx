'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export default function DashboardPage() {
  const [email, setEmail] = useState('')
  const [isPro, setIsPro] = useState(false)
  const [analysesUsed, setAnalysesUsed] = useState(0)
  const [upgrading, setUpgrading] = useState(false)
  const [subLoading, setSubLoading] = useState(true)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }
      setEmail(user.email || '')

      // Pull subscription status directly (RLS lets a user read only their own row)
      const { data: subscription } = await supabase
        .from('subscriptions')
        .select('status, plan')
        .eq('user_id', user.id)
        .single()

      setIsPro(subscription?.plan === 'pro' && subscription?.status === 'active')

      // Count this month's analyses so free users can see how close they are to the limit
      const startOfMonth = new Date()
      startOfMonth.setDate(1)
      startOfMonth.setHours(0, 0, 0, 0)

      const { count } = await supabase
        .from('analyses')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('created_at', startOfMonth.toISOString())

      setAnalysesUsed(count ?? 0)
      setSubLoading(false)
    }
    getUser()
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const handleUpgrade = async () => {
    setUpgrading(true)
    try {
      const res = await fetch('/api/paystack/initialize', { method: 'POST' })
      const data = await res.json()

      if (!res.ok) {
        alert(data.error || 'Something went wrong starting checkout.')
        setUpgrading(false)
        return
      }

      // Send the user to Paystack's hosted checkout page
      window.location.href = data.authorization_url
    } catch {
      alert('Something went wrong starting checkout. Please try again.')
      setUpgrading(false)
    }
  }

  const FREE_LIMIT = 3

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <nav className="border-b border-white/10 px-8 py-4 flex justify-between items-center">
        <span className="text-white font-bold text-xl tracking-tight">JobSync <span className="text-purple-400">AI</span></span>
        <div className="flex items-center gap-4">
          {!subLoading && isPro && (
            <span className="text-xs font-semibold text-purple-300 bg-purple-500/20 px-3 py-1 rounded-full">PRO</span>
          )}
          <span className="text-white/50 text-sm">{email}</span>
          <button onClick={handleLogout} className="text-white/50 hover:text-white text-sm transition-colors">
            Sign out
          </button>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto px-8 py-16">
        <div className="mb-12">
          <h1 className="text-4xl font-bold text-white mb-3">Welcome back 👋</h1>
          <p className="text-white/50 text-lg">Let's get you that job. Upload your CV and we'll do the rest.</p>
        </div>

        {/* Upgrade card — only shown to free-tier users */}
        {!subLoading && !isPro && (
          <div className="mb-6 bg-gradient-to-r from-purple-600/20 to-purple-500/10 border border-purple-500/30 rounded-2xl p-6 flex items-center justify-between flex-wrap gap-4">
            <div>
              <h3 className="text-white font-semibold mb-1">
                {analysesUsed >= FREE_LIMIT
                  ? "You've used all your free analyses this month"
                  : `${FREE_LIMIT - analysesUsed} free ${FREE_LIMIT - analysesUsed === 1 ? 'analysis' : 'analyses'} left this month`}
              </h3>
              <p className="text-white/50 text-sm">Upgrade to Pro for unlimited analyses — R99/month, cancel anytime.</p>
            </div>
            <button
              onClick={handleUpgrade}
              disabled={upgrading}
              className="bg-purple-500 hover:bg-purple-400 disabled:opacity-50 text-white font-semibold px-6 py-3 rounded-xl transition-colors whitespace-nowrap"
            >
              {upgrading ? 'Redirecting...' : 'Upgrade to Pro'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="group relative bg-white/5 border border-white/10 rounded-2xl p-8 hover:bg-white/10 hover:border-purple-500/50 transition-all cursor-pointer"
            onClick={() => router.push('/upload')}>
            <div className="w-12 h-12 bg-purple-500/20 rounded-xl flex items-center justify-center mb-6">
              <svg className="w-6 h-6 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
            </div>
            <div className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-2">Step 1</div>
            <h2 className="text-xl font-bold text-white mb-2">Add Your CV</h2>
            <p className="text-white/50 text-sm leading-relaxed">Paste your CV text or upload a PDF — our AI will read and analyze every word.</p>
            <div className="mt-6 flex items-center text-purple-400 text-sm font-medium group-hover:gap-2 transition-all">
              Upload now <span className="ml-1">→</span>
            </div>
          </div>

          <div className="group relative bg-white/5 border border-white/10 rounded-2xl p-8 hover:bg-white/10 hover:border-purple-500/50 transition-all cursor-pointer"
            onClick={() => router.push('/analysis')}>
            <div className="w-12 h-12 bg-purple-500/20 rounded-xl flex items-center justify-center mb-6">
              <svg className="w-6 h-6 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
            </div>
            <div className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-2">Step 2</div>
            <h2 className="text-xl font-bold text-white mb-2">Analyze Against Job</h2>
            <p className="text-white/50 text-sm leading-relaxed">Paste any job description and get your ATS score, missing keywords, and a tailored cover letter.</p>
            <div className="mt-6 flex items-center text-purple-400 text-sm font-medium">
              Analyze now <span className="ml-1">→</span>
            </div>
          </div>
        </div>

        <div className="mt-6 bg-white/5 border border-white/10 rounded-2xl p-8">
          <h3 className="text-white font-semibold mb-4">What you get with every analysis</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {['ATS Score', 'Missing Keywords', 'CV Improvements', 'Cover Letter'].map((item) => (
              <div key={item} className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-purple-400"></div>
                <span className="text-white/60 text-sm">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
