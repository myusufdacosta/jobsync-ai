'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export default function DashboardPage() {
  const [email, setEmail] = useState('')
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) router.push('/login')
      else setEmail(user.email || '')
    }
    getUser()
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <nav className="border-b border-white/10 px-8 py-4 flex justify-between items-center">
        <span className="text-white font-bold text-xl tracking-tight">JobSync <span className="text-purple-400">AI</span></span>
        <div className="flex items-center gap-4">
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="group relative bg-white/5 border border-white/10 rounded-2xl p-8 hover:bg-white/10 hover:border-purple-500/50 transition-all cursor-pointer"
            onClick={() => router.push('/upload')}>
            <div className="w-12 h-12 bg-purple-500/20 rounded-xl flex items-center justify-center mb-6">
              <svg className="w-6 h-6 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
            </div>
            <div className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-2">Step 1</div>
            <h2 className="text-xl font-bold text-white mb-2">Upload Your CV</h2>
            <p className="text-white/50 text-sm leading-relaxed">Upload your CV in PDF or DOCX format. Our AI will read and analyze every word.</p>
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