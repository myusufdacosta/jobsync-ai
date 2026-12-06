import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { createFakeSupabase } from '@/test/fake-supabase'
import { parse } from '@/test/fake-anthropic'

let adminDb = createFakeSupabase()
vi.mock('@/lib/supabase-admin', () => ({ createAdminClient: () => adminDb.client }))
vi.mock('@anthropic-ai/sdk', () => import('@/test/fake-anthropic'))

const { POST } = await import('./route')

function request(fields: Record<string, string>, ip = '41.1.2.3') {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.append(k, v)
  return new NextRequest('http://localhost/api/preview', { method: 'POST', body: form, headers: { 'x-real-ip': ip } })
}

const validFields = { cvText: 'My CV', jobDescription: 'The job' }

function setup(slot: string | null = 'evt-1') {
  adminDb = createFakeSupabase()
  adminDb.onRpc(() => ({ data: slot }))
  parse.mockReset()
}

describe('POST /api/preview', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('needs both a CV and a job', async () => {
    setup()
    expect((await POST(request({ cvText: 'My CV' }))).status).toBe(400)
    expect((await POST(request({ jobDescription: 'The job' }))).status).toBe(400)
    expect(adminDb.rpcCalls).toHaveLength(0)
  })

  it('returns a short preview and stores only a hash of the IP', async () => {
    setup()
    parse.mockResolvedValue({
      stop_reason: 'end_turn',
      parsed_output: { job_title: 'Analyst', ats_score: 140, verdict: 'Close.', top_missing_keywords: ['SQL', 'Power BI', 'Python', 'Excel'] },
    })
    const res = await POST(request(validFields))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      preview: { job_title: 'Analyst', ats_score: 100, verdict: 'Close.', top_missing_keywords: ['SQL', 'Power BI', 'Python'] },
    })
    const args = adminDb.rpcArgs[0].args as { p_ip_hash: string }
    expect(adminDb.rpcArgs[0].name).toBe('claim_preview_slot')
    expect(args.p_ip_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(args.p_ip_hash).not.toContain('41.1.2.3')
  })

  it('refuses once the visitor is over the limit', async () => {
    setup(null)
    const res = await POST(request(validFields))
    expect(res.status).toBe(429)
    expect(parse).not.toHaveBeenCalled()
  })

  it('gives the preview back when the AI fails', async () => {
    setup('evt-9')
    parse.mockRejectedValue(new Error('boom'))
    expect((await POST(request(validFields))).status).toBe(500)
    expect(adminDb.calls).toContainEqual(expect.objectContaining({ table: 'preview_events', op: 'delete', filters: { id: 'evt-9' } }))
  })
})
