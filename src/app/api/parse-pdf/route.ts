import { NextRequest, NextResponse } from 'next/server'
// Import the internal lib file directly, not the package's top-level index.js.
// pdf-parse's index.js has leftover debug/self-test code guarded by a
// `module.parent` check that misbehaves under Turbopack's bundling,
// causing it to try reading a nonexistent test PDF at build time.
// This path skips that entirely — it's the actual parsing logic only.
import pdfParse from 'pdf-parse/lib/pdf-parse.js'
import { createClient } from '@/lib/server'

export const runtime = 'nodejs'
export const maxDuration = 30

const MAX_FILE_BYTES = 10 * 1024 * 1024 // 10MB

export async function POST(request: NextRequest) {
  try {
    // Signed-in users only, so the endpoint can't be used as a free PDF parser.
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get('file')

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (file.type !== 'application/pdf') {
      return NextResponse.json({ error: 'File must be a PDF' }, { status: 400 })
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: 'File is too large (max 10MB)' }, { status: 400 })
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // pdf-parse v1 does plain text extraction only — no rendering pipeline,
    // so it doesn't need canvas/DOMMatrix polyfills that break on serverless.
    const result = await pdfParse(buffer)
    const text = result.text?.trim()

    if (!text) {
      return NextResponse.json(
        { error: 'Could not extract any text from this PDF. It may be a scanned image rather than text-based — try pasting the text manually instead.' },
        { status: 422 }
      )
    }

    return NextResponse.json({ text, fileName: file.name })

  } catch (error: unknown) {
    console.error('[parse-pdf] Error:', error)
    return NextResponse.json(
      { error: 'Could not read this PDF. Try another file, or paste your CV text instead.' },
      { status: 500 }
    )
  }
}
