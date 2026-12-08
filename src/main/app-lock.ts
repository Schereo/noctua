import { powerMonitor, systemPreferences } from 'electron'
import type { PushChannel, PushPayload } from '@shared/ipc-contract'
import { getSetting, setSetting } from './db'

/**
 * App lock (Touch ID). Off by default. When on, Noctua locks at start, when
 * the Mac's screen locks or it goes to sleep, and after a few minutes without
 * use. While locked the renderer shows only the lock screen and the main
 * process refuses every IPC call except the few the lock screen needs, so a
 * locked window cannot be used to read mail.
 */

export const APP_LOCK_KEY = 'security.appLock'
export const APP_LOCK_MINUTES_KEY = 'security.appLockMinutes'
export const APP_LOCK_MINUTE_CHOICES = [0, 1, 5, 15, 60] as const
const DEFAULT_MINUTES = 5
const IDLE_POLL_MS = 30_000

type UnlockResult = { ok: boolean; error?: 'unavailable' | 'failed' }

type PushFn = <C extends PushChannel>(channel: C, payload: PushPayload<C>) => void

export function appLockEnabled(): boolean {
  return getSetting(APP_LOCK_KEY) === '1'
}

/** Minutes without use before locking; 0 = only at start, screen lock and sleep. */
export function appLockMinutes(): number {
  const n = Number(getSetting(APP_LOCK_MINUTES_KEY) ?? DEFAULT_MINUTES)
  return (APP_LOCK_MINUTE_CHOICES as readonly number[]).includes(n) ? n : DEFAULT_MINUTES
}

export function touchIdAvailable(): boolean {
  try {
    // macOS only: elsewhere the method does not exist and this throws
    return systemPreferences.canPromptTouchID()
  } catch {
    return false
  }
}

/**
 * Should an idle or backgrounded app lock now? `idleMs` is the longer of the
 * system idle time and how long the window has been in the background.
 */
export function shouldLockAfter(idleMs: number, minutes: number): boolean {
  return minutes > 0 && idleMs >= minutes * 60_000
}

/** IPC the lock screen may use while locked; everything else is refused. */
export function allowedWhileLocked(channel: string, input: unknown): boolean {
  if (channel === 'appLock:status' || channel === 'appLock:unlock') return true
  // Language and theme of the lock screen itself
  if (channel === 'settings:get') {
    const key = (input as { key?: unknown } | null)?.key
    return typeof key === 'string' && key.startsWith('ui.')
  }
  if (channel === 'settings:getMany') {
    const keys = (input as { keys?: unknown } | null)?.keys
    return Array.isArray(keys) && keys.every((k) => typeof k === 'string' && k.startsWith('ui.'))
  }
  return false
}

class AppLock {
  private locked = false
  private push: PushFn = () => {}
  private backgroundSince: number | null = null
  private timer: NodeJS.Timeout | null = null
  private unlocking: Promise<UnlockResult> | null = null

  init(push: PushFn): void {
    this.push = push
    // Locked from the first frame on: the window never shows mail first
    this.locked = appLockEnabled()
    powerMonitor.on('lock-screen', () => this.lock())
    powerMonitor.on('suspend', () => this.lock())
    this.timer = setInterval(() => this.checkIdle(), IDLE_POLL_MS)
    this.timer.unref?.()
  }

  isLocked(): boolean {
    return this.locked
  }

  lock(): void {
    if (this.locked || !appLockEnabled()) return
    this.locked = true
    this.push('appLock:changed', { locked: true })
  }

  /** Window focus changes: time in the background counts as idle. */
  windowFocusChanged(focused: boolean): void {
    if (!focused) {
      this.backgroundSince ??= Date.now()
      return
    }
    const since = this.backgroundSince
    this.backgroundSince = null
    if (since !== null && shouldLockAfter(Date.now() - since, appLockMinutes())) this.lock()
  }

  private checkIdle(): void {
    if (this.locked || !appLockEnabled()) return
    let idleMs: number
    try {
      idleMs = powerMonitor.getSystemIdleTime() * 1000
    } catch {
      idleMs = 0
    }
    if (this.backgroundSince !== null) idleMs = Math.max(idleMs, Date.now() - this.backgroundSince)
    if (shouldLockAfter(idleMs, appLockMinutes())) this.lock()
  }

  async unlock(reason: string): Promise<UnlockResult> {
    if (!this.locked) return { ok: true }
    // One prompt at a time (double click, key repeat)
    this.unlocking ??= this.prompt(reason).finally(() => {
      this.unlocking = null
    })
    return this.unlocking
  }

  private async prompt(reason: string): Promise<UnlockResult> {
    if (!touchIdAvailable()) return { ok: false, error: 'unavailable' }
    try {
      await systemPreferences.promptTouchID(reason)
    } catch {
      return { ok: false, error: 'failed' }
    }
    this.locked = false
    this.backgroundSince = null
    this.push('appLock:changed', { locked: false })
    return { ok: true }
  }

  /** Settings: switching the lock on needs Touch ID on this Mac. */
  configure(opts: { enabled?: boolean; minutes?: number }): { ok: boolean; error?: string } {
    if (opts.enabled === true && !touchIdAvailable()) return { ok: false, error: 'unavailable' }
    if (opts.minutes !== undefined) {
      if (!(APP_LOCK_MINUTE_CHOICES as readonly number[]).includes(opts.minutes)) {
        return { ok: false, error: 'minutes' }
      }
      setSetting(APP_LOCK_MINUTES_KEY, String(opts.minutes))
    }
    if (opts.enabled !== undefined) setSetting(APP_LOCK_KEY, opts.enabled ? '1' : '0')
    return { ok: true }
  }

  status(): { enabled: boolean; available: boolean; locked: boolean; minutes: number } {
    return {
      enabled: appLockEnabled(),
      available: touchIdAvailable(),
      locked: this.locked,
      minutes: appLockMinutes()
    }
  }

  /** Tests only */
  resetForTests(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.locked = false
    this.backgroundSince = null
    this.unlocking = null
  }
}

export const appLock = new AppLock()
