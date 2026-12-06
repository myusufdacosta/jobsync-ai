import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  assertPublicUrl, extractJobPosting, fetchPublicHtml, formatJob, htmlToText, ImportError, isPrivateIp,
} from './job-import'

describe('isPrivateIp', () => {
  it.each([
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254',
    '100.64.0.1', '0.0.0.0', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', 'not-an-ip',
  ])('blocks %s', (ip) => {
    expect(isPrivateIp(ip)).toBe(true)
  })

  it.each(['8.8.8.8', '172.32.0.1', '41.185.8.1', '2001:4860:4860::8888'])('allows %s', (ip) => {
    expect(isPrivateIp(ip)).toBe(false)
  })
})

describe('assertPublicUrl', () => {
  it.each([
    'http://localhost/job',
    'http://127.0.0.1/job',
    'http://169.254.169.254/latest/meta-data',
    'http://[::1]/job',
    'file:///etc/passwd',
    'ftp://8.8.8.8/job',
    'https://user:pass@8.8.8.8/job',
    'https://8.8.8.8:8080/job',
    'not a url',
  ])('rejects %s', async (url) => {
    await expect(assertPublicUrl(url)).rejects.toBeInstanceOf(ImportError)
  })

  it('accepts a public IP address', async () => {
    await expect(assertPublicUrl('https://8.8.8.8/job')).resolves.toBeInstanceOf(URL)
  })
})

describe('fetchPublicHtml', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('refuses to follow a redirect to a private address', async () => {
    vi.stubGlobal('fetch', vi.fn(async () =>
      new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/admin' } })
    ))
    await expect(fetchPublicHtml('https://8.8.8.8/job')).rejects.toBeInstanceOf(ImportError)
  })

  it('follows a public redirect and returns the page', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: '/jobs/42' } }))
      .mockResolvedValueOnce(new Response('<html>ok</html>', { headers: { 'content-type': 'text/html; charset=utf-8' } }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await fetchPublicHtml('https://8.8.8.8/job')
    expect(result).toEqual({ html: '<html>ok</html>', finalUrl: 'https://8.8.8.8/jobs/42' })
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'manual' })
  })

  it('rejects pages that are not HTML', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { headers: { 'content-type': 'application/json' } })))
    await expect(fetchPublicHtml('https://8.8.8.8/job')).rejects.toBeInstanceOf(ImportError)
  })

  it('reports a blocked page as an import error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('denied', { status: 403, headers: { 'content-type': 'text/html' } })))
    await expect(fetchPublicHtml('https://8.8.8.8/job')).rejects.toThrow(/wouldn’t let us read/)
  })
})

describe('htmlToText', () => {
  it('keeps structure, drops scripts and decodes entities', () => {
    const html = '<head><title>x</title></head><script>alert(1)</script><h1>Data Analyst</h1><p>Join us &amp; grow&nbsp;fast.</p><ul><li>SQL</li><li>Power BI</li></ul>'
    expect(htmlToText(html)).toBe('Data Analyst\nJoin us & grow fast.\n\n• SQL\n• Power BI')
  })
})

describe('extractJobPosting', () => {
  const longDescription = '<p>We are hiring a data analyst to build weekly sales reports for our store managers. You will work with SQL and Power BI every day.</p>'

  it('reads schema.org JobPosting data, including inside @graph', () => {
    const ld = {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebPage', name: 'Jobs' },
        {
          '@type': 'JobPosting',
          title: 'Junior Data Analyst',
          description: longDescription,
          hiringOrganization: { '@type': 'Organization', name: 'Example Retail Group' },
          jobLocation: { '@type': 'Place', address: { addressLocality: 'Cape Town', addressRegion: 'Western Cape' } },
          employmentType: 'FULL_TIME',
        },
      ],
    }
    const html = `<html><script type="application/ld+json">${JSON.stringify(ld)}</script></html>`
    const job = extractJobPosting(html)
    expect(job).toMatchObject({ jobTitle: 'Junior Data Analyst', company: 'Example Retail Group' })
    expect(job?.description).toContain('Location: Cape Town, Western Cape')
    expect(job?.description).toContain('Employment type: full time')
    expect(job?.description).toContain('build weekly sales reports')
    expect(formatJob(job!)).toMatch(/^Job title: Junior Data Analyst\nCompany: Example Retail Group\n\n/)
  })

  it('skips invalid JSON-LD and pages without a job', () => {
    expect(extractJobPosting('<script type="application/ld+json">{not json</script>')).toBeNull()
    expect(extractJobPosting(`<script type="application/ld+json">${JSON.stringify({ '@type': 'Article' })}</script>`)).toBeNull()
  })
})
