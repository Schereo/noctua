import DOMPurify from 'dompurify'
import { textToComposerHtml } from './composer-state'

export function sanitizeComposerHtml(html: string): string {
  return String(
    DOMPurify.sanitize(html, {
      ALLOWED_TAGS: ['div', 'p', 'br', 'b', 'strong', 'i', 'em', 'u', 'a', 'span', 'font'],
      ALLOWED_ATTR: ['href', 'target', 'rel', 'size', 'style']
    })
  )
}

/**
 * HTML alternative for sending. If real editor HTML is missing (or it is only
 * raw text without line tags), the plain text is converted into <div> blocks —
 * otherwise the line breaks collapse in HTML clients and the Sent view.
 */
export function composerHtmlForSend(html: string, text: string): string {
  const trimmed = html.trim()
  if (/<(div|p|br)\b/i.test(trimmed)) return sanitizeComposerHtml(html)
  // A single line typed into the editor has no block tags, but may still carry
  // formatting (bold, italic, a link). Keep it and give each line its own block.
  if (/<(b|strong|i|em|u|a|span|font)\b/i.test(trimmed)) {
    return sanitizeComposerHtml(
      trimmed
        .split('\n')
        .map((line) => (line ? `<div>${line}</div>` : '<div><br></div>'))
        .join('')
    )
  }
  return sanitizeComposerHtml(textToComposerHtml(text))
}
