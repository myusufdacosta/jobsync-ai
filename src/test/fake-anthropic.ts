import { vi } from 'vitest'

// Shared mock for '@anthropic-ai/sdk'. Tests set `parse` / `streamScript`
// per case. Use with:
//   vi.mock('@anthropic-ai/sdk', () => import('@/test/fake-anthropic'))

export const parse = vi.fn()

// What messages.stream() does: text snapshots to emit, then the final
// message (or an error to throw from finalMessage()).
export const streamScript: { snapshots: string[]; final?: unknown; error?: unknown } = { snapshots: [] }

class APIError extends Error { status = 500 }
class RateLimitError extends APIError { status = 429 }

class Anthropic {
  static APIError = APIError
  static RateLimitError = RateLimitError
  messages = {
    parse,
    stream: () => {
      const handlers: ((delta: string, snapshot: string) => void)[] = []
      return {
        on(event: string, fn: (delta: string, snapshot: string) => void) {
          if (event === 'text') handlers.push(fn)
          return this
        },
        async finalMessage() {
          for (const s of streamScript.snapshots) {
            handlers.forEach((h) => h('', s))
            await new Promise((r) => setTimeout(r, 160)) // past the route's partial throttle
          }
          if (streamScript.error) throw streamScript.error
          return streamScript.final
        },
      }
    },
  }
}

export default Anthropic
