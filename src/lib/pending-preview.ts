import { useSyncExternalStore } from 'react'

// What a visitor pasted into the landing page preview, kept in this browser
// only so they don't have to paste it again after signing up.
export type PendingPreview = { cvText: string; jobDescription: string }

const KEY = 'jobsync:pending-preview'
const listeners = new Set<() => void>()
let cachedRaw: string | null = null
let cachedValue: PendingPreview | null = null

function read(): PendingPreview | null {
  const raw = window.localStorage.getItem(KEY)
  if (raw !== cachedRaw) {
    cachedRaw = raw
    try {
      cachedValue = raw ? (JSON.parse(raw) as PendingPreview) : null
    } catch {
      cachedValue = null
    }
  }
  return cachedValue
}

export function savePendingPreview(value: PendingPreview) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // Storage full or blocked: the visitor just pastes again later.
  }
  listeners.forEach((l) => l())
}

// Clears one part once it has been used, and the whole entry when both are.
export function clearPendingPart(part: keyof PendingPreview) {
  const current = read()
  if (!current) return
  const next = { ...current, [part]: '' }
  if (!next.cvText && !next.jobDescription) window.localStorage.removeItem(KEY)
  else window.localStorage.setItem(KEY, JSON.stringify(next))
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

// null on the server and during hydration, so there's no mismatch.
export function usePendingPreview() {
  return useSyncExternalStore(subscribe, read, () => null)
}
