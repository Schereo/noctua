import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { ERROR_LOG_FILE, ErrorLog, MAX_ERROR_ENTRIES } from '@main/diagnostics/error-log'
import { appRelativePath, scrubMessage, scrubStack, scrubText } from '@main/diagnostics/scrub'
import {
  errorReportTitle,
  formatErrorReport,
  ISSUE_URL_MAX,
  reportOpenUrl,
  type ErrorLogEntry
} from '@shared/error-log'

describe('scrubText', () => {
  it('removes addresses, home paths, hosts, IPs and tokens', () => {
    const out = scrubText(
      'Login for anna.berg@example.org at imap.mail-host.de (10.0.0.12) failed, see /Users/anna/Library/Logs/x.log token=ab12cd34ef56ab12cd34ef56ab12cd34ef56'
    )
    expect(out).not.toMatch(/anna|example\.org|mail-host|10\.0\.0\.12|ab12cd34/)
    expect(out).toContain('<email>')
    expect(out).toContain('<host>')
    expect(out).toContain('<ip>')
    expect(out).toContain('<path>')
    expect(out).toContain('<redacted>')
  })

  it('keeps app-relative code locations in stacks', () => {
    expect(
      scrubText(
        'at getEvent (/Users/nils/Projects/code-projects/noctua/out/main/index.js:19631:11)'
      )
    ).toBe('at getEvent (app/out/main/index.js:19631:11)')
    expect(
      scrubText(
        'at x (file:///Applications/Noctua.app/Contents/Resources/app.asar/out/renderer/assets/index-abc.js:1:2)'
      )
    ).toBe('at x (app/out/renderer/assets/index-abc.js:1:2)')
    expect(scrubText('at EditorForm (http://localhost:5173/src/features/x.tsx:12:3)')).toBe(
      'at EditorForm (app/src/features/x.tsx:12:3)'
    )
    expect(scrubText('C:\\Users\\Anna\\AppData\\x.txt')).toBe('<path>')
  })

  it('replaces quoted free text but keeps identifiers', () => {
    expect(scrubText(`Folder "Steuern 2026 Privat" missing`)).toBe('Folder "…" missing')
    expect(scrubText(`Handler for 'calendar:events:get' failed`)).toBe(
      `Handler for 'calendar:events:get' failed`
    )
  })

  it('leaves remote URLs with only scheme and placeholder host', () => {
    expect(scrubText('GET https://caldav.example.com/cal/anna/?token=1 failed')).toBe(
      'GET https://<host> failed'
    )
  })

  it('finds the innermost app root', () => {
    expect(appRelativePath('/home/u/noctua/node_modules/a/node_modules/b/i.js')).toBe(
      'node_modules/b/i.js'
    )
    expect(appRelativePath('/etc/passwd')).toBeNull()
  })

  it('bounds messages and stacks', () => {
    expect(scrubMessage('x'.repeat(5000)).length).toBeLessThanOrEqual(500)
    const stack = ['Error: boom', ...Array.from({ length: 60 }, (_, i) => `at f${i} (x.js:1:1)`)]
    const out = scrubStack(stack.join('\n'), true)!.split('\n')
    expect(out[0]).toBe('at f0 (x.js:1:1)')
    expect(out).toHaveLength(25)
    expect(out.at(-1)).toBe('… 36 more')
  })
})

