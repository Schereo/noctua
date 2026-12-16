// Scrubbing for error reports. Error messages and stacks can carry personal
// data by accident: an address in a "not found" message, a home folder in a
// file path, a server name in a network error, a token in a URL. Everything
// that goes into the error log passes through here first, so the log (and any
// report built from it) holds code locations and error text, not people,
// places or secrets. The rules err on the side of removing too much.

export const MAX_MESSAGE_CHARS = 500
export const MAX_STACK_LINES = 24
export const MAX_LINE_CHARS = 240

// Folders inside the app whose relative paths are useful and say nothing
// about the person: built output, sources in dev, bundled dependencies.
const APP_ROOTS = ['out/', 'src/', 'node_modules/', 'app.asar/']

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const URL_RE = /\b([a-z][a-z0-9+.-]*):\/\/[^\s'"`<>()]+/gi
// Absolute paths: POSIX (/Users/…, /home/…, /var/…, /tmp/…) and Windows (C:\…)
const POSIX_PATH = /(^|[\s('"`=])(\/(?!\/)(?:[^\s'"`()<>:]+\/)*[^\s'"`()<>:]*)/g
const WIN_PATH = /\b[A-Za-z]:\\(?:[^\s'"`()<>\\]+\\)*[^\s'"`()<>\\:]*/g
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g
const IPV6 = /\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}\b/gi
// host.example.org style names (two or more labels, a letter-only TLD). Code
// identifiers such as "foo.bar" are kept unless the last label is a known TLD
// shape (2-24 letters) AND there are at least two dots or a common TLD.
const HOSTNAME =
  /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|de|io|dev|app|eu|uk|ch|at|fr|nl|it|es|info|biz|me|co|cloud|email|mail|local|lan|internal|xyz)\b/gi
// Long opaque runs: hex ids, base64 tokens, JWTs
const TOKEN = /\b[A-Za-z0-9_\-+/=]{32,}\b/g
// Quoted text: often user content ("Subject …", a typed date, a folder name).
// Short identifier-like quotes ('calendar:events:get', "en") are kept.
const QUOTED = /(["'`“„«])([^"'`”“»\n]{1,400})(["'`”“»])/g
const IDENTIFIER = /^[A-Za-z0-9_.:\-/[\]]{1,40}$/

/** The app-relative part of a path inside the app, or null for any other path. */
export function appRelativePath(path: string): string | null {
  const normalized = path.replace(/\\/g, '/')
  let best = -1
  let root = ''
  for (const r of APP_ROOTS) {
    // Last occurrence: …/noctua/node_modules/x/node_modules/y → the innermost
    const i = normalized.lastIndexOf(`/${r}`)
    if (i > best) {
      best = i
      root = r
    }
  }
  if (best < 0) return null
  const rel = normalized.slice(best + 1)
  // Inside app.asar the useful part starts at out/
  if (root === 'app.asar/') {
    const out = rel.indexOf('out/')
    return out >= 0 ? rel.slice(out) : rel
  }
  return rel
}

function scrubUrl(url: string): string {
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)/i.exec(url)
  if (!m) return '<url>'
  const scheme = m[1].toLowerCase()
  const host = m[2]
  const path = m[3] ?? ''
  // App code: file:// pages and the dev server keep their in-app location
  if (scheme === 'file' || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) {
    const rel = appRelativePath(path) ?? (scheme === 'file' ? null : path.replace(/^\//, ''))
    return rel ? `app/${rel}` : '<path>'
  }
  if (scheme === 'node' || scheme === 'electron') return url
  return `${scheme}://<host>`
}

/** Removes personal data and secrets from one line of error text. */
export function scrubText(input: string): string {
  let s = input
  s = s.replace(URL_RE, (u) => scrubUrl(u))
  s = s.replace(EMAIL, '<email>')
  s = s.replace(WIN_PATH, (p) => {
    const rel = appRelativePath(p)
    return rel ? `app/${rel}` : '<path>'
  })
  s = s.replace(POSIX_PATH, (whole, lead: string, p: string) => {
    if (p.length < 2) return whole
    const rel = appRelativePath(p)
    return `${lead}${rel ? `app/${rel}` : '<path>'}`
  })
  s = s.replace(IPV4, '<ip>')
  s = s.replace(IPV6, '<ip>')
  s = s.replace(HOSTNAME, '<host>')
  s = s.replace(TOKEN, (t) => (/[0-9]/.test(t) && /[A-Za-z]/.test(t) ? '<redacted>' : t))
  s = s.replace(QUOTED, (whole, open: string, inner: string, close: string) =>
    IDENTIFIER.test(inner) || inner.startsWith('<') ? whole : `${open}…${close}`
  )
  return s
}

function clip(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

/** Error message: scrubbed, one paragraph, bounded. */
export function scrubMessage(message: string): string {
  return clip(scrubText(message.replace(/\s+/g, ' ').trim()), MAX_MESSAGE_CHARS)
}

/**
 * Stack or component stack: the first line (the message) is dropped since it
 * is stored separately; each frame is scrubbed and the list is bounded.
 */
export function scrubStack(stack: string | null | undefined, dropFirst = false): string | null {
  if (!stack) return null
  const lines = stack
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const frames = dropFirst && lines.length && !/^at\s/.test(lines[0]) ? lines.slice(1) : lines
  if (!frames.length) return null
  const kept = frames.slice(0, MAX_STACK_LINES).map((l) => clip(scrubText(l), MAX_LINE_CHARS))
  if (frames.length > MAX_STACK_LINES) kept.push(`… ${frames.length - MAX_STACK_LINES} more`)
  return kept.join('\n')
}

/** Error class names are code, but a thrown string could be anything. */
export function scrubName(name: unknown): string {
  return typeof name === 'string' && /^[A-Za-z_$][\w$]{0,60}$/.test(name) ? name : 'Error'
}
