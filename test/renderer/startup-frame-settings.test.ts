import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePaper } from '@renderer/stores/paper'
import {
  STARTUP_FRAME_SETTING_KEYS,
  applyStartupFrameSettings,
  loadStartupFrameSettings
} from '@renderer/stores/paper'
import { applyStartupLanguage, useI18n } from '@renderer/lib/i18n'
import {
  reportStartupInboxUsable,
  resetStartupInboxUsableForTests
} from '@renderer/lib/startup-signal'

/**
 * Startup slice regressions:
 * - the frame preferences are read in ONE `settings:getMany` (no per-key storm),
 * - they are applied in one store update and missing values keep the defaults
 *   (panes, theme, language, onboarding untouched),
 * - users from before themes keep their look: Letterpress → the Letterpress
 *   theme, Classic → Noctua, stored once,
 * - the "inbox usable" signal is functional and strictly one-shot.
 */

const invokeMock = vi.fn().mockResolvedValue({ ok: true })
// Stubbed before every test: the config's unstubGlobals undoes stubs after each one
const windowStub = {
  noctua: { invoke: invokeMock, on: vi.fn() }
}
beforeEach(() => {
  vi.stubGlobal('window', windowStub)
})

const DEFAULT_STATE = (): Record<string, unknown> => ({
  colorTheme: usePaper.getState().colorTheme,
  colorMode: usePaper.getState().colorMode,
  density: usePaper.getState().density,
  sidebarOpen: usePaper.getState().sidebarOpen,
  showList: usePaper.getState().showList,
  showRail: usePaper.getState().showRail,
  showFolders: usePaper.getState().showFolders,
  paneWidths: usePaper.getState().paneWidths
})