describe('ErrorLog', () => {
  let dir: string
  let now = 1_000
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'noctua-errors-'))
    now = 1_000
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  const make = (): ErrorLog => {
    const log = new ErrorLog(() => now)
    log.init({ dir, appVersion: '1.2.3' })
    return log
  }

  it('merges repeats of the same error and counts them', () => {
    const log = make()
    const err = new RangeError('Invalid time value')
    log.recordError('renderer', 'boundary', err)
    now = 2_000
    log.recordError('renderer', 'boundary', err)
    const [entry] = log.list()
    expect(log.size).toBe(1)
    expect(entry).toMatchObject({
      name: 'RangeError',
      message: 'Invalid time value',
      count: 2,
      firstAt: 1_000,
      lastAt: 2_000,
      appVersion: '1.2.3'
    })
  })

  it('scrubs what it stores', () => {
    const log = make()
    log.record({
      source: 'ipc',
      where: 'mail:send (handler)',
      name: 'Error',
      message: 'Rejected for bob@example.com',
      stack: 'Error: x\n    at send (/home/bob/noctua/out/main/index.js:1:1)'
    })
    const [entry] = log.list()
    expect(entry.message).toBe('Rejected for <email>')
    expect(entry.stack).toBe('at send (app/out/main/index.js:1:1)')
  })

  it('summarizes zod errors without the rejected values', () => {
    const log = make()
    const result = z.object({ subject: z.number() }).safeParse({ subject: 'Secret plans' })
    log.recordError('ipc', 'x (input)', result.error)
    expect(log.list()[0].message).toBe('subject: invalid_type')
  })

  it('keeps only the newest entries', () => {
    const log = make()
    for (let i = 0; i < MAX_ERROR_ENTRIES + 5; i++) {
      now = i
      log.record({ source: 'main', where: 'test', name: 'Error', message: `boom ${i}` })
    }
    expect(log.size).toBe(MAX_ERROR_ENTRIES)
    expect(log.list()[0].message).toBe(`boom ${MAX_ERROR_ENTRIES + 4}`)
  })

  it('persists privately and reloads, keeping errors from before init', () => {
    const log = make()
    log.record({ source: 'main', where: 'test', name: 'Error', message: 'saved' })
    log.persist()
    const file = join(dir, ERROR_LOG_FILE)
    expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(readFileSync(file, 'utf8')).toContain('saved')

    const next = new ErrorLog(() => now)
    next.record({ source: 'main', where: 'test', name: 'Error', message: 'early' })
    next.init({ dir, appVersion: '1.2.4' })
    expect(
      next
        .list()
        .map((e) => e.message)
        .sort()
    ).toEqual(['early', 'saved'])
  })

  it('clear removes memory and file', () => {
    const log = make()
    log.record({ source: 'main', where: 'test', name: 'Error', message: 'gone' })
    log.persist()
    log.clear()
    expect(log.size).toBe(0)
    expect(() => statSync(join(dir, ERROR_LOG_FILE))).toThrow()
  })

  it('never throws on odd input', () => {
    const log = make()
    expect(() => log.recordError('renderer', 'error', undefined)).not.toThrow()
    expect(() => log.recordError('renderer', 'error', { weird: true })).not.toThrow()
    expect(log.list()[0].name).toBe('Error')
  })
})

describe('problem report', () => {
  const env = {
    appVersion: '0.101.0',
    electron: '39.0.0',
    platform: 'darwin',
    arch: 'arm64',
    osRelease: '25.1.0',
    packaged: true
  }
  const entry = (over: Partial<ErrorLogEntry> = {}): ErrorLogEntry => ({
    fingerprint: 'f1',
    source: 'renderer',
    where: 'boundary',
    name: 'RangeError',
    message: 'Invalid time value',
    stack: 'at toISOString (app/out/renderer/index.js:1:1)',
    componentStack: 'at EditorForm',
    appVersion: '0.101.0',
    firstAt: Date.UTC(2026, 11, 16, 19, 0),
    lastAt: Date.UTC(2026, 11, 16, 19, 10),
    count: 2,
    ...over
  })

  it('formats description, environment and newest errors', () => {
    const text = formatErrorReport(
      [entry(), entry({ fingerprint: 'f0', message: 'older', lastAt: 0 })],
      env,
      'Changed the date'
    )
    expect(text).toContain('Changed the date')
    expect(text).toContain('Noctua 0.101.0 · darwin 25.1.0 arm64 · Electron 39.0.0')
    expect(text.indexOf('Invalid time value')).toBeLessThan(text.indexOf('older'))
    expect(text).toContain('2× since 2026-12-16 19:00 UTC')
    expect(text).toContain('Components:\nat EditorForm')
    expect(errorReportTitle([entry()])).toBe('RangeError: Invalid time value')
    expect(errorReportTitle([])).toBe('Problem report')
  })

  it('builds a prefilled GitHub issue link that fits', () => {
    const target = { kind: 'github' as const, url: 'https://github.com/o/r/issues/new' }
    const short = reportOpenUrl(target, 'T', 'body text')!
    expect(short).toBe('https://github.com/o/r/issues/new?title=T&body=body%20text')
    const long = reportOpenUrl(target, 'T', 'x'.repeat(20_000))!
    expect(long.length).toBeLessThanOrEqual(ISSUE_URL_MAX)
    expect(decodeURIComponent(long)).toContain('full report is on your clipboard')
  })

  it('uses only the organization support link, or nothing', () => {
    expect(reportOpenUrl({ kind: 'support', url: 'https://help.example.com' }, 'T', 'B')).toBe(
      'https://help.example.com'
    )
    expect(reportOpenUrl({ kind: 'support', url: 'mailto:it@example.com' }, 'T', 'B')).toBe(
      'mailto:it@example.com?subject=T&body=B'
    )
    expect(reportOpenUrl({ kind: 'none' }, 'T', 'B')).toBeNull()
  })
})
