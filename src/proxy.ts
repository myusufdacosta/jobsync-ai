import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

// Pages that need a signed-in user, and pages a signed-in user doesn't need.
const PROTECTED = ['/dashboard', '/upload', '/analysis', '/results']
const AUTH_PAGES = ['/login', '/signup']

const matches = (path: string, prefixes: string[]) =>
  prefixes.some((p) => path === p || path.startsWith(p + '/'))

// Refreshes the Supabase session cookie on every page request (so server code
// always sees a valid session) and does an optimistic redirect for pages that
// need sign-in. API routes do their own auth checks and are not matched here.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // getUser() validates the token with Supabase and refreshes it if needed.
  const { data: { user } } = await supabase.auth.getUser()
  const path = request.nextUrl.pathname

  const redirectTo = (target: string) => {
    const url = request.nextUrl.clone()
    url.pathname = target
    url.search = ''
    const redirect = NextResponse.redirect(url)
    // Keep any refreshed session cookies on the redirect.
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
    return redirect
  }

  if (!user && matches(path, PROTECTED)) return redirectTo('/login')
  if (user && matches(path, AUTH_PAGES)) return redirectTo('/dashboard')

  return response
}

export const config = {
  matcher: [
    // Everything except API routes, Next internals and static files.
    '/((?!api|ingest|monitoring|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
