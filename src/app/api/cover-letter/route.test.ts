import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase, type Call } from '@/test/fake-supabase'
import { parse } from '@/test/fake-anthropic'
import { REGENERATION_LIMITS } from '@/lib/analysis'

let userDb = createFakeSupabase()
let adminDb = createFakeSupabase()
vi.mock('@/lib/server', () => ({ createClient: async () => userDb.client }))
vi.mock('@/lib/supabase-admin', () => ({ createAdminClient: () => adminDb.client }))
vi.mock('@anthropic-ai/sdk', () => import('@/test/fake-anthropic'))

const { POST } = await import('./route')

const request = (body: unknown) =>
  new NextRequest('http://localhost/api/cover-letter', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })

const validBody = { analysisId: 'a-1', tone: 'warm', length: 'short' }

function setup({ used = 0, isPro = false, reserveWins = true } = {}) {
  userDb = createFakeSupabase((call: Call) => {
    if (call.table === 'analyses') {
      return {
        data: { id: 'a-1', cv_id: 'cv-1', job_description: 'JD', cover_letter: 'Old letter', cover_letter_regenerations: used, interview_prep: null },
      }
    }
    if (call.table === 'cvs') return { data: { extracted_text: 'CV text' } }
  })
  userDb.setUser({ id: 'user-1' })
  userDb.onRpc(() => ({ data: { is_pro: isPro } }))
  adminDb = createFakeSupabase((call) =>
    call.op === 'update' && 'cover_letter_regenerations' in call.filters
      ? { data: reserveWins ? [{ id: 'a-1' }] : [] }
      : undefined
  )
  parse.mockReset()
}

const adminUpdates = () => adminDb.calls.filter((c) => c.op === 'update')

describe('POST /api/cover-letter', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('rejects an unknown tone', async () => {
    setup()
    expect((await POST(request({ ...validBody, tone: 'sarcastic' }))).status).toBe(400)
  })

  it('reserves a rewrite, saves the new letter and reports what is left', async () => {
    setup({ used: 0 })
    parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: { cover_letter: '  New letter  ' } })
    const res = await POST(request(validBody))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ coverLetter: 'New letter', remaining: REGENERATION_LIMITS.free - 1 })
    expect(adminUpdates()[0]).toMatchObject({
      values: { cover_letter_regenerations: 1 },
      filters: { id: 'a-1', cover_letter_regenerations: 0 },
    })
    expect(adminUpdates()[1]).toMatchObject({ values: { cover_letter: 'New letter' } })
  })

  it('stops free users at the limit with an upgrade prompt', async () => {
    setup({ used: REGENERATION_LIMITS.free })
    const res = await POST(request(validBody))
    expect(res.status).toBe(402)
    expect(await res.json()).toMatchObject({ limitReached: true })
    expect(parse).not.toHaveBeenCalled()
  })

  it('gives Pro users the higher limit', async () => {
    setup({ used: REGENERATION_LIMITS.free, isPro: true })
    parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: { cover_letter: 'Pro letter' } })
    expect((await POST(request(validBody))).status).toBe(200)
  })

  it('refuses when a parallel request took the last rewrite', async () => {
    setup({ reserveWins: false })
    expect((await POST(request(validBody))).status).toBe(409)
    expect(parse).not.toHaveBeenCalled()
  })

  it('gives the rewrite back if generation fails', async () => {
    setup({ used: 1 })
    parse.mockResolvedValue({ stop_reason: 'max_tokens', parsed_output: null })
    expect((await POST(request(validBody))).status).toBe(502)
    expect(adminUpdates().at(-1)).toMatchObject({ values: { cover_letter_regenerations: 1 } })
  })
})
