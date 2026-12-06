import Link from 'next/link'
import AnalysisReport from '@/components/AnalysisReport'
import { SAMPLE_ANALYSIS } from '@/lib/sample-analysis'
import PreviewBox from '@/components/PreviewBox'
import { JOB_PASS, PRO_MONTHLY } from '@/lib/pricing'

const FEATURES = [
  { icon: '🎯', title: 'ATS score + breakdown', desc: 'See exactly why you scored what you did' },
  { icon: '✍️', title: 'Line-by-line rewrites', desc: 'Your own CV lines, rewritten for the job' },
  { icon: '📄', title: 'Tailored CV download', desc: 'Your whole CV rewritten for the job, as a Word file' },
  { icon: '📝', title: 'Tailored cover letter', desc: 'Edit it, change the tone, download as Word or PDF' },
  { icon: '📈', title: 'Re-score after edits', desc: 'Watch your score climb as you fix your CV' },
  { icon: '🔗', title: 'Paste a job link', desc: 'Import adverts from job sites in one click' },
  { icon: '🎤', title: 'Interview prep', desc: 'Likely questions, with answers from your CV' },
  { icon: '📋', title: 'Application tracker', desc: 'Every job you analyse, from applied to offer' },
]

const PLANS = [
  {
    name: 'Free',
    price: 'R0',
    period: 'forever',
    badge: null,
    highlight: false,
    items: [
      '3 analyses a month',
      'ATS score, breakdown and missing keywords',
      'Line-by-line CV rewrites',
      'Cover letter with 2 rewrites per job',
      '3 re-scores per job',
      'Application tracker',
    ],
  },
  {
    name: 'Job hunt pass',
    price: JOB_PASS.label,
    period: `once-off, ${JOB_PASS.days} days`,
    badge: 'No subscription',
    highlight: false,
    items: [
      `Everything in Pro for ${JOB_PASS.days} days`,
      'Pay once — nothing renews',
      `Buy again any time to add another ${JOB_PASS.days} days`,
    ],
  },
  {
    name: 'Pro',
    price: PRO_MONTHLY.label,
    period: 'per month',
    badge: 'For active job hunters',
    highlight: true,
    items: [
      'Unlimited analyses',
      'Your whole CV tailored for each job, as a Word download',
      'Interview prep: likely questions and answers',
      'Cover letter with 10 rewrites per job',
      '20 re-scores per job',
      'Cancel anytime from your dashboard',
    ],
  },
]

