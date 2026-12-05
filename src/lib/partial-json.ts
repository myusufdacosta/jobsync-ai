// Parses the start of a JSON document that is still being written, keeping
// unfinished string values (so long text like a cover letter shows up word by
// word). Incomplete keys, numbers and literals are left out until complete.

type Frame = {
  kind: '{' | '['
  // Object: what comes next. Array: 'value' or 'after'.
  state: 'key' | 'colon' | 'value' | 'after'
  // Truncating the input here drops the member currently being written.
  cut: number
}

const isPrimitiveChar = (c: string) => /[A-Za-z0-9+\-.]/.test(c)

function trimPartialEscape(s: string) {
  s = s.replace(/\\u[0-9a-fA-F]{0,3}$/, '')
  const trailing = s.match(/\\+$/)?.[0].length ?? 0
  return trailing % 2 === 1 ? s.slice(0, -1) : s
}

export function parsePartialJson(input: string): unknown {
  const stack: Frame[] = []
  let i = 0
  let inString = false
  let stringIsKey = false
  let pendingPrimitive = false

  const top = () => stack[stack.length - 1]
  const valueDone = (end: number) => {
    const f = top()
    if (f) { f.state = 'after'; f.cut = end }
  }

  while (i < input.length) {
    const c = input[i]

    if (inString) {
      if (c === '\\') { i += 2; continue }
      if (c === '"') {
        inString = false
        if (stringIsKey) top().state = 'colon'
        else valueDone(i + 1)
      }
      i++
      continue
    }

    if (c === '"') {
      const f = top()
      stringIsKey = f?.kind === '{' && f.state === 'key'
      inString = true
      i++
      continue
    }
    if (c === '{' || c === '[') {
      stack.push({ kind: c, state: c === '{' ? 'key' : 'value', cut: i + 1 })
      i++
      continue
    }
    if (c === '}' || c === ']') {
      stack.pop()
      valueDone(i + 1)
      i++
      continue
    }
    if (c === ':') { top().state = 'value'; i++; continue }
    if (c === ',') {
      const f = top()
      f.cut = i
      f.state = f.kind === '{' ? 'key' : 'value'
      i++
      continue
    }
    if (isPrimitiveChar(c)) {
      let end = i
      while (end < input.length && isPrimitiveChar(input[end])) end++
      const token = input.slice(i, end)
      if (end === input.length) {
        // Might still be growing; keep it only if it's already valid on its own.
        try { JSON.parse(token); valueDone(end) } catch { pendingPrimitive = true }
      } else {
        valueDone(end)
      }
      i = end
      continue
    }
    i++ // whitespace
  }

  if (stack.length === 0) {
    if (inString || pendingPrimitive) return undefined
    try { return JSON.parse(input) } catch { return undefined }
  }

  let out: string
  const f = top()
  if (inString && !stringIsKey) {
    out = trimPartialEscape(input) + '"'
  } else if (inString || pendingPrimitive || f.state !== 'after') {
    // A key, colon, value or trailing comma with nothing complete after it.
    out = input.slice(0, f.cut)
  } else {
    out = input.trimEnd()
  }

  for (let k = stack.length - 1; k >= 0; k--) out += stack[k].kind === '{' ? '}' : ']'

  try {
    return JSON.parse(out)
  } catch {
    return undefined
  }
}
