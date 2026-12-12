import { describe, expect, it } from 'vitest'
import { STRINGS, type StringKey } from '@renderer/i18n/strings'
import {
  fieldWords,
  guestWords,
  previewLine,
  saveLabelKey,
  willSend,
  type Translate
} from '@renderer/features/calendar/invite/preview-text'
import { saveAction, sendPreview, type SendPreviewInput } from '@shared/send-preview'

const translate =
  (lang: 'en' | 'de'): Translate =>
  (key: StringKey, vars = {}) =>
    STRINGS[key][lang].replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
const en = translate('en')
const de = translate('de')

const names = new Map([
  ['ana@example.org', 'Ana Ruiz'],
  ['bob@example.org', 'Bob Marsh']
])
const ctx = { names, from: 'me@example.org', serverHost: 'cloud.example.org', existing: true }
const base: SendPreviewInput = {
  existing: true,
  organizerIsMe: true,
  serverSends: false,
  mode: 'ask',
  silent: false,
  guests: ['ana@example.org', 'bob@example.org'],
  added: [],
  removed: [],
  scheduleChanged: false,
  detailFields: [],
  privateChanged: false
}
const line = (over: Partial<SendPreviewInput>, t = en, existing = true): string | undefined =>
  previewLine(sendPreview({ ...base, ...over }), { ...ctx, existing }, t)?.text

describe('send preview wording', () => {
  it('names one or two guests and counts from three on', () => {
    expect(guestWords(['ana@example.org'], names, en)).toBe('Ana Ruiz')
    expect(guestWords(['ana@example.org', 'cy@example.org'], names, en)).toBe(
      'Ana Ruiz and cy@example.org'
    )
    expect(guestWords(['a@x.org', 'b@x.org', 'c@x.org'], names, de)).toBe('3 Gäste')
  })

  it('lists changed fields in plain words, at most three', () => {
    expect(fieldWords(['title', 'place'], en)).toBe('new title, new place')
    expect(fieldWords(['title', 'notes', 'place', 'link'], en)).toBe(
      'new title, new notes, new place and more'
    )
    expect(fieldWords(['title', 'link'], de, true)).toBe('den Titel und den Videolink')
  })

  it('says what a new event sends and from which address', () => {
    expect(line({ existing: false, added: base.guests }, en, false)).toBe(
      'Sends an invitation to Ana Ruiz and Bob Marsh from me@example.org. They are asked to answer.'
    )
  })

  it('covers every case of the table', () => {
    expect(line({ scheduleChanged: true })).toMatch(
      /^Sends an update to Ana Ruiz and Bob Marsh\. The time changed/
    )
    expect(line({ mode: 'auto', detailFields: ['title'] })).toBe(
      'Sends an update to Ana Ruiz and Bob Marsh: new title. Their answers stay as they are.'
    )
    expect(line({ detailFields: ['title'] })).toBe(
      'You choose on save whether to tell Ana Ruiz and Bob Marsh.'
    )
    expect(
      line({
        guests: [...base.guests, 'cy@example.org'],
        added: ['cy@example.org'],
        removed: ['dee@example.org']
      })
    ).toBe(
      'Sends an invitation to cy@example.org (added) and a cancellation to dee@example.org (removed). The other 2 guests are not notified.'
    )
    expect(line({ serverSends: true, scheduleChanged: true })).toBe(
      'Your calendar server cloud.example.org sends the invitation to Ana Ruiz and Bob Marsh.'
    )
    expect(line({ silent: true, scheduleChanged: true })).toBe(
      'Guests are not told. Their calendars keep the old version.'
    )
    expect(line({ privateChanged: true })).toMatch(/^Only your own settings/)
    expect(line({})).toBeUndefined()
    expect(line({ guests: [] })).toBeUndefined()
  })

  it('reads well in German', () => {
    expect(line({ scheduleChanged: true }, de)).toBe(
      'Sendet eine Änderung an Ana Ruiz und Bob Marsh. Die Zeit ist neu, deshalb werden sie erneut um eine Antwort gebeten.'
    )
  })

  it('leaves no placeholder unfilled in any case', () => {
    const cases: Array<Partial<SendPreviewInput>> = [
      { existing: false },
      {
        scheduleChanged: true,
        added: ['cy@example.org'],
        guests: [...base.guests, 'cy@example.org']
      },
      { mode: 'auto', detailFields: ['title', 'notes', 'place', 'link'] },
      { detailFields: ['link'] },
      { removed: ['dee@example.org'] },
      { serverSends: true, detailFields: ['title'] },
      { silent: true, detailFields: ['title'] },
      { privateChanged: true }
    ]
    for (const t of [en, de]) for (const c of cases) expect(line(c, t) ?? '').not.toMatch(/[{}]/)
  })

  it('labels the button by what it does and knows when a mail goes out', () => {
    const label = (over: Partial<SendPreviewInput>): string =>
      en(saveLabelKey(saveAction(sendPreview({ ...base, ...over }))))
    expect(label({ existing: false })).toBe('Save and send')
    expect(label({ scheduleChanged: true })).toBe('Save and send update')
    expect(label({ detailFields: ['title'] })).toBe('Save')
    expect(label({ silent: true, scheduleChanged: true })).toBe('Save without notifying')
    expect(willSend(sendPreview({ ...base, scheduleChanged: true }))).toBe(true)
    expect(willSend(sendPreview({ ...base, serverSends: true, scheduleChanged: true }))).toBe(false)
    expect(willSend(sendPreview({ ...base, privateChanged: true }))).toBe(false)
  })
})
