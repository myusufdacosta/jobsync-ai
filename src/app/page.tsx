import Link from 'next/link'

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <nav className="border-b border-white/10 px-8 py-4 flex justify-between items-center max-w-6xl mx-auto">
        <span className="text-white font-bold text-xl tracking-tight">JobSync <span className="text-purple-400">AI</span></span>
        <div className="flex items-center gap-4">
          <Link href="/login" className="text-white/60 hover:text-white text-sm transition-colors">Sign in</Link>
          <Link href="/signup" className="bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors">Get started free</Link>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto px-8 py-24 text-center">
        <div className="inline-flex items-center gap-2 bg-purple-500/10 border border-purple-500/20 rounded-full px-4 py-2 mb-8">
          <div className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse"></div>
          <span className="text-purple-400 text-sm font-medium">AI-powered CV optimization</span>
        </div>

        <h1 className="text-5xl md:text-7xl font-bold text-white mb-6 leading-tight">
          Land more interviews<br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-400">with AI on your side</span>
        </h1>

        <p className="text-xl text-white/50 mb-12 max-w-2xl mx-auto leading-relaxed">
          Upload your CV, paste a job description, and get your ATS score, missing keywords, CV improvements, and a tailored cover letter — in seconds.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-20">
          <Link href="/signup" className="w-full sm:w-auto bg-purple-600 hover:bg-purple-500 text-white font-semibold px-8 py-4 rounded-xl transition-colors text-lg">
            Analyze your CV free →
          </Link>
          <Link href="/login" className="w-full sm:w-auto bg-white/5 hover:bg-white/10 border border-white/10 text-white font-semibold px-8 py-4 rounded-xl transition-colors text-lg">
            Sign in
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-20">
          {[
            { icon: '🎯', title: 'ATS Score', desc: 'See exactly how your CV ranks' },
            { icon: '🔑', title: 'Missing Keywords', desc: 'Know what recruiters are looking for' },
            { icon: '✍️', title: 'CV Improvements', desc: 'AI suggestions to stand out' },
            { icon: '📝', title: 'Cover Letter', desc: 'Tailored to every job you apply for' },
          ].map((item) => (
            <div key={item.title} className="bg-white/5 border border-white/10 rounded-2xl p-6 text-left">
              <div className="text-2xl mb-3">{item.icon}</div>
              <div className="text-white font-semibold text-sm mb-1">{item.title}</div>
              <div className="text-white/40 text-xs leading-relaxed">{item.desc}</div>
            </div>
          ))}
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-8 md:p-12">
          <h2 className="text-2xl font-bold text-white mb-8">How it works</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { step: '01', title: 'Upload your CV', desc: 'Upload your existing CV in PDF or DOCX format' },
              { step: '02', title: 'Paste job description', desc: 'Copy any job posting and paste it in' },
              { step: '03', title: 'Get your analysis', desc: 'Receive your score, improvements and cover letter instantly' },
            ].map((item) => (
              <div key={item.step} className="text-left">
                <div className="text-4xl font-black text-purple-500/30 mb-3">{item.step}</div>
                <div className="text-white font-semibold mb-2">{item.title}</div>
                <div className="text-white/40 text-sm leading-relaxed">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-20">
          <Link href="/signup" className="bg-purple-600 hover:bg-purple-500 text-white font-semibold px-8 py-4 rounded-xl transition-colors text-lg">
            Get started for free →
          </Link>
          <p className="text-white/30 text-sm mt-4">No credit card required</p>
        </div>
      </div>
    </div>
  )
}