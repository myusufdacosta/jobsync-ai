// A minimal stand-in for the Supabase query builder. It records every call so
// tests can assert on what was written, and returns canned results.

export type Call = {
  table: string
  op: 'select' | 'insert' | 'upsert' | 'update' | 'delete'
  values?: unknown
  options?: unknown
  filters: Record<string, unknown>
}

type Result = { data?: unknown; error?: { message: string } | null; count?: number }
type Responder = (call: Call) => Result | undefined

export function createFakeSupabase(respond: Responder = () => undefined) {
  const calls: Call[] = []
  const rpcCalls: string[] = []
  const rpcArgs: { name: string; args: unknown }[] = []
  let rpcResponder: (name: string, args?: unknown) => Result = () => ({ data: null, error: null })

  function builder(table: string) {
    const call: Call = { table, op: 'select', filters: {} }
    const finish = (): Promise<Result> => {
      calls.push(call)
      const r = respond(call) ?? {}
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null, count: r.count })
    }

    const chain = {
      // A select() after insert/update just asks for the row back; keep the op.
      select() { return chain },
      insert(values: unknown) { call.op = 'insert'; call.values = values; return chain },
      upsert(values: unknown, options?: unknown) { call.op = 'upsert'; call.values = values; call.options = options; return chain },
      update(values: unknown) { call.op = 'update'; call.values = values; return chain },
      delete() { call.op = 'delete'; return chain },
      eq(col: string, val: unknown) { call.filters[col] = val; return chain },
      gte(col: string, val: unknown) { call.filters[`${col}>=`] = val; return chain },
      order() { return chain },
      limit() { return chain },
      single: finish,
      maybeSingle: finish,
      then<T>(onFulfilled: (r: Result) => T, onRejected?: (e: unknown) => T) {
        return finish().then(onFulfilled, onRejected)
      },
    }
    return chain
  }

  const client = {
    from: (table: string) => builder(table),
    rpc: (name: string, args?: unknown) => {
      rpcCalls.push(name)
      rpcArgs.push({ name, args })
      const r = rpcResponder(name, args)
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null })
    },
    auth: {
      getUser: async () => ({ data: { user: null as null | { id: string; email?: string } } }),
    },
  }

  return {
    client,
    calls,
    rpcCalls,
    rpcArgs,
    onRpc(fn: (name: string, args?: unknown) => Result) { rpcResponder = fn },
    setUser(user: { id: string; email?: string } | null) {
      client.auth.getUser = async () => ({ data: { user } })
    },
  }
}
