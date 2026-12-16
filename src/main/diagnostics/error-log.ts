import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { z, ZodError } from 'zod'
import { errorLogEntrySchema, type ErrorLogEntry, type ErrorSource } from '@shared/error-log'
import { scrubMessage, scrubName, scrubStack } from './scrub'

// Local error log: every crash and unexpected failure the app notices, from
// the window (error boundaries, uncaught errors), the IPC layer and the main
// process. Always on, because it is the only record a person has when the
// window goes blank; bounded, scrubbed, and never sent anywhere. The user
// sees it, copies it or deletes it under Settings → Diagnostics and via
// "Report a problem".

export const ERROR_LOG_FILE = 'errors.json'
export const MAX_ERROR_ENTRIES = 200
const PERSIST_DELAY_MS = 1000

const fileSchema = z.object({
  format: z.literal('noctua-errors/1'),
  entries: z.array(errorLogEntrySchema)
})

export interface ErrorRecordInput {
  source: ErrorSource
  where: string
  name: unknown
  message: string
  stack?: string | null
  componentStack?: string | null
}

export class ErrorLog {
  private entries = new Map<string, ErrorLogEntry>()
  private dir: string | null = null
  private appVersion = 'unknown'
  private timer: NodeJS.Timeout | null = null
  private now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  /** Loads earlier sessions' entries; errors recorded before this are kept. */
  init(opts: { dir: string; appVersion: string }): void {
    this.dir = opts.dir
    this.appVersion = opts.appVersion
    try {
      const raw = JSON.parse(readFileSync(join(opts.dir, ERROR_LOG_FILE), 'utf8')) as unknown
      const parsed = fileSchema.safeParse(raw)
      if (parsed.success) {
        const early = this.entries
        this.entries = new Map(parsed.data.entries.map((e) => [e.fingerprint, e]))
        for (const e of early.values()) this.merge({ ...e, appVersion: this.appVersion })
        this.trim()
      }
    } catch {
      // No file yet, or unreadable: start empty
    }
    if (this.entries.size) this.schedulePersist()
  }

  record(input: ErrorRecordInput): void {
    try {
      const name = scrubName(input.name)
      const message = scrubMessage(input.message || name)
      const stack = scrubStack(input.stack, true)
      const componentStack = scrubStack(input.componentStack)
      const firstFrame = stack?.split('\n')[0] ?? componentStack?.split('\n')[0] ?? ''
      const fingerprint = createHash('sha256')
        .update([input.source, input.where, name, message, firstFrame].join('\u0000'))
        .digest('hex')
        .slice(0, 16)
      const at = this.now()
      this.merge({
        fingerprint,
        source: input.source,
        where: scrubMessage(input.where).slice(0, 80),
        name,
        message,
        stack,
        componentStack,
        appVersion: this.appVersion,
        firstAt: at,
        lastAt: at,
        count: 1
      })
      this.trim()
      this.schedulePersist()
    } catch {
      // The error log must never become the next crash
    }
  }

  /** Records an unknown thrown value. */
  recordError(source: ErrorSource, where: string, error: unknown): void {
    const e = error instanceof Error ? error : null
    this.record({
      source,
      where,
      name: e?.name ?? 'Error',
      message:
        // Zod messages can quote the rejected value; the path and code are enough
        error instanceof ZodError
          ? error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.code}`).join('; ')
          : e
            ? e.message
            : String(error),
      stack: e?.stack ?? null
    })
  }

  list(): ErrorLogEntry[] {
    return [...this.entries.values()].sort((a, b) => b.lastAt - a.lastAt)
  }

  get size(): number {
    return this.entries.size
  }

  clear(): void {
    this.entries.clear()
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (this.dir) rmSync(join(this.dir, ERROR_LOG_FILE), { force: true })
  }

  /** Writes now (also used on quit). */
  persist(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!this.dir) return
    try {
      mkdirSync(this.dir, { recursive: true })
      const data: z.infer<typeof fileSchema> = { format: 'noctua-errors/1', entries: this.list() }
      writeFileSync(join(this.dir, ERROR_LOG_FILE), JSON.stringify(data), { mode: 0o600 })
    } catch {
      // Disk full or read-only: the in-memory log still works
    }
  }

  private merge(entry: ErrorLogEntry): void {
    const prev = this.entries.get(entry.fingerprint)
    if (prev) {
      // Re-insert so Map order follows the latest occurrence
      this.entries.delete(entry.fingerprint)
      this.entries.set(entry.fingerprint, {
        ...entry,
        firstAt: Math.min(prev.firstAt, entry.firstAt),
        lastAt: Math.max(prev.lastAt, entry.lastAt),
        count: prev.count + entry.count
      })
    } else {
      this.entries.set(entry.fingerprint, entry)
    }
  }

  private trim(): void {
    if (this.entries.size <= MAX_ERROR_ENTRIES) return
    for (const e of this.list().slice(MAX_ERROR_ENTRIES)) this.entries.delete(e.fingerprint)
  }

  private schedulePersist(): void {
    if (!this.dir || this.timer) return
    this.timer = setTimeout(() => this.persist(), PERSIST_DELAY_MS)
    this.timer.unref?.()
  }
}

export const errorLog = new ErrorLog()
