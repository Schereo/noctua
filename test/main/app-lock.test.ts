import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'

const touch = vi.hoisted(() => ({ available: true, succeed: true, prompts: 0 }))
const power = vi.hoisted(() => ({ handlers: new Map<string, () => void>(), idleSeconds: 0 }))

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp', on: vi.fn() },
  powerMonitor: {
    on: (event: string, fn: () => void) => power.handlers.set(event, fn),
    getSystemIdleTime: () => power.idleSeconds
  },
  systemPreferences: {
    canPromptTouchID: () => touch.available,
    promptTouchID: async () => {
      touch.prompts++
      if (!touch.succeed) throw new Error('canceled')
    }
  }
}))

import {
  allowedWhileLocked,
  appLock,
  appLockMinutes,
  shouldLockAfter,
  APP_LOCK_KEY
} from '@main/app-lock'
import { getSetting } from '@main/db'
import { isRendererSettingReadable, isRendererSettingWritable } from '@shared/settings-keys'
import { createTestDb, closeTestDb } from '../helpers/db'

let db: Database.Database
let pushed: boolean[]

beforeEach(() => {
  db = createTestDb()
  Object.assign(touch, { available: true, succeed: true, prompts: 0 })
  power.handlers.clear()
  power.idleSeconds = 0
  pushed = []
  appLock.resetForTests()
})
afterEach(() => {
  appLock.resetForTests()
  closeTestDb(db)
})

function start(): void {
  appLock.init(((channel: string, payload: { locked: boolean }) => {
    if (channel === 'appLock:changed') pushed.push(payload.locked)
  }) as never)
}

describe('app lock (Touch ID)', () => {
  it('is off by default and stays unlocked', () => {
    start()
    expect(appLock.status()).toMatchObject({ enabled: false, locked: false, minutes: 5 })
    power.handlers.get('lock-screen')!()
    expect(appLock.isLocked()).toBe(false)
  })

  it('can only be switched on where Touch ID works', () => {
    touch.available = false
    expect(appLock.configure({ enabled: true })).toEqual({ ok: false, error: 'unavailable' })
    expect(getSetting(APP_LOCK_KEY)).toBeNull()
    touch.available = true
    expect(appLock.configure({ enabled: true, minutes: 15 }).ok).toBe(true)
    expect(appLockMinutes()).toBe(15)
    expect(appLock.configure({ minutes: 7 }).ok).toBe(false)
  })

  it('locks at start, on screen lock and sleep; Touch ID unlocks', async () => {
    appLock.configure({ enabled: true })
    start()
    expect(appLock.isLocked()).toBe(true)
    touch.succeed = false
    expect(await appLock.unlock('test')).toEqual({ ok: false, error: 'failed' })
    expect(appLock.isLocked()).toBe(true)
    touch.succeed = true
    expect(await appLock.unlock('test')).toEqual({ ok: true })
    expect(appLock.isLocked()).toBe(false)
    power.handlers.get('suspend')!()
    expect(appLock.isLocked()).toBe(true)
    await appLock.unlock('test')
    power.handlers.get('lock-screen')!()
    expect(pushed).toEqual([false, true, false, true])
  })

  it('asks Touch ID once for overlapping unlock attempts', async () => {
    appLock.configure({ enabled: true })
    start()
    await Promise.all([appLock.unlock('a'), appLock.unlock('b')])
    expect(touch.prompts).toBe(1)
  })

  it('a missing Touch ID (closed lid) keeps it locked', async () => {
    appLock.configure({ enabled: true })
    start()
    touch.available = false
    expect(await appLock.unlock('test')).toEqual({ ok: false, error: 'unavailable' })
    expect(appLock.isLocked()).toBe(true)
  })

  it('locks after the chosen time in the background', async () => {
    appLock.configure({ enabled: true, minutes: 1 })
    start()
    await appLock.unlock('test')
    vi.useFakeTimers()
    try {
      appLock.windowFocusChanged(false)
      vi.advanceTimersByTime(30_000)
      appLock.windowFocusChanged(true)
      expect(appLock.isLocked()).toBe(false)
      appLock.windowFocusChanged(false)
      vi.advanceTimersByTime(61_000)
      appLock.windowFocusChanged(true)
      expect(appLock.isLocked()).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('decides idle locking', () => {
    expect(shouldLockAfter(5 * 60_000, 5)).toBe(true)
    expect(shouldLockAfter(5 * 60_000 - 1, 5)).toBe(false)
    // 0 = only at start, screen lock and sleep
    expect(shouldLockAfter(24 * 3600_000, 0)).toBe(false)
  })

  it('lets only the lock screen talk to the main process while locked', () => {
    expect(allowedWhileLocked('appLock:unlock', undefined)).toBe(true)
    expect(allowedWhileLocked('appLock:status', undefined)).toBe(true)
    expect(allowedWhileLocked('settings:getMany', { keys: ['ui.language', 'ui.theme'] })).toBe(true)
    expect(allowedWhileLocked('settings:getMany', { keys: ['ui.theme', 'compose.draft'] })).toBe(
      false
    )
    expect(allowedWhileLocked('settings:get', { key: 'sig.1' })).toBe(false)
    expect(allowedWhileLocked('threads:list', {})).toBe(false)
    expect(allowedWhileLocked('appLock:configure', { enabled: false })).toBe(false)
  })

  it('the renderer can read but not write the lock settings', () => {
    expect(isRendererSettingReadable('security.appLock')).toBe(true)
    expect(isRendererSettingWritable('security.appLock')).toBe(false)
    expect(isRendererSettingWritable('security.appLockMinutes')).toBe(false)
  })
})
