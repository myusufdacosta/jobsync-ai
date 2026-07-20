import { createClient } from '@supabase/supabase-js'

// Service-role client: bypasses RLS. Only ever use this server-side,
// and only in trusted routes like the Paystack webhook — never expose
// SUPABASE_SERVICE_ROLE_KEY to the browser or commit it to git.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  )
}
