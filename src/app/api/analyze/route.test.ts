import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase, type Call } from '@/test/fake-supabase'

// User-session client (route) and service-role client (refunds).
let userDb = createFakeSupabase()
let adminDb = createFakeSupabase()
vi.mock('@/lib/server', () => ({ createClient: async () => userDb.client }))
vi.mock('@/lib/supabase-admin', () => ({ createAdminClient: () => adminDb.client }))

// Anthropic SDK: replace the client, keep the error classes shape the route uses.
const parse = vi.fn()
vi.mock('@anthropic-ai/sdk', () => {
  class APIError extends Error { status = 500 }
  class RateLimitError extends APIError { status = 429 }
  class Anthropic {
    static APIError = APIError
    static RateLimitError = RateLimitError
    messages = { parse }
  }
  return { default: Anthropic }
})

const { POST } = await import('./route')
const Anthropic = (await import('@anthropic-ai/sdk')).default as unknown as {
  RateLimitError: new (m: string) => Error
}

const goodOutput = {
  ats_score: 72.4,
  missing_keywords: ['Kubernetes'],
  experience_improvements: 'Quantify impact.',
  cover_letter: 'Dear hiring manager...',
}

function request(body: unknown) {
  return new NextRequest('http://localhost/api/analyze', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })
}

function setup({
  allowed = true,
  cvText = 'Senior developer with React experience',
  insertError = null as { message: string } | null,
} = {}) {
  userDb = createFakeSupabase((call: Call) => {
    if (call.table === 'cvs') return { data: cvText === null ? null : { extracted_text: cvText } }
    if (call.table === 'analyses' && call.op === 'insert') return insertError ? { error: insertError } : { data: { id: 'analysis-1' } }
  })
  userDb.setUser({ id: 'user-1' })
  userDb.onRpc(() => ({
    data: { allowed, is_pro: false, used: allowed ? 1 : 3, limit: 3, usage_id: allowed ? 'usage-1' : null },
  }))
  adminDb = createFakeSupabase()
}

const refunds = () => adminDb.calls.filter((c) => c.table === 'usage_events' && c.op === 'delete')
const validBody = { cvId: 'cv-1', jobDescription: 'We need a React developer.' }

describe('POST /api/analyze', () => {
  beforeEach(() => {
    parse.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('rejects signed-out users', async () => {
    setup()
    userDb.setUser(null)
    expect((await POST(request(validBody))).status).toBe(401)
    expect(userDb.rpcCalls).toHaveLength(0)
  })

  it('does not claim a slot for an invalid request', async () => {
    setup()
    expect((await POST(request({ cvId: 'cv-1', jobDescription: '  ' }))).status).toBe(400)
    expect(userDb.rpcCalls).toHaveLength(0)
  })

  it('does not claim a slot when the CV is not the user\'s', async () => {
    setup({ cvText: null as unknown as string })
    expect((await POST(request(validBody))).status).toBe(404)
    expect(userDb.rpcCalls).toHaveLength(0)
  })

  it('returns 402 with limitReached when the free quota is used up', async () => {
    setup({ allowed: false })
    const res = await POST(request(validBody))
    expect(res.status).toBe(402)
    expect(await res.json()).toMatchObject({ limitReached: true })
    expect(parse).not.toHaveBeenCalled()
  })

  it('saves the analysis with a clamped, rounded score and keeps the slot', async () => {
    setup()
    parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: goodOutput })
    const res = await POST(request(validBody))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ analysisId: 'analysis-1', ats_score: 72 })
    const insert = userDb.calls.find((c) => c.table === 'analyses' && c.op === 'insert')
    expect(insert?.values).toMatchObject({ user_id: 'user-1', cv_id: 'cv-1', ats_score: 72, optimized_cv: 'Quantify impact.' })
    expect(refunds()).toHaveLength(0)
  })

  it('refunds the slot when the model refuses', async () => {
    setup()
    parse.mockResolvedValue({ stop_reason: 'refusal', parsed_output: null, stop_details: { category: null } })
    expect((await POST(request(validBody))).status).toBe(422)
    expect(refunds()).toEqual([expect.objectContaining({ filters: { id: 'usage-1' } })])
  })

  it('refunds the slot when the output is cut off', async () => {
    setup()
    parse.mockResolvedValue({ stop_reason: 'max_tokens', parsed_output: null })
    expect((await POST(request(validBody))).status).toBe(502)
    expect(refunds()).toHaveLength(1)
  })

  it('refunds the slot and says busy on a rate limit', async () => {
    setup()
    parse.mockRejectedValue(new Anthropic.RateLimitError('slow down'))
    const res = await POST(request(validBody))
    expect(res.status).toBe(503)
    expect(refunds()).toHaveLength(1)
  })

  it('refunds the slot when saving fails, without leaking the DB error', async () => {
    setup({ insertError: { message: 'relation "analyses" violates secret constraint' } })
    parse.mockResolvedValue({ stop_reason: 'end_turn', parsed_output: goodOutput })
    const res = await POST(request(validBody))
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('secret constraint')
    expect(refunds()).toHaveLength(1)
  })
})
