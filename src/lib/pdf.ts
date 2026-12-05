// unpdf ships a serverless build of Mozilla's PDF.js: maintained, no canvas
// or native dependencies, and no self-test code that breaks Turbopack builds.
import { extractText, getDocumentProxy } from 'unpdf'

export const MAX_PDF_PAGES = 20 // a CV is a few pages; refuse huge documents up front
const PARSE_TIMEOUT_MS = 20_000

export class TooManyPagesError extends Error {}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('PDF parsing timed out')), ms)
    promise.then(
      (value) => { clearTimeout(timer); resolve(value) },
      (error) => { clearTimeout(timer); reject(error) }
    )
  })
}

async function extract(data: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(data)
  try {
    if (pdf.numPages > MAX_PDF_PAGES) throw new TooManyPagesError()
    const { text } = await extractText(pdf, { mergePages: true })
    return text.trim()
  } finally {
    // Free the document's memory; the loading task owns its lifetime.
    await pdf.loadingTask.destroy()
  }
}

// Returns the PDF's text ('' for scanned/image-only PDFs). Throws
// TooManyPagesError for long documents, or an Error if parsing fails or
// takes too long (serverless PDF.js runs on the event loop, not a worker).
export function extractPdfText(data: Uint8Array): Promise<string> {
  return withTimeout(extract(data), PARSE_TIMEOUT_MS)
}
