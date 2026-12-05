import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/server'
import { extractPdfText, MAX_PDF_PAGES, TooManyPagesError } from '@/lib/pdf'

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

    const data = new Uint8Array(await file.arrayBuffer())
    const text = await extractPdfText(data)

    if (!text) {
      return NextResponse.json(
        { error: 'Could not extract any text from this PDF. It may be a scanned image rather than text-based — try pasting the text manually instead.' },
        { status: 422 }
      )
    }

    return NextResponse.json({ text, fileName: file.name })

  } catch (error: unknown) {
    if (error instanceof TooManyPagesError) {
      return NextResponse.json(
        { error: `This PDF has more than ${MAX_PDF_PAGES} pages. Please upload just your CV.` },
        { status: 400 }
      )
    }
    console.error('[parse-pdf] Error:', error)
    return NextResponse.json(
      { error: 'Could not read this PDF. Try another file, or paste your CV text instead.' },
      { status: 500 }
    )
  }
}
