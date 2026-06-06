'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export default function UploadPage() {
  const [cvText, setCvText] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const supabase = createClient()

  const handleUpload = async () => {
    if (!cvText.trim()) return
    setUploading(true)
    setError('')

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }

    const { error: dbError } = await supabase
      .from('cvs')
      .insert({ 
        user_id: user.id, 
        file_url: 'text-only',
        extracted_text: cvText.slice(0, 5000)
      })

    if (dbError) {
      setError(dbError.message)
    } else {
      router.push('/analysis')
    }
    setUploading(false)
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
          <div className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-3">Step 1 of 2</div>
          <h1 className="text-3xl font-bold text-white mb-2">Paste Your CV</h1>
          <p className="text-white/50">Copy all the text from your CV and paste it below for the best results</p>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mb-6">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}

        <div className="bg-white/5 border border-white/10 rounded-2xl p-1 mb-4">
          <textarea
            value={cvText}
            onChange={e => setCvText(e.target.value)}
            rows={16}
            placeholder="Paste your full CV text here...

Example:
John Smith
Software Engineer
john@email.com | 021 123 4567

EXPERIENCE
Senior Developer at ABC Company (2020-2024)
- Built React applications...

EDUCATION
BSc Computer Science, UCT (2016-2019)

SKILLS
JavaScript, Python, React, Node.js..."
            className="w-full bg-transparent px-6 py-5 text-white placeholder-white/20 focus:outline-none resize-none text-sm leading-relaxed"
          />
        </div>

        <div className="flex items-center justify-between mb-6">
          <span className="text-white/30 text-sm">{cvText.length} characters</span>
          {cvText.length > 0 && (
            <button onClick={() => setCvText('')} className="text-white/30 hover:text-white/60 text-sm transition-colors">
              Clear
            </button>
          )}
        </div>

        <button
          onClick={handleUpload}
          disabled={!cvText.trim() || uploading}
          className="w-full bg-purple-600 hover:bg-purple-500 text-white font-semibold py-4 rounded-xl transition-colors disabled:opacity-50"
        >
          {uploading ? 'Saving...' : 'Continue to Analysis →'}
        </button>
      </div>
    </div>
  )
}