const FAQ = [
  {
    q: 'What happens to my CV?',
    a: 'It’s stored in your private account so you can reuse it, and only you can see it. We never sell it or share it with recruiters. It’s sent to our AI provider only to produce your analysis. We use analytics and error tracking to improve the app; they never include the contents of your CV.',
  },
  {
    q: 'Will the AI make things up?',
    a: 'It’s instructed to use only what’s in your CV, and the rewrites quote your original lines so you can check every change. Always read before you send.',
  },
  {
    q: 'What is an ATS score?',
    a: 'Many companies use Applicant Tracking Systems to filter CVs before a person reads them. The score estimates how well your CV matches the job’s requirements and keywords.',
  },
  {
    q: 'What’s the difference between the pass and Pro?',
    a: `The ${JOB_PASS.days}-day pass (${JOB_PASS.label}) is a single payment that gives you everything in Pro and then simply ends — nothing renews. Pro (${PRO_MONTHLY.label}/month) renews monthly until you cancel.`,
  },
  {
    q: 'Can I cancel Pro?',
    a: 'Yes, in one click from your dashboard. You keep Pro until the end of the month you paid for and won’t be charged again.',
  },
  {
    q: 'Does it work for South African jobs?',
    a: 'Yes. JobSync AI is built in South Africa, uses South African English, and prices in rand.',
  },
]

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <nav className="border-b border-white/10 px-4 sm:px-8 py-4 flex justify-between items-center max-w-6xl mx-auto">
        <span className="text-white font-bold text-xl tracking-tight">JobSync <span className="text-purple-400">AI</span></span>
        <div className="flex items-center gap-4">
          <a href="#pricing" className="hidden sm:inline text-white/60 hover:text-white text-sm transition-colors">Pricing</a>
          <Link href="/login" className="text-white/60 hover:text-white text-sm transition-colors">Sign in</Link>
          <Link href="/signup" className="bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">Get started free</Link>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto px-4 sm:px-8">
        {/* Hero */}
        <section className="py-20 sm:py-24 text-center">
          <div className="inline-flex items-center gap-2 bg-purple-500/10 border border-purple-500/20 rounded-full px-4 py-2 mb-8">
            <div className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse"></div>
            <span className="text-purple-300 text-sm font-medium">Built in South Africa 🇿🇦</span>
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-7xl font-bold text-white mb-6 leading-tight">
            Know how your CV scores<br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-400">before you hit apply</span>
          </h1>

          <p className="text-lg sm:text-xl text-white/50 mb-10 max-w-2xl mx-auto leading-relaxed">
            Paste a job description and get your ATS score, the keywords you&apos;re missing, your own CV lines rewritten for the role, and a tailored cover letter — in about a minute.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <a href="#try" className="w-full sm:w-auto bg-purple-600 hover:bg-purple-500 text-white font-semibold px-8 py-4 rounded-xl transition-colors text-lg">
              Score my CV free →
            </a>
            <a href="#example" className="w-full sm:w-auto bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold px-8 py-4 rounded-xl transition-colors text-lg">
              See an example
            </a>
          </div>
          <p className="text-white/30 text-sm mt-4">Try it without an account · 3 free full analyses a month</p>
        </section>

        {/* Try it */}
        <section id="try" className="mb-24 scroll-mt-8 max-w-4xl mx-auto">
          <div className="text-center mb-6">
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-2">Try it now — no account needed</h2>
            <p className="text-white/50">Paste your CV and a job, and get your score in seconds.</p>
          </div>
          <PreviewBox />
        </section>

        {/* Features */}
        <section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-24">
          {FEATURES.map((item) => (
            <div key={item.title} className="bg-white/5 border border-white/10 rounded-2xl p-6">
              <div className="text-2xl mb-3" aria-hidden>{item.icon}</div>
              <div className="text-white font-semibold text-sm mb-1">{item.title}</div>
              <div className="text-white/40 text-xs leading-relaxed">{item.desc}</div>
            </div>
          ))}
        </section>

        {/* Example */}
        <section id="example" className="mb-24 scroll-mt-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-white mb-3">What you get</h2>
            <p className="text-white/50">A real example of the report, for a fictional candidate applying to a junior data analyst role.</p>
          </div>
          <div className="relative max-w-3xl mx-auto">
            <div className="absolute -top-3 left-6 z-10 bg-pink-500 text-white text-xs font-semibold px-3 py-1 rounded-full">Example</div>
            <div className="rounded-3xl border border-white/10 bg-black/20 p-3 sm:p-6">
              <AnalysisReport analysis={SAMPLE_ANALYSIS} />
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="bg-white/5 border border-white/10 rounded-2xl p-8 md:p-12 mb-24">
          <h2 className="text-2xl font-bold text-white mb-8 text-center">How it works</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { step: '01', title: 'Add your CV', desc: 'Upload a PDF or paste the text. You can review it before saving.' },
              { step: '02', title: 'Paste the job', desc: 'Copy any job posting — LinkedIn, PNet, Careers24, a company site.' },
              { step: '03', title: 'Get your report', desc: 'Watch it appear in about a minute, then track the application.' },
            ].map((item) => (
              <div key={item.step}>
                <div className="text-4xl font-black text-purple-500/30 mb-3">{item.step}</div>
                <div className="text-white font-semibold mb-2">{item.title}</div>
                <div className="text-white/40 text-sm leading-relaxed">{item.desc}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mb-24 scroll-mt-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-white mb-3">Simple pricing</h2>
            <p className="text-white/50">Start free. Upgrade when you&apos;re applying seriously.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`rounded-2xl p-8 border flex flex-col ${
                  plan.highlight ? 'bg-purple-600/20 border-purple-500/50' : 'bg-white/5 border-white/10'
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-white font-semibold text-lg">{plan.name}</h3>
                  {plan.badge && <span className="text-xs font-semibold text-purple-200 bg-purple-500/30 px-3 py-1 rounded-full whitespace-nowrap">{plan.badge}</span>}
                </div>
                <div className="mb-6">
                  <span className="text-4xl font-bold text-white">{plan.price}</span>
                  <span className="text-white/40 text-sm ml-2">{plan.period}</span>
                </div>
                <ul className="space-y-3 mb-8 flex-1">
                  {plan.items.map((item) => (
                    <li key={item} className="flex gap-3 text-white/70 text-sm">
                      <span className="text-purple-400" aria-hidden>✓</span>{item}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/signup"
                  className={`text-center font-semibold py-3 rounded-xl transition-colors ${
                    plan.highlight ? 'bg-purple-600 hover:bg-purple-500 text-white' : 'bg-white/10 hover:bg-white/15 text-white'
                  }`}
                >
                  {plan.name === 'Free' ? 'Start free' : 'Start free, upgrade anytime'}
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section className="mb-24 max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold text-white mb-8 text-center">Questions</h2>
          <div className="space-y-3">
            {FAQ.map((item) => (
              <details key={item.q} className="group bg-white/5 border border-white/10 rounded-xl px-6 py-4">
                <summary className="cursor-pointer list-none flex justify-between items-center gap-4 text-white font-medium">
                  {item.q}
                  <span className="text-white/40 group-open:rotate-45 transition-transform text-xl leading-none" aria-hidden>+</span>
                </summary>
                <p className="text-white/60 text-sm leading-relaxed mt-3">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="text-center pb-20">
          <h2 className="text-3xl font-bold text-white mb-6">Your next application, done properly.</h2>
          <Link href="/signup" className="inline-block bg-purple-600 hover:bg-purple-500 text-white font-semibold px-8 py-4 rounded-xl transition-colors text-lg">
            Get started for free →
          </Link>
          <p className="text-white/30 text-sm mt-4">Your CV stays private. No card required.</p>
        </section>
      </main>

      <footer className="border-t border-white/10 py-8 text-center">
        <Link href="/refund-policy" className="text-white/30 hover:text-white/60 text-xs transition-colors">
          Refund &amp; Cancellation Policy
        </Link>
      </footer>
    </div>
  )
}
