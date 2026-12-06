import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase, type Call } from '@/test/fake-supabase'
import { parse } from '@/test/fake-anthropic'
import { RESCORE_LIMITS } from '@/lib/analysis'

let userDb = createFakeSupabase()
let adminDb = createFakeSupabase()
vi.mock('@/lib/server', () => ({ createClient: async () => userDb.client }))
vi.mock('@/lib/supabase-admin', () => ({ createAdminClient: () => adminDb.client }))
vi.mock('@anthropic-ai/sdk', () => import('@/test/fake-anthropic'))

const { POST } = await import('./route')

const request = (body: unknown) =>
  new NextRequest('http://localhost/api/rescore', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })

const breakdown = [
  { label: 'Skills', score: 80, note: 'n' },
  { label: 'Experience', score: 70, note: 'n' },
  { label: 'Keywords', score: 120, note: 'n' },
  { label: 'Seniority', score: 75, note: 'n' },
]

function setup({ used = 0, isPro = false, reserveWins = true } = {}) {
  userDb = createFakeSupabase((call: Call) => {
    if (call.table === 'analyses') {
      return { data: { id: 'a-1', cv_id: 'cv-1', job_description: 'JD', ats_score: 60, rescore_count: used } }
    }
    if (call.table === 'cvs') return { data: { extracted_text: 'Old CV' } }
  })
  userDb.setUser({ id: 'user-1' })
  userDb.onRpc(() => ({ data: { is_pro: isPro } }))
  adminDb = createFakeSupabase((call) => {
    if (call.op === 'update' && 'rescore_count' in call.filters && call.filters.rescore_count === used) {
      return { data: reserveWins ? [{ id: 'a-1' }] : [] }
    }
    if (call.table === 'rescores' && call.op === 'insert') {
      return { data: { id: 'r-1', ...(call.values as object) } }
    }
  })
  parse.mockReset()
}

const updates = () => adminDb.calls.filter((c) => c.table === 'analyses' && c.op === 'update')

describe('POST /api/rescore', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('requires CV text', async () => {
    setup()
    expect((await POST(request({ analysisId: 'a-1', cvText: '   ' }))).status).toBe(400)
  })

  it('scores the new CV, clamps scores and saves the result for this user', async () => {
    setup({ used: 1 })
    parse.mockResolvedValue({
      stop_reason: 'end_turn',
      parsed_output: { ats_score: 78, score_breakdown: breakdown, missing_keywords: ['Python'], summary: 'Better.' },
    })
    const res = await POST(request({ analysisId: 'a-1', cvText: 'New CV' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.remaining).toBe(RESCORE_LIMITS.free - 2)
    expect(body.rescore.ats_score).toBe(78)

    const insert = adminDb.calls.find((c) => c.table === 'rescores')
    expect(insert?.values).toMatchObject({ analysis_id: 'a-1', user_id: 'user-1', cv_text: 'New CV', ats_score: 78 })
    expect((insert?.values as { score_breakdown: { score: number }[] }).score_breakdown[2].score).toBe(100)

    // The AI saw the previous CV and score.
    const content = parse.mock.calls[0][0].messages[0].content as string
    expect(content).toContain('<previous_cv>\nOld CV')
    expect(content).toContain('scored 60/100')
  })

  it('stops free users at the limit without calling the AI', async () => {
    setup({ used: RESCORE_LIMITS.free })
    const res = await POST(request({ analysisId: 'a-1', cvText: 'New CV' }))
    expect(res.status).toBe(402)
    expect((await res.json()).limitReached).toBe(true)
    expect(parse).not.toHaveBeenCalled()
  })

  it('gives Pro users the higher limit', async () => {
    setup({ used: RESCORE_LIMITS.free, isPro: true })
    parse.mockResolvedValue({
      stop_reason: 'end_turn',
      parsed_output: { ats_score: 70, score_breakdown: breakdown, missing_keywords: [], summary: 's' },
    })
    expect((await POST(request({ analysisId: 'a-1', cvText: 'New CV' }))).status).toBe(200)
  })

  it('returns 409 when a parallel request took the slot', async () => {
    setup({ reserveWins: false })
    expect((await POST(request({ analysisId: 'a-1', cvText: 'New CV' }))).status).toBe(409)
    expect(parse).not.toHaveBeenCalled()
  })

  it('gives the re-score back when the AI fails', async () => {
    setup({ used: 2 })
    parse.mockRejectedValue(new Error('boom'))
    expect((await POST(request({ analysisId: 'a-1', cvText: 'New CV' }))).status).toBe(500)
    expect(updates().at(-1)).toMatchObject({ values: { rescore_count: 2 }, filters: { rescore_count: 3 } })
  })
})
