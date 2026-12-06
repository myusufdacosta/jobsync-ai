import Link from 'next/link'

export default function RefundPolicyPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <nav className="border-b border-white/10 px-8 py-4 flex justify-between items-center max-w-6xl mx-auto">
        <Link href="/" className="text-white font-bold text-xl tracking-tight">
          JobSync <span className="text-purple-400">AI</span>
        </Link>
        <Link href="/dashboard" className="text-white/60 hover:text-white text-sm transition-colors">
          Back to dashboard
        </Link>
      </nav>

      <div className="max-w-3xl mx-auto px-8 py-16">
        <h1 className="text-4xl font-bold text-white mb-3">Refund &amp; Cancellation Policy</h1>
        <p className="text-white/40 text-sm mb-12">Last updated: December 2026</p>

        <div className="space-y-8 text-white/70 leading-relaxed">
          <section>
            <h2 className="text-white font-semibold text-lg mb-3">Cancelling your subscription</h2>
            <p>
              You can cancel your JobSync AI Pro subscription at any time from your{' '}
              <Link href="/dashboard" className="text-purple-400 hover:text-purple-300 underline">
                dashboard
              </Link>. Cancellation takes effect at the end of your current billing period —
              you&apos;ll keep full Pro access until then, and you won&apos;t be charged again after that.
            </p>
          </section>

          <section>
            <h2 className="text-white font-semibold text-lg mb-3">Job hunt pass</h2>
            <p>
              The job hunt pass is a single payment for 30 days of Pro access. It doesn&apos;t renew,
              so there&apos;s nothing to cancel — it simply ends after 30 days. Buying another pass
              adds 30 days after your current one ends. Unused days aren&apos;t refunded.
            </p>
          </section>

          <section>
            <h2 className="text-white font-semibold text-lg mb-3">Refunds</h2>
            <p>
              We don&apos;t offer refunds for partial months already paid for. Since JobSync AI Pro
              is billed monthly with no long-term commitment, you&apos;re only ever charged for
              the period you actually have access to.
            </p>
            <p className="mt-3">
              If you believe you were charged in error — for example, a duplicate charge or a
              charge after you cancelled — contact us within 7 days of the charge and we&apos;ll review it.
            </p>
          </section>

          <section>
            <h2 className="text-white font-semibold text-lg mb-3">Free tier</h2>
            <p>
              JobSync AI offers a free tier with a limited number of analyses per month at no
              cost — no payment information is required to use it, and there&apos;s nothing to
              cancel or refund on the free plan.
            </p>
          </section>

          <section>
            <h2 className="text-white font-semibold text-lg mb-3">Contact us</h2>
            <p>
              For any billing questions, cancellations, or refund requests, reach out to{' '}
              <a href="mailto:myusuf.dacosta@gmail.com" className="text-purple-400 hover:text-purple-300 underline">
                myusuf.dacosta@gmail.com
              </a>.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
