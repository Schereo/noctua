import { describe, it, expect } from 'vitest'
import { STRINGS } from '@renderer/i18n/strings'
import type { StringKey } from '@renderer/i18n/strings'
import { SETTINGS_ORDER } from '@renderer/stores/paper'
import { SETTINGS_INDEX, fold, searchSettings } from '@renderer/features/settings/settings-search'

const en = (key: StringKey): string => STRINGS[key].en
const de = (key: StringKey): string => STRINGS[key].de

describe('settings search', () => {
  it('indexes each setting once, on a page that exists', () => {
    const ids = SETTINGS_INDEX.map((e) => `${e.page}/${e.id}`)
    expect(new Set(ids).size).toBe(ids.length)
    for (const e of SETTINGS_INDEX) expect(SETTINGS_ORDER).toContain(e.page)
  })

  it('labels need no placeholders', () => {
    for (const e of SETTINGS_INDEX) expect(en(e.label)).not.toMatch(/\{\w+\}/)
  })

  it('finds a row by its label, also without accents and in German', () => {
    expect(searchSettings('signature', en).map((e) => e.id)).toContain('signature')
    expect(searchSettings('schlussel', de).map((e) => e.id)).toContain('openrouterKey')
    expect(fold('Über')).toBe('uber')
  })

  it('finds hidden expert rows too, and puts label matches first', () => {
    const hits = searchSettings('model', en)
    expect(hits.some((e) => e.expert)).toBe(true)
    const words = searchSettings('dark', en)
    expect(words[0]?.id).toBe('mode')
  })

  it('needs every word to match and ignores an empty query', () => {
    expect(searchSettings('   ', en)).toEqual([])
    expect(searchSettings('signature zebra', en)).toEqual([])
  })
})
