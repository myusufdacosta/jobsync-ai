import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase, type Call } from '@/test/fake-supabase'
import { streamScript } from '@/test/fake-anthropic'
import { readNdjson } from '@/lib/ndjson'

// User-session client (route) and service-role client (refunds).
let userDb = createFakeSupabase()
let adminDb = createFakeSupabase()
vi.mock('@/lib/server', () => ({ createClient: async () => userDb.client }))
vi.mock('@/lib/supabase-admin', () => ({ createAdminClient: () => adminDb.client }))
vi.mock('@anthropic-ai/sdk', () => import('@/test/fake-anthropic'))

const { POST } = await import('./route')
const Anthropic = (await import('@anthropic-ai/sdk')).default as unknown as { RateLimitError: new (m: string) => Error }

const goodOutput = {
  job_title: 'Frontend Developer',
  company: 'Acme',
  ats_score: 72.4,
  verdict: 'Good match.',
  score_breakdown: [{ label: 'Skills', score: 104, note: 'Strong.' }],
  strengths: ['React'],
  missing_keywords: [{ keyword: 'Kubernetes', where_to_add: 'Skills section.' }],
  bullet_rewrites: [{ original: 'Did stuff', improved: 'Shipped things', why: 'Clearer.' }],
  other_improvements: ['Add metrics.'],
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
  cvText = 'Senior developer with React experience' as string | null,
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
  streamScript.snapshots = []
  streamScript.final = undefined
  streamScript.error = undefined
}

async function events(res: Response) {
  const out: { type: string; [k: string]: unknown }[] = []
  await readNdjson(res.body!, (e) => out.push(e as { type: string }))
  return out
}

const refunds = () => adminDb.calls.filter((c) => c.table === 'usage_events' && c.op === 'delete')
const validBody = { cvId: 'cv-1', jobDescription: 'We need a React developer.' }

describe('POST /api/analyze', () => {
  beforeEach(() => {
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

  it("does not claim a slot when the CV is not the user's", async () => {
    setup({ cvText: null })
    expect((await POST(request(validBody))).status).toBe(404)
    expect(userDb.rpcCalls).toHaveLength(0)
  })

  it('returns 402 with limitReached when the free quota is used up', async () => {
    setup({ allowed: false })
    const res = await POST(request(validBody))
    expect(res.status).toBe(402)
    expect(await res.json()).toMatchObject({ limitReached: true })
  })

  it('streams partial results, then saves and sends done', async () => {
    setup()
    streamScript.snapshots = ['{"job_title":"Frontend Dev', '{"job_title":"Frontend Developer","company":"Acme","ats_score":72']
    streamScript.final = { stop_reason: 'end_turn', parsed_output: goodOutput }

    const res = await POST(request(validBody))
    expect(res.status).toBe(200)
    const out = await events(res)

    const partials = out.filter((e) => e.type === 'partial')
    expect(partials[0]).toMatchObject({ data: { job_title: 'Frontend Dev' } })
    expect(partials.at(-1)).toMatchObject({ data: { ats_score: 72, score_breakdown: [{ score: 100 }] } })
    expect(out.at(-1)).toEqual({ type: 'done', analysisId: 'analysis-1' })

    const insert = userDb.calls.find((c) => c.table === 'analyses' && c.op === 'insert')
    expect(insert?.values).toMatchObject({
      user_id: 'user-1',
      cv_id: 'cv-1',
      job_title: 'Frontend Developer',
      ats_score: 72,
      missing_keywords: ['Kubernetes'],
      result: { verdict: 'Good match.', bullet_rewrites: [{ improved: 'Shipped things' }] },
    })
    expect(refunds()).toHaveLength(0)
  })

  it('refunds the slot and sends an error when the model refuses', async () => {
    setup()
    streamScript.final = { stop_reason: 'refusal', parsed_output: null, stop_details: {} }
    const out = await events(await POST(request(validBody)))
    expect(out.at(-1)).toMatchObject({ type: 'error' })
    expect(refunds()).toEqual([expect.objectContaining({ filters: { id: 'usage-1' } })])
  })

  it('refunds the slot when the output is cut off', async () => {
    setup()
    streamScript.final = { stop_reason: 'max_tokens', parsed_output: null }
    const out = await events(await POST(request(validBody)))
    expect(out.at(-1)).toMatchObject({ type: 'error' })
    expect(refunds()).toHaveLength(1)
  })

  it('refunds the slot and says busy on a rate limit', async () => {
    setup()
    streamScript.error = new Anthropic.RateLimitError('slow down')
    const out = await events(await POST(request(validBody)))
    expect(out.at(-1)).toMatchObject({ type: 'error', error: expect.stringContaining('busy') })
    expect(refunds()).toHaveLength(1)
  })

  it('refunds the slot when saving fails, without leaking the DB error', async () => {
    setup({ insertError: { message: 'secret constraint detail' } })
    streamScript.final = { stop_reason: 'end_turn', parsed_output: goodOutput }
    const out = await events(await POST(request(validBody)))
    expect(out.at(-1)).toMatchObject({ type: 'error' })
    expect(JSON.stringify(out)).not.toContain('secret constraint')
    expect(refunds()).toHaveLength(1)
  })
})
