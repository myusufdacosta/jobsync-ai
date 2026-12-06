// Browser-only helpers to download a tailored CV as Word or print it to PDF.
import type { TailoredCv } from '@/lib/analysis'
import { escapeHtml, fileSafe, saveBlob } from '@/lib/cover-letter-export'

export async function downloadCvDocx(cv: TailoredCv, name: string) {
  // Loaded on demand so the Word library isn't in every page's bundle.
  const { AlignmentType, BorderStyle, Document, Packer, Paragraph, TextRun } = await import('docx')
  const font = 'Calibri'

  const children: InstanceType<typeof Paragraph>[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: cv.name, bold: true, size: 36, font })],
    }),
  ]
  if (cv.contact_line) {
    children.push(new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [new TextRun({ text: cv.contact_line, size: 20, font, color: '555555' })],
    }))
  }
  if (cv.summary) {
    children.push(new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: cv.summary, size: 22, font })] }))
  }

  for (const section of cv.sections) {
    children.push(new Paragraph({
      spacing: { before: 240, after: 120 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '999999', space: 2 } },
      children: [new TextRun({ text: section.title.toUpperCase(), bold: true, size: 22, font })],
    }))
    for (const entry of section.entries) {
      if (entry.heading) {
        children.push(new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: entry.heading, bold: true, size: 22, font })] }))
      }
      if (entry.subheading) {
        children.push(new Paragraph({ children: [new TextRun({ text: entry.subheading, italics: true, size: 20, font, color: '555555' })] }))
      }
      for (const bullet of entry.bullets) {
        children.push(new Paragraph({ bullet: { level: 0 }, children: [new TextRun({ text: bullet, size: 22, font })] }))
      }
    }
  }

  const doc = new Document({
    sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } }, children }],
  })
  saveBlob(await Packer.toBlob(doc), `${fileSafe(name)}.docx`)
}

// Opens a clean page with just the CV and the browser's print dialog,
// where "Save as PDF" is one of the destinations.
export function printCv(cv: TailoredCv, title: string) {
  const win = window.open('', '_blank', 'width=800,height=900')
  if (!win) return false
  const e = escapeHtml
  const sections = cv.sections.map((s) => `
    <h2>${e(s.title)}</h2>
    ${s.entries.map((entry) => `
      ${entry.heading ? `<h3>${e(entry.heading)}</h3>` : ''}
      ${entry.subheading ? `<p class="sub">${e(entry.subheading)}</p>` : ''}
      ${entry.bullets.length ? `<ul>${entry.bullets.map((b) => `<li>${e(b)}</li>`).join('')}</ul>` : ''}
    `).join('')}`).join('')

  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${e(title)}</title>
<style>
  @page { margin: 1.8cm; }
  body { font-family: Calibri, Arial, sans-serif; font-size: 10.5pt; line-height: 1.4; color: #111; }
  h1 { text-align: center; font-size: 20pt; margin: 0; }
  .contact { text-align: center; color: #555; margin: 4px 0 14px; }
  h2 { font-size: 11pt; text-transform: uppercase; letter-spacing: .05em; border-bottom: 1px solid #999; padding-bottom: 2px; margin: 16px 0 6px; }
  h3 { font-size: 10.5pt; margin: 8px 0 0; }
  .sub { color: #555; font-style: italic; margin: 0 0 2px; }
  ul { margin: 2px 0 6px; padding-left: 18px; }
</style></head><body>
<h1>${e(cv.name)}</h1>
${cv.contact_line ? `<p class="contact">${e(cv.contact_line)}</p>` : ''}
${cv.summary ? `<p>${e(cv.summary)}</p>` : ''}
${sections}
</body></html>`)
  win.document.close()
  win.focus()
  win.print()
  return true
}
