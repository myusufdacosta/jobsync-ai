// Browser-only helpers to download a cover letter as Word or print it to PDF.

export function fileSafe(name: string) {
  return name.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'cover-letter'
}

export async function downloadDocx(letter: string, name: string) {
  // Loaded on demand so the Word library isn't in every page's bundle.
  const { Document, Packer, Paragraph, TextRun } = await import('docx')
  const paragraphs = letter
    .split(/\n{2,}/)
    .map((block) =>
      new Paragraph({
        spacing: { after: 200 },
        children: block.split('\n').map((line, i) =>
          new TextRun({ text: line, break: i > 0 ? 1 : 0, font: 'Calibri', size: 22 })
        ),
      })
    )
  const doc = new Document({ sections: [{ children: paragraphs }] })
  saveBlob(await Packer.toBlob(doc), `${fileSafe(name)}.docx`)
}

export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Opens a clean page with just the letter and the browser's print dialog,
// where "Save as PDF" is one of the destinations.
export function printLetter(letter: string, title: string) {
  const win = window.open('', '_blank', 'width=800,height=900')
  if (!win) return false
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  @page { margin: 2.5cm; }
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #111; white-space: pre-wrap; }
</style></head><body>${escapeHtml(letter)}</body></html>`)
  win.document.close()
  win.focus()
  win.print()
  return true
}
