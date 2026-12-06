'use client'

import { useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import AppShell, { BackLink } from '@/components/AppShell'
import { MAX_CV_CHARS } from '@/lib/limits'
import { clearPendingPart, usePendingPreview } from '@/lib/pending-preview'
import { track } from '@/lib/analytics'

export default function UploadPage() {
  const [cvText, setCvText] = useState('')
  const [uploading, setUploading] = useState(false)
  const [parsingPdf, setParsingPdf] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<'paste' | 'upload'>('paste')
  const [pdfFileName, setPdfFileName] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const [supabase] = useState(createClient)
  const pending = usePendingPreview()

  const tooLong = cvText.length > MAX_CV_CHARS

  const handlePdfSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setError('')
    setParsingPdf(true)
    setPdfFileName(file.name)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch('/api/parse-pdf', {
        method: 'POST',
        body: formData,
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Failed to parse PDF')
        setPdfFileName('')
      } else {
        setCvText(data.text)
        // Switch to paste tab so the user can review/edit the extracted text
        // before saving — extraction from PDFs isn't always perfect.
        setTab('paste')
      }
    } catch {
      setError('Failed to upload PDF. Please try again or paste your CV text instead.')
      setPdfFileName('')
    } finally {
      setParsingPdf(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleUpload = async () => {
    if (!cvText.trim() || tooLong) return
    setUploading(true)
    setError('')

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }

    const { data, error: dbError } = await supabase
      .from('cvs')
      .insert({
        user_id: user.id,
        file_url: pdfFileName || 'text-only',
        extracted_text: cvText,
      })
      .select('id')
      .single()

    if (dbError) {
      setError('Could not save your CV. Please try again.')
      setUploading(false)
    } else {
      track('cv_saved', { source: pdfFileName ? 'pdf' : 'text' })
      router.push(`/analysis?cv=${data.id}`)
    }
  }

  return (
    <AppShell right={<BackLink />}>
      <div className="max-w-2xl mx-auto px-4 sm:px-8 py-16">
        <div className="mb-10">
          <div className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-3">Step 1 of 2</div>
          <h1 className="text-3xl font-bold text-white mb-2">Add Your CV</h1>
          <p className="text-white/50">Choose how you want to add your CV</p>
        </div>

        {pending?.cvText && !cvText && (
          <div className="bg-purple-500/10 border border-purple-500/20 rounded-xl p-4 mb-6 flex items-center justify-between gap-4">
            <p className="text-purple-200 text-sm">You pasted a CV on the home page.</p>
            <button
              onClick={() => { setCvText(pending.cvText); setTab('paste'); clearPendingPart('cvText') }}
              className="text-purple-200 hover:text-white text-sm font-medium underline whitespace-nowrap"
            >
              Use that CV
            </button>
          </div>
        )}

        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setTab('paste')}
            className={`flex-1 py-3 rounded-xl text-sm font-medium transition-all ${tab === 'paste' ? 'bg-purple-600 text-white' : 'bg-white/5 text-white/50 hover:text-white'}`}
          >
            ✏️ Paste Text
          </button>
          <button
            onClick={() => setTab('upload')}
            className={`flex-1 py-3 rounded-xl text-sm font-medium transition-all ${tab === 'upload' ? 'bg-purple-600 text-white' : 'bg-white/5 text-white/50 hover:text-white'}`}
          >
            📄 Upload PDF
          </button>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 mb-6">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}

        {tab === 'paste' ? (
          <>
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
- Built React applications serving 10,000+ users

EDUCATION
BSc Computer Science, UCT (2016-2019)

SKILLS
JavaScript, Python, React, Node.js"
                className="w-full bg-transparent px-6 py-5 text-white placeholder-white/20 focus:outline-none resize-none text-sm leading-relaxed"
              />
            </div>
            <div className="flex items-center justify-between mb-6">
              <span className={`text-sm ${tooLong ? 'text-red-400' : 'text-white/30'}`}>
                {cvText.length.toLocaleString()} / {MAX_CV_CHARS.toLocaleString()} characters
              </span>
              {cvText.length > 0 && (
                <button onClick={() => setCvText('')} className="text-white/30 hover:text-white/60 text-sm transition-colors">
                  Clear
                </button>
              )}
            </div>
            <button
              onClick={handleUpload}
              disabled={!cvText.trim() || tooLong || uploading}
              className="w-full bg-purple-600 hover:bg-purple-500 text-white font-semibold py-4 rounded-xl transition-colors disabled:opacity-50"
            >
              {uploading ? 'Saving...' : 'Continue to Analysis →'}
            </button>
          </>
        ) : (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-12 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf"
              onChange={handlePdfSelect}
              className="hidden"
            />
            <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-white/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
            </div>
            {parsingPdf ? (
              <>
                <p className="text-white/60 font-medium mb-2">Reading {pdfFileName}...</p>
                <p className="text-white/20 text-sm">This usually takes a few seconds</p>
              </>
            ) : (
              <>
                <p className="text-white/40 font-medium mb-2">Upload a PDF CV</p>
                <p className="text-white/20 text-sm mb-6">We&apos;ll extract the text automatically — you can review and edit it before saving</p>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium px-6 py-2.5 rounded-xl transition-colors"
                >
                  Choose PDF File
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </AppShell>
  )
}
