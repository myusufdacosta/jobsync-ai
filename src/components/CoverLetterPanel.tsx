'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import CopyButton from '@/components/CopyButton'
import { downloadDocx, printLetter } from '@/lib/cover-letter-export'
import {
  COVER_LETTER_LENGTHS, COVER_LETTER_TONES, REGENERATION_LIMITS,
  type CoverLetterLength, type CoverLetterTone,
} from '@/lib/analysis'

const select = 'bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-purple-500'
const smallButton = 'bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white text-sm px-3 py-2 rounded-lg transition-colors disabled:opacity-50'
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export default function CoverLetterPanel({
  analysisId,
  initialLetter,
  regenerationsUsed,
  isPro,
  fileName,
}: {
  analysisId: string
  initialLetter: string
  regenerationsUsed: number
  isPro: boolean
  fileName: string
}) {
  const [supabase] = useState(createClient)
  const [letter, setLetter] = useState(initialLetter)
  const [draft, setDraft] = useState(initialLetter)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [tone, setTone] = useState<CoverLetterTone>('formal')
  const [length, setLength] = useState<CoverLetterLength>('standard')
  const [rewriting, setRewriting] = useState(false)
  const [used, setUsed] = useState(regenerationsUsed)
  const [message, setMessage] = useState<{ text: string; upgrade?: boolean } | null>(null)

  const limit = isPro ? REGENERATION_LIMITS.pro : REGENERATION_LIMITS.free
  const remaining = Math.max(0, limit - used)

  const save = async () => {
    setSaving(true)
    setMessage(null)
    const { error } = await supabase
      .from('analyses')
      .update({ cover_letter: draft, updated_at: new Date().toISOString() })
      .eq('id', analysisId)
    setSaving(false)
    if (error) return setMessage({ text: 'Could not save your changes. Please try again.' })
    setLetter(draft)
    setEditing(false)
  }

  const rewrite = async () => {
    if (editing && draft !== letter && !confirm('Discard your unsaved edits and rewrite the letter?')) return
    setRewriting(true)
    setMessage(null)
    try {
      const res = await fetch('/api/cover-letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysisId, tone, length }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMessage({ text: data.error || 'Could not rewrite the letter.', upgrade: Boolean(data.limitReached) })
      } else {
        setLetter(data.coverLetter)
        setDraft(data.coverLetter)
        setEditing(false)
        setUsed(limit - data.remaining)
      }
    } catch {
      setMessage({ text: 'Could not reach the server. Please try again.' })
    } finally {
      setRewriting(false)
    }
  }

  return (
    <section className="bg-white/5 border border-white/10 rounded-2xl p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-white font-semibold">Cover letter</h2>
        <div className="flex flex-wrap items-center gap-2">
          {editing ? (
            <>
              <button onClick={() => { setDraft(letter); setEditing(false) }} className={smallButton}>Cancel</button>
              <button onClick={save} disabled={saving || !draft.trim()} className="bg-purple-600 hover:bg-purple-500 text-white text-sm px-3 py-2 rounded-lg transition-colors disabled:opacity-50">
                {saving ? 'Saving…' : 'Save'}
              </button>
            </>
          ) : (
            <>
              <button onClick={() => setEditing(true)} className={smallButton}>Edit</button>
              <CopyButton text={letter} className={smallButton} />
              <button onClick={() => downloadDocx(letter, fileName)} className={smallButton}>Word</button>
              <button
                onClick={() => { if (!printLetter(letter, fileName)) setMessage({ text: 'Allow pop-ups for this site to print or save as PDF.' }) }}
                className={smallButton}
              >
                PDF
              </button>
            </>
          )}
        </div>
      </div>

      {editing ? (
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={18}
          className="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white/90 text-sm leading-relaxed focus:outline-none focus:border-purple-500"
          aria-label="Edit cover letter"
        />
      ) : (
        <p className={`text-white/70 text-sm leading-relaxed whitespace-pre-wrap ${rewriting ? 'opacity-40 animate-pulse' : ''}`}>{letter}</p>
      )}

      <div className="mt-6 pt-6 border-t border-white/10">
        <p className="text-white/70 text-sm font-medium mb-3">Rewrite with a different style</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="cl-tone">Tone</label>
          <select id="cl-tone" value={tone} onChange={(e) => setTone(e.target.value as CoverLetterTone)} className={select}>
            {COVER_LETTER_TONES.map((t) => <option key={t} value={t} className="bg-slate-900">{cap(t)}</option>)}
          </select>
          <label className="sr-only" htmlFor="cl-length">Length</label>
          <select id="cl-length" value={length} onChange={(e) => setLength(e.target.value as CoverLetterLength)} className={select}>
            {COVER_LETTER_LENGTHS.map((l) => <option key={l} value={l} className="bg-slate-900">{cap(l)}</option>)}
          </select>
          <button onClick={rewrite} disabled={rewriting || remaining === 0} className="bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors disabled:opacity-50">
            {rewriting ? 'Rewriting…' : 'Rewrite'}
          </button>
          <span className="text-white/40 text-xs">{remaining} of {limit} rewrites left</span>
        </div>
        {message && (
          <p className="text-red-300 text-sm mt-3">
            {message.text}{' '}
            {message.upgrade && <Link href="/dashboard" className="underline">Upgrade →</Link>}
          </p>
        )}
      </div>
    </section>
  )
}
