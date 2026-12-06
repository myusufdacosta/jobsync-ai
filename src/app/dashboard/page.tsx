'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import AppShell from '@/components/AppShell'
import AnalysisHistory from '@/components/AnalysisHistory'
import { identifyUser, resetAnalytics, track } from '@/lib/analytics'
import { JOB_PASS, PRO_MONTHLY } from '@/lib/pricing'

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })

export default function DashboardPage() {
  const [email, setEmail] = useState('')
  const [userId, setUserId] = useState<string | null>(null)
  const [isPro, setIsPro] = useState(false)
  const [analysesUsed, setAnalysesUsed] = useState(0)
  const [upgrading, setUpgrading] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)
  const [subLoading, setSubLoading] = useState(true)
  const [freeLimit, setFreeLimit] = useState(3)
  const [subStatus, setSubStatus] = useState<string | null>(null)
  const [periodEnd, setPeriodEnd] = useState<string | null>(null)
  const [subscribed, setSubscribed] = useState(false)
  const [passUntil, setPassUntil] = useState<string | null>(null)
  // Back from Paystack checkout: the webhook may take a few seconds. Only read
  // in the browser; the banner renders after loading, so there's no hydration mismatch.
  const [justUpgraded] = useState(
    () => typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('upgrade') === 'success'
  )
  const router = useRouter()
  const [supabase] = useState(createClient)

  const loadSubscription = useCallback(async (userId: string) => {
    // Usage and Pro status come from the same database function the server
    // enforces, so the dashboard can't disagree with what /api/analyze allows.
    const [{ data: usage }, { data: subscription }] = await Promise.all([
      supabase.rpc('get_usage'),
      supabase
        .from('subscriptions')
        .select('status, current_period_end')
        .eq('user_id', userId)
        .maybeSingle(),
    ])

    setIsPro(Boolean(usage?.is_pro))
    setSubscribed(Boolean(usage?.subscribed))
    setPassUntil(usage?.pass_until ?? null)
    setAnalysesUsed(usage?.used ?? 0)
    if (usage?.limit) setFreeLimit(usage.limit)
    setSubStatus(subscription?.status ?? null)
    setPeriodEnd(subscription?.current_period_end ?? null)
    setSubLoading(false)
  }, [supabase])

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }
      setEmail(user.email || '')
      setUserId(user.id)
      identifyUser(user.id)
      await loadSubscription(user.id)
    }
    getUser()
  }, [supabase, router, loadSubscription])

  useEffect(() => {
    if (justUpgraded) track('checkout_returned', { product: new URLSearchParams(window.location.search).get('product') })
  }, [justUpgraded])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    resetAnalytics()
    router.push('/login')
  }

  const handleUpgrade = async (product: 'pro' | 'pass') => {
    setUpgrading(true)
    track('checkout_started', { product })
    try {
      const res = await fetch('/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product }),
      })
      const data = await res.json()

      if (!res.ok) {
        alert(data.error || 'Something went wrong starting checkout.')
        setUpgrading(false)
        return
      }

      window.location.href = data.authorization_url
    } catch {
      alert('Something went wrong starting checkout. Please try again.')
      setUpgrading(false)
    }
  }

  const handleCancel = async () => {
    setCancelling(true)
    try {
      const res = await fetch('/api/paystack/cancel', { method: 'POST' })
      const data = await res.json()

      if (!res.ok) {
        alert(data.error || 'Something went wrong cancelling your subscription. Please try again or contact support.')
        setCancelling(false)
        return
      }

      // Paystack's webhook updates the DB asynchronously, so the UI here
      // is optimistic — we tell the person it's cancelled now (which is
      // true: no future charges will happen), even though the badge may
      // take a few seconds to flip on refresh.
      setShowCancelConfirm(false)
      alert("Your subscription has been cancelled. You'll keep Pro access until the end of your current billing period.")
      const { data: { user } } = await supabase.auth.getUser()
      if (user) await loadSubscription(user.id)
    } catch {
      alert('Something went wrong. Please try again or contact support.')
    } finally {
      setCancelling(false)
    }
  }

  const FREE_LIMIT = freeLimit
  const isEnding = subStatus === 'non_renewing' || subStatus === 'cancelled'
  const periodEndLabel = periodEnd
    ? new Date(periodEnd).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })
    : null

  return (
    <AppShell
      right={
        <div className="flex items-center gap-4 min-w-0">
          {!subLoading && isPro && (
            <span className="text-xs font-semibold text-purple-300 bg-purple-500/20 px-3 py-1 rounded-full">PRO</span>
          )}
          <span className="text-white/50 text-sm truncate hidden sm:inline">{email}</span>
          <button onClick={handleLogout} className="text-white/50 hover:text-white text-sm transition-colors whitespace-nowrap">
            Sign out
          </button>
        </div>
      }
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-16">
        <div className="mb-12">
          <h1 className="text-4xl font-bold text-white mb-3">Welcome back 👋</h1>
          <p className="text-white/50 text-lg">Let&apos;s get you that job. Upload your CV and we&apos;ll do the rest.</p>
        </div>

        {justUpgraded && !subLoading && !isPro && (
          <div className="mb-6 bg-green-500/10 border border-green-500/20 rounded-2xl p-4 flex items-center justify-between gap-4">
            <p className="text-green-300 text-sm">Payment received — Pro usually activates within a few seconds.</p>
            <button onClick={() => window.location.reload()} className="text-green-300 hover:text-green-200 text-sm underline whitespace-nowrap">
              Refresh
            </button>
          </div>
        )}

        {/* Upgrade card — free-tier users only */}
        {!subLoading && !isPro && (
          <div id="upgrade" className="mb-6 bg-gradient-to-r from-purple-600/20 to-purple-500/10 border border-purple-500/30 rounded-2xl p-6 flex items-center justify-between flex-wrap gap-4 scroll-mt-8">
            <div>
              <h3 className="text-white font-semibold mb-1">
                {analysesUsed >= FREE_LIMIT
                  ? "You've used all your free analyses this month"
                  : `${FREE_LIMIT - analysesUsed} free ${FREE_LIMIT - analysesUsed === 1 ? 'analysis' : 'analyses'} left this month`}
              </h3>
              <p className="text-white/50 text-sm">
                Go Pro for unlimited analyses, a tailored CV for every job and interview prep — {PRO_MONTHLY.label}/month,
                or {JOB_PASS.label} once-off for {JOB_PASS.days} days.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleUpgrade('pro')}
                disabled={upgrading}
                className="bg-purple-500 hover:bg-purple-400 disabled:opacity-50 text-white font-semibold px-5 py-3 rounded-xl transition-colors whitespace-nowrap"
              >
                {upgrading ? 'Redirecting...' : `Pro — ${PRO_MONTHLY.label}/month`}
              </button>
              <button
                onClick={() => handleUpgrade('pass')}
                disabled={upgrading}
                className="bg-white/10 hover:bg-white/15 border border-white/10 disabled:opacity-50 text-white font-semibold px-5 py-3 rounded-xl transition-colors whitespace-nowrap"
              >
                {JOB_PASS.days}-day pass — {JOB_PASS.label}
              </button>
            </div>
          </div>
        )}

        {/* Job hunt pass card — pass holders without a subscription */}
        {!subLoading && isPro && !subscribed && passUntil && (
          <div id="upgrade" className="mb-6 bg-white/5 border border-white/10 rounded-2xl p-6 flex items-center justify-between flex-wrap gap-4 scroll-mt-8">
            <div>
              <h3 className="text-white font-semibold mb-1">Your job hunt pass is active</h3>
              <p className="text-white/50 text-sm">
                Everything in Pro until {formatDate(passUntil)}. It won&apos;t renew — add more days or switch to monthly any time.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleUpgrade('pass')}
                disabled={upgrading}
                className="bg-white/10 hover:bg-white/15 border border-white/10 disabled:opacity-50 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors whitespace-nowrap"
              >
                {upgrading ? 'Redirecting...' : `Add ${JOB_PASS.days} days — ${JOB_PASS.label}`}
              </button>
              <button
                onClick={() => handleUpgrade('pro')}
                disabled={upgrading}
                className="bg-purple-500 hover:bg-purple-400 disabled:opacity-50 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors whitespace-nowrap"
              >
                Switch to monthly — {PRO_MONTHLY.label}
              </button>
            </div>
          </div>
        )}

        {/* Manage subscription card — subscribers only */}
        {!subLoading && subscribed && (
          <div className="mb-6 bg-white/5 border border-white/10 rounded-2xl p-6 flex items-center justify-between flex-wrap gap-4">
            <div>
              <h3 className="text-white font-semibold mb-1">You&apos;re on JobSync AI Pro</h3>
              <p className="text-white/50 text-sm">
                {isEnding
                  ? `Cancelled — Pro stays active${periodEndLabel ? ` until ${periodEndLabel}` : ' until the end of your billing period'}. `
                  : `Unlimited analyses, ${PRO_MONTHLY.label}/month. `}
                <Link href="/refund-policy" className="text-purple-400 hover:text-purple-300 underline">
                  View refund &amp; cancellation policy
                </Link>
              </p>
            </div>
            {isEnding ? null : !showCancelConfirm ? (
              <button
                onClick={() => setShowCancelConfirm(true)}
                className="bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors whitespace-nowrap"
              >
                Cancel subscription
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-white/50 text-sm">Are you sure?</span>
                <button
                  onClick={handleCancel}
                  disabled={cancelling}
                  className="bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 disabled:opacity-50 text-red-300 text-sm font-medium px-4 py-2 rounded-xl transition-colors"
                >
                  {cancelling ? 'Cancelling...' : 'Yes, cancel'}
                </button>
                <button
                  onClick={() => setShowCancelConfirm(false)}
                  className="text-white/50 hover:text-white text-sm px-3 py-2 transition-colors"
                >
                  Never mind
                </button>
              </div>
            )}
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

        {userId && <AnalysisHistory userId={userId} />}

        <div className="mt-8 text-center">
          <Link href="/refund-policy" className="text-white/30 hover:text-white/60 text-xs transition-colors">
            Refund &amp; Cancellation Policy
          </Link>
        </div>
      </div>
    </AppShell>
  )
}
