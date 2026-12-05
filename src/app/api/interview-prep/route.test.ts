import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase, type Call } from '@/test/fake-supabase'
import { parse } from '@/test/fake-anthropic'

let userDb = createFakeSupabase()
let adminDb = createFakeSupabase()
vi.mock('@/lib/server', () => ({ createClient: async () => userDb.client }))
vi.mock('@/lib/supabase-admin', () => ({ createAdminClient: () => adminDb.client }))
vi.mock('@anthropic-ai/sdk', () => import('@/test/fake-anthropic'))

const { POST } = await import('./route')

const request = () =>
  new NextRequest('http://localhost/api/interview-prep', {
    method: 'POST',
    body: JSON.stringify({ analysisId: 'a-1' }),
    headers: { 'content-type': 'application/json' },
  })

const prep = { questions: [{ question: 'Q?', why_they_ask: 'Why', suggested_answer: 'A' }] }

function setup({ isPro = true, existing = null as unknown }) {
  userDb = createFakeSupabase((call: Call) => {
    if (call.table === 'analyses') {
      return { data: { id: 'a-1', cv_id: 'cv-1', job_description: 'JD', cover_letter: null, cover_letter_regenerations: 0, interview_prep: existing } }
    }
    if (call.table === 'cvs') return { data: { extracted_text: 'CV text' } }
  })
  userDb.setUser({ id: 'user-1' })
  userDb.onRpc(() => ({ data: { is_pro: isPro } }))
  adminDb = createFakeSupabase()
  parse.mockReset()
}

describe('POST /api/interview-prep', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('is Pro only', async () => {
    setup({ isPro: false })
    const res = await POST(request())
    expect(res.status).toBe(402)
    expect(parse).not.toHaveBeenCalled()
  })

  it('returns saved prep without calling the AI again', async () => {
    setup({ existing: prep })
    expect(await (await POST(request())).json()).toEqual({ interviewPrep: prep })
    expect(parse).not.toHaveBeenCalled()
  })

  it('generates, saves and returns prep', async () => {
    setup({})
    parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: prep })
    expect(await (await POST(request())).json()).toEqual({ interviewPrep: prep })
    expect(adminDb.calls.find((c) => c.op === 'update')).toMatchObject({ values: { interview_prep: prep }, filters: { id: 'a-1' } })
  })

  it('returns 404 for an analysis the user does not own', async () => {
    setup({})
    userDb = createFakeSupabase(() => ({ data: null }))
    userDb.setUser({ id: 'user-2' })
    expect((await POST(request())).status).toBe(404)
  })
})
