import { NextRequest, NextResponse } from 'next/server'
import { PDFParse } from 'pdf-parse'

export const runtime = 'nodejs'
export const maxDuration = 30

const MAX_FILE_BYTES = 10 * 1024 * 1024 // 10MB

export async function POST(request: NextRequest) {
  let parser: PDFParse | undefined

  try {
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

    parser = new PDFParse({ data: buffer })
    const result = await parser.getText()

    const text = result.text?.trim()

    if (!text) {
      return NextResponse.json(
        { error: 'Could not extract any text from this PDF. It may be a scanned image rather than text-based — try pasting the text manually instead.' },
        { status: 422 }
      )
    }

    return NextResponse.json({ text, fileName: file.name })

  } catch (error: unknown) {
    // TEMP: log the full error server-side so we can see the real cause in
    // Vercel's Logs tab, since pdf-parse errors on serverless can be cryptic
    // (missing native deps, worker setup failures, etc).
    console.error('[parse-pdf] Full error:', error)
    if (error instanceof Error) {
      console.error('[parse-pdf] Stack:', error.stack)
    }

    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: 'Failed to parse PDF: ' + message }, { status: 500 })
  } finally {
    if (parser) {
      await parser.destroy()
    }
  }
}
