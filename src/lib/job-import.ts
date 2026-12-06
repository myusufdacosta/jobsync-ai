import dns from 'node:dns/promises'
import net from 'node:net'

// Fetching a job advert from a URL the user gives us. The server makes the
// request, so it must never be pointed at private or internal addresses.

export class ImportError extends Error {}

const MAX_REDIRECTS = 4
const MAX_BYTES = 3 * 1024 * 1024
const TIMEOUT_MS = 10_000

function ipv4ToInt(ip: string) {
  return ip.split('.').reduce((n, part) => (n << 8) + Number(part), 0) >>> 0
}

const PRIVATE_V4: [string, number][] = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const n = ipv4ToInt(ip)
    return PRIVATE_V4.some(([base, bits]) => {
      const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0
      return (n & mask) === (ipv4ToInt(base) & mask)
    })
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase()
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    if (mapped) return isPrivateIp(mapped[1])
    if (lower === '::' || lower === '::1') return true
    const first = parseInt(lower.split(':')[0] || '0', 16)
    if ((first & 0xfe00) === 0xfc00) return true // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return true // fe80::/10 link local
    if ((first & 0xff00) === 0xff00) return true // ff00::/8 multicast
    return false
  }
  return true // not an IP at all: refuse
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new ImportError('That doesn’t look like a web address.')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new ImportError('Use a link that starts with https://')
  if (url.username || url.password) throw new ImportError('That link isn’t supported.')
  if (url.port && url.port !== '80' && url.port !== '443') throw new ImportError('That link isn’t supported.')

  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = net.isIP(host)
    ? [host]
    : await dns.lookup(host, { all: true }).then((r) => r.map((a) => a.address)).catch(() => [])
  if (addresses.length === 0) throw new ImportError('We couldn’t find that website. Check the link.')
  if (addresses.some(isPrivateIp)) throw new ImportError('That link isn’t supported.')
  return url
}

async function readLimited(response: Response): Promise<string> {
  if (!response.body) return ''
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_BYTES) {
      await reader.cancel()
      break
    }
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

// Fetches a public HTML page, re-checking the address on every redirect.
export async function fetchPublicHtml(raw: string): Promise<{ html: string; finalUrl: string }> {
  let url = await assertPublicUrl(raw)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response: Response
    try {
      response = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; JobSyncAI/1.0; job advert import)',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'en-ZA,en;q=0.9',
        },
      })
    } catch {
      throw new ImportError('That website didn’t respond. Copy and paste the advert instead.')
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) break
      url = await assertPublicUrl(new URL(location, url).toString())
      continue
    }
    if (!response.ok) {
      throw new ImportError('That website wouldn’t let us read the advert. Copy and paste it instead.')
    }
    const type = response.headers.get('content-type') ?? ''
    if (!type.includes('html')) throw new ImportError('That link isn’t a web page. Copy and paste the advert instead.')
    return { html: await readLimited(response), finalUrl: url.toString() }
  }
  throw new ImportError('That link redirects too many times. Copy and paste the advert instead.')
}

// ---------------------------------------------------------------------------
// Turning HTML into job text
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', bull: '•' }

export function decodeEntities(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m
    }
    return ENTITIES[code.toLowerCase()] ?? m
  })
}

export function htmlToText(html: string) {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|head|template)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<li[^>]*>/gi, '\n• ')
      .replace(/<(br|\/p|\/div|\/h[1-6]|\/tr|\/section|\/article|\/ul|\/ol)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export type ImportedJob = { jobTitle: string; company: string; description: string }

type JsonLd = Record<string, unknown>

function findJobPosting(node: unknown): JsonLd | null {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findJobPosting(item)
      if (found) return found
    }
    return null
  }
  if (!node || typeof node !== 'object') return null
  const obj = node as JsonLd
  const type = obj['@type']
  if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) return obj
  return findJobPosting(obj['@graph'])
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

// Most job boards publish the advert as schema.org JobPosting data.
export function extractJobPosting(html: string): ImportedJob | null {
  const scripts = html.matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)
  for (const [, body] of scripts) {
    let data: unknown
    try {
      data = JSON.parse(body.trim())
    } catch {
      continue
    }
    const posting = findJobPosting(data)
    if (!posting) continue

    const description = htmlToText(decodeEntities(str(posting.description)))
    if (description.length < 100) continue

    const org = posting.hiringOrganization
    const company = typeof org === 'string' ? org.trim() : str((org as JsonLd | undefined)?.name)
    const location = [posting.jobLocation].flat().map((l) => {
      const address = (l as JsonLd | undefined)?.address as JsonLd | undefined
      return [str(address?.addressLocality), str(address?.addressRegion)].filter(Boolean).join(', ')
    }).filter(Boolean)[0]
    const type = [posting.employmentType].flat().filter((t) => typeof t === 'string').join(', ')

    const header = [
      location && `Location: ${location}`,
      type && `Employment type: ${type.replace(/_/g, ' ').toLowerCase()}`,
    ].filter(Boolean).join('\n')

    return {
      jobTitle: decodeEntities(str(posting.title)),
      company: decodeEntities(company),
      description: header ? `${header}\n\n${description}` : description,
    }
  }
  return null
}

export function formatJob(job: ImportedJob) {
  const lines = [job.jobTitle && `Job title: ${job.jobTitle}`, job.company && `Company: ${job.company}`].filter(Boolean)
  return lines.length ? `${lines.join('\n')}\n\n${job.description}` : job.description
}
