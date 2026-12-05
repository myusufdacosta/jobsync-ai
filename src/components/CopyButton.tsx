'use client'

import { useState } from 'react'

export default function CopyButton({ text, label = 'Copy', className = '' }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard can be blocked by the browser; the text is still selectable.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={`text-purple-300 hover:text-purple-200 text-xs font-medium transition-colors whitespace-nowrap ${className}`}
      aria-live="polite"
    >
      {copied ? 'Copied ✓' : label}
    </button>
  )
}
