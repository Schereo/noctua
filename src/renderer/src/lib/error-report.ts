import type { RendererErrorInput } from '@shared/error-log'
import { invoke } from './ipc'

// One place every renderer error goes to: error boundaries (a part of the
// window stopped rendering) and the window's own error and unhandled-rejection
// events. Each one goes to the local error log in main, which scrubs it and
// keeps it on this device (Settings → Diagnostics, "Report a problem").

type Kind = RendererErrorInput['kind']

// A render loop can throw hundreds of times a second; main merges repeats,
// but there is no point sending them all.
const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 30
let windowStart = 0
let sentInWindow = 0
// The same error object can reach both a boundary and a window event
const seen = new WeakSet<object>()

function allow(now: number): boolean {
  if (now - windowStart > WINDOW_MS) {
    windowStart = now
    sentInWindow = 0
  }
  return ++sentInWindow <= MAX_PER_WINDOW
}

function toInput(error: unknown, kind: Kind, componentStack: string | null): RendererErrorInput {
  const e = error instanceof Error ? error : null
  const clip = (s: string | null | undefined, max: number): string | null =>
    s ? s.slice(0, max) : null
  return {
    kind,
    name: (e?.name ?? 'Error').slice(0, 200),
    message: (e ? e.message : String(error)).slice(0, 4000),
    stack: clip(e?.stack, 20_000),
    componentStack: clip(componentStack, 20_000)
  }
}

/** Reports an error the renderer caught; never throws. */
export function reportRendererError(
  error: unknown,
  componentStack?: string | null,
  kind: Kind = componentStack !== undefined ? 'boundary' : 'error'
): void {
  try {
    console.error('[renderer:crash]', error, componentStack ?? '')
    if (typeof error === 'object' && error !== null) {
      if (seen.has(error)) return
      seen.add(error)
    }
    if (!allow(Date.now())) return
    void invoke('errors:report', toInput(error, kind, componentStack ?? null)).catch(() => {
      // Main unreachable (window closing): the console line above is all we have
    })
  } catch {
    // Reporting must never be the next crash
  }
}

let installed = false

/** Window-wide handlers for errors outside React rendering (event handlers, promises). */
export function installGlobalErrorHandlers(target: Window = window): void {
  if (installed) return
  installed = true
  target.addEventListener('error', (e) => {
    // Resource load failures carry neither an error nor a message
    if (e.error === undefined && !e.message) return
    reportRendererError(e.error ?? e.message, undefined, 'error')
  })
  target.addEventListener('unhandledrejection', (e) =>
    reportRendererError(e.reason, undefined, 'rejection')
  )
}

/** Test hook: forget the rate limit. */
export function resetErrorReportLimit(): void {
  windowStart = 0
  sentInWindow = 0
}