describe('Startup-Frame-Einstellungen', () => {
  beforeEach(() => {
    invokeMock.mockClear()
    invokeMock.mockResolvedValue({ ok: true })
    usePaper.setState({
      colorTheme: 'noctua',
      colorMode: 'light',
      density: 'comfortable',
      sidebarOpen: true,
      showList: true,
      showRail: true,
      showFolders: false
    })
    useI18n.setState({ lang: 'de' })
    resetStartupInboxUsableForTests()
  })

  it('liest Sprache und Frame-Einstellungen mit genau einem settings:getMany', async () => {
    invokeMock.mockResolvedValue({
      values: { 'ui.colorTheme': 'nord', 'ui.colorMode': 'dark', 'ui.language': 'en' }
    })

    const values = await loadStartupFrameSettings(['noctua.onboardingStarted'])

    expect(invokeMock).toHaveBeenCalledTimes(1)
    const [channel, input] = invokeMock.mock.calls[0]
    expect(channel).toBe('settings:getMany')
    expect(input.keys).toEqual([...STARTUP_FRAME_SETTING_KEYS, 'noctua.onboardingStarted'])
    expect(values['ui.colorTheme']).toBe('nord')
    expect(usePaper.getState().colorTheme).toBe('nord')
    expect(usePaper.getState().colorMode).toBe('dark')
  })

  it('übernimmt den Look von vor den Themes einmalig: Letterpress bleibt Letterpress', () => {
    applyStartupFrameSettings({
      'noctua.onboarded': '1',
      'ui.layout': 'letterpress',
      'ui.theme': 'dark'
    })
    expect(usePaper.getState().colorTheme).toBe('paper')
    expect(usePaper.getState().colorMode).toBe('dark')
    expect(invokeMock).toHaveBeenCalledWith('settings:set', {
      key: 'ui.colorTheme',
      value: 'paper'
    })
    expect(invokeMock).toHaveBeenCalledWith('settings:set', { key: 'ui.colorMode', value: 'dark' })
  })

  it('Classic wird zu Noctua, neue Nutzer starten mit Noctua hell', () => {
    applyStartupFrameSettings({ 'noctua.onboarded': '1', 'ui.layout': 'classic' })
    expect(usePaper.getState().colorTheme).toBe('noctua')
    expect(usePaper.getState().colorMode).toBe('light')

    usePaper.setState({ colorTheme: 'nord' })
    invokeMock.mockClear()
    applyStartupFrameSettings({ 'noctua.onboarded': null })
    expect(usePaper.getState().colorTheme).toBe('noctua')
    // Stored right away, so after onboarding the app does not read it as an old setup
    expect(invokeMock).toHaveBeenCalledWith('settings:set', {
      key: 'ui.colorTheme',
      value: 'noctua'
    })
  })

  it('wendet alle gespeicherten Werte in einem einzigen Update an', () => {
    const before = DEFAULT_STATE()
    let updates = 0
    const unsubscribe = usePaper.subscribe(() => {
      updates += 1
    })

    applyStartupFrameSettings({
      'ui.showList': '0',
      'ui.showRail': '0',
      'ui.colorTheme': 'catppuccin',
      'ui.colorMode': 'system',
      'ui.density': 'compact',
      'ui.sidebarOpen': '0',
      'mail.showFolders': '1',
      'ui.paneWidths': JSON.stringify({ list: 460 })
    })
    unsubscribe()

    const after = usePaper.getState()
    expect(updates).toBe(1)
    expect(after.showList).toBe(false)
    expect(after.showRail).toBe(false)
    expect(after.colorTheme).toBe('catppuccin')
    expect(after.colorMode).toBe('system')
    expect(after.density).toBe('compact')
    expect(after.sidebarOpen).toBe(false)
    expect(after.showFolders).toBe(true)
    expect(after.paneWidths.list).toBe(460)
    expect(before.colorTheme).toBe('noctua')
  })

  it('lässt Defaults unverändert, wenn nichts gespeichert ist (neue/aktualisierte DB)', () => {
    const before = DEFAULT_STATE()
    applyStartupFrameSettings({
      'ui.showList': null,
      'ui.showRail': null,
      'ui.colorTheme': null,
      'ui.colorMode': null,
      'ui.density': null,
      'ui.sidebarOpen': null,
      'mail.showFolders': null,
      'ui.paneWidths': null
    })
    expect(DEFAULT_STATE()).toEqual(before)
  })

  it('behält die Standardbreiten bei kaputtem ui.paneWidths', () => {
    const before = usePaper.getState().paneWidths
    applyStartupFrameSettings({ 'ui.paneWidths': '{kein json' })
    expect(usePaper.getState().paneWidths).toEqual(before)
  })

  it('meldet Lesefehler ohne die Oberfläche zu blockieren', async () => {
    invokeMock.mockRejectedValueOnce(new Error('IPC weg'))
    const values = await loadStartupFrameSettings()
    expect(values).toEqual({})
    expect(usePaper.getState().colorTheme).toBe('noctua')
  })

  it('übernimmt nur bekannte Sprachwerte und behält sonst den Default', () => {
    expect(applyStartupLanguage('en')).toBe(true)
    expect(useI18n.getState().lang).toBe('en')
    expect(applyStartupLanguage('fr')).toBe(false)
    expect(useI18n.getState().lang).toBe('en')
    expect(applyStartupLanguage(null)).toBe(false)
    expect(useI18n.getState().lang).toBe('en')
  })
})

describe('Startup-Signal "Posteingang nutzbar"', () => {
  beforeEach(() => {
    invokeMock.mockClear()
    invokeMock.mockResolvedValue({ accepted: true })
    resetStartupInboxUsableForTests()
  })

  it('meldet genau einmal, unabhängig von weiteren Aufrufen', () => {
    reportStartupInboxUsable('rows')
    reportStartupInboxUsable('rows')
    reportStartupInboxUsable('onboarding')
    expect(invokeMock).toHaveBeenCalledTimes(1)
    expect(invokeMock.mock.calls[0]).toEqual(['startup:inboxUsable', { reason: 'rows' }])
  })

  it('läuft auch bei abgelehnter Meldung nicht in einen Fehler', async () => {
    invokeMock.mockRejectedValueOnce(new Error('main weg'))
    expect(() => reportStartupInboxUsable('empty')).not.toThrow()
    await Promise.resolve()
    expect(invokeMock).toHaveBeenCalledTimes(1)
  })
})
