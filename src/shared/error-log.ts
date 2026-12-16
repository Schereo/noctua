import { z } from 'zod'

// Local error log: what the main process keeps (scrubbed, bounded, on this
// device only) and what "Report a problem" turns into text the user reviews
// before sharing it anywhere.

export const ERROR_SOURCES = ['renderer', 'main', 'ipc', 'process'] as const
export type ErrorSource = (typeof ERROR_SOURCES)[number]

export const RENDERER_ERROR_KINDS = ['boundary', 'error', 'rejection'] as const

/** What the renderer sends: raw, scrubbed again in main (the renderer is not trusted). */
export const rendererErrorInputSchema = z.object({
  kind: z.enum(RENDERER_ERROR_KINDS),
  name: z.string().max(200),
  message: z.string().max(4000),
  stack: z.string().max(20_000).nullable(),
  componentStack: z.string().max(20_000).nullable()
})
export type RendererErrorInput = z.infer<typeof rendererErrorInputSchema>

export const errorLogEntrySchema = z.object({
  /** Same error (source, name, message, first frame) = same fingerprint */
  fingerprint: z.string(),
  source: z.enum(ERROR_SOURCES),
  /** boundary / error / rejection, the IPC channel, or the process type */
  where: z.string(),
  name: z.string(),
  message: z.string(),
  stack: z.string().nullable(),
  componentStack: z.string().nullable(),
  appVersion: z.string(),
  firstAt: z.number(),
  lastAt: z.number(),
  count: z.number().int().positive()
})
export type ErrorLogEntry = z.infer<typeof errorLogEntrySchema>

export const errorReportEnvSchema = z.object({
  appVersion: z.string(),
  electron: z.string().nullable(),
  platform: z.string(),
  arch: z.string(),
  osRelease: z.string(),
  packaged: z.boolean()
})
export type ErrorReportEnv = z.infer<typeof errorReportEnvSchema>

/** Where a report can go: the upstream issue tracker, an organization's support link, or nowhere. */
export const reportTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('github'), url: z.string() }),
  z.object({ kind: z.literal('support'), url: z.string() }),
  z.object({ kind: z.literal('none') })
])
export type ReportTarget = z.infer<typeof reportTargetSchema>

/** Entries that go into one report: the newest few, so it stays readable. */
export const REPORT_MAX_ENTRIES = 8

function stamp(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
}

/**
 * The report as Markdown (it renders on GitHub and reads fine as plain text).
 * English, because it is read by developers, whatever the UI language.
 */
export function formatErrorReport(
  entries: readonly ErrorLogEntry[],
  env: ErrorReportEnv,
  description: string
): string {
  const lines: string[] = []
  lines.push('### What happened', '', description.trim() || '_(no description)_', '')
  lines.push(
    '### Environment',
    '',
    `Noctua ${env.appVersion}${env.packaged ? '' : ' (dev)'} · ${env.platform} ${env.osRelease} ${env.arch}` +
      (env.electron ? ` · Electron ${env.electron}` : ''),
    ''
  )
  const newest = [...entries].sort((a, b) => b.lastAt - a.lastAt).slice(0, REPORT_MAX_ENTRIES)
  lines.push(`### Recent errors (${newest.length} of ${entries.length}, newest first)`, '')
  if (!newest.length) lines.push('_No errors recorded._', '')
  for (const e of newest) {
    const times = e.count > 1 ? ` · ${e.count}× since ${stamp(e.firstAt)}` : ''
    lines.push(`**${e.name}: ${e.message}**`, '')
    lines.push(`${e.source} · ${e.where} · ${stamp(e.lastAt)}${times} · v${e.appVersion}`, '')
    const detail = [e.stack, e.componentStack ? `Components:\n${e.componentStack}` : null]
      .filter(Boolean)
      .join('\n')
    if (detail) lines.push('```', detail, '```', '')
  }
  lines.push('_Scrubbed on the device: no addresses, paths, host names or message content._')
  return lines.join('\n')
}

/** Short title for an issue: the newest error, or a neutral placeholder. */
export function errorReportTitle(entries: readonly ErrorLogEntry[]): string {
  const newest = [...entries].sort((a, b) => b.lastAt - a.lastAt)[0]
  if (!newest) return 'Problem report'
  const t = `${newest.name}: ${newest.message}`
  return t.length > 120 ? `${t.slice(0, 119)}…` : t
}

// GitHub rejects very long new-issue URLs (~8 KB). The body in the URL is cut
// to fit; the full report is on the clipboard by then.
export const ISSUE_URL_MAX = 7000

const CUT_NOTE =
  '_(Report shortened to fit the link. The full report is on your clipboard: paste it here.)_'

/** The address that opens the report target with the report filled in, or null. */
export function reportOpenUrl(target: ReportTarget, title: string, body: string): string | null {
  switch (target.kind) {
    case 'github':
      return prefilledUrl(target.url, { title, body })
    case 'support':
      // A mail address gets subject and body; a web page just opens (the
      // report is on the clipboard to paste)
      return target.url.startsWith('mailto:')
        ? prefilledUrl(target.url, { subject: title, body })
        : target.url
    case 'none':
      return null
  }
}

function prefilledUrl(base: string, params: { body: string } & Record<string, string>): string {
  const sep = base.includes('?') ? '&' : '?'
  // mailto wants %20 for spaces; GitHub reads both
  const build = (b: string): string =>
    `${base}${sep}${new URLSearchParams({ ...params, body: b }).toString().replace(/\+/g, '%20')}`
  const body = params.body
  let url = build(body)
  if (url.length <= ISSUE_URL_MAX) return url
  let keep = body.length
  while (keep > 0 && url.length > ISSUE_URL_MAX) {
    keep = Math.floor(keep * 0.8)
    url = build(`${body.slice(0, keep)}\n\n${CUT_NOTE}`)
  }
  return url
}
