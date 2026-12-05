import { describe, it, expect } from 'vitest'
import { extractPdfText, TooManyPagesError, MAX_PDF_PAGES } from './pdf'

// Builds a small valid PDF with one line of Helvetica text per page.
function makePdf(pages: string[]): Uint8Array {
  const objects: string[] = []
  const pageCount = pages.length
  // 1: catalog, 2: pages, 3: font, then per page: page object + content stream
  const pageIds = pages.map((_, i) => 4 + i * 2)
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>`
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  pages.forEach((line, i) => {
    const pageId = pageIds[i]
    const stream = `BT /F1 12 Tf 72 720 Td (${line}) Tj ET`
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageId + 1} 0 R >>`
    objects[pageId + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  })

  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = out.length
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`
  }
  const xref = out.length
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
  for (let id = 1; id < objects.length; id++) out += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return new TextEncoder().encode(out)
}

describe('extractPdfText', () => {
  it('extracts text from every page', async () => {
    const text = await extractPdfText(makePdf(['Jane Doe Senior Developer', 'Skills React Node']))
    expect(text).toContain('Jane Doe Senior Developer')
    expect(text).toContain('Skills React Node')
  })

  it('returns an empty string for a PDF with no text', async () => {
    expect(await extractPdfText(makePdf([' ']))).toBe('')
  })

  it('refuses documents over the page limit', async () => {
    const pages = Array.from({ length: MAX_PDF_PAGES + 1 }, (_, i) => `Page ${i + 1}`)
    await expect(extractPdfText(makePdf(pages))).rejects.toBeInstanceOf(TooManyPagesError)
  })

  it('rejects data that is not a PDF', async () => {
    await expect(extractPdfText(new TextEncoder().encode('not a pdf'))).rejects.toThrow()
  })
})
