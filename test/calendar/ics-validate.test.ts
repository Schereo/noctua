import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { validateIcsText, validateItip } from '../helpers/ics-validate'

// The validator guards the golden files, so it has to fail on bad input.

// A sound invitation on 25 June 2027 in Europe/Berlin, as Noctua sends it
const sound = readFileSync(new URL('./golden/request-single.ics', import.meta.url), 'utf8')
const ORGANIZER = 'me@mail.example.com'
const broken = (change: (ics: string) => string): string[] =>
  validateItip(change(sound), { method: 'REQUEST', from: ORGANIZER })

describe('ics-validate', () => {
  it('accepts a sound invitation', () => {
    expect(broken((s) => s)).toEqual([])
  })

  it('rejects bare line feeds', () => {
    expect(validateIcsText(sound.replace(/\r\n/g, '\n')).join()).toContain('bare LF')
  })

  it('rejects lines over 75 octets, counting bytes and the continuation space', () => {
    const long = `SUMMARY:${'ä'.repeat(40)}\r\n` // 40 characters, 88 octets
    expect(validateIcsText(long).join()).toContain('octets')
    const continuation = `SUMMARY:x\r\n ${'y'.repeat(75)}\r\n` // 76 with its leading space
    expect(validateIcsText(continuation).join()).toContain('line 2 is 76 octets')
  })

  it('rejects a fold inside a character', () => {
    const [high, low] = [...'🎉'.normalize()].join('').split('')
    expect(validateIcsText(`SUMMARY:a${high}\r\n ${low}\r\n`).join()).toContain(
      'folded inside a character'
    )
  })

  it('rejects empty values', () => {
    expect(broken((s) => s.replace('SUMMARY:Planung', 'SUMMARY:')).join()).toContain(
      'empty value: SUMMARY'
    )
  })

  it('rejects a method other than the expected one', () => {
    expect(broken((s) => s.replace('METHOD:REQUEST', 'METHOD:PUBLISH')).join()).toContain(
      'METHOD is PUBLISH'
    )
  })

  it('rejects a missing UID, organizer or guest list', () => {
    expect(broken((s) => s.replace(/UID:.*\r\n/, '')).join()).toContain('uid must appear once')
    expect(broken((s) => s.replace(/ORGANIZER.*\r\n/, '')).join()).toContain(
      'ORGANIZER must appear once'
    )
    expect(broken((s) => s.replace(/ATTENDEE.*\r\n/g, '')).join()).toContain(
      'REQUEST without ATTENDEE'
    )
  })

  it('rejects an organizer who is not the sender', () => {
    expect(
      validateItip(sound, { method: 'REQUEST', from: 'mallory@elsewhere.example' }).join()
    ).toContain('is not the sender')
  })

  it('rejects a zone without a definition, and floating times', () => {
    const withoutZone = (s: string): string =>
      s.replace(/BEGIN:VTIMEZONE[\s\S]*END:VTIMEZONE\r\n/, '')
    expect(broken(withoutZone).join()).toContain('without a VTIMEZONE')
    expect(broken((s) => s.replace(/;TZID=Europe\/Berlin/g, '')).join()).toContain('floating time')
  })

  it('rejects a zone definition whose summer time starts after the event', () => {
    // The fault behind "an hour off in summer": the DAYLIGHT observance begins after the event
    const problems = broken((s) => s.replace('DTSTART:20260329T020000', 'DTSTART:20280326T020000'))
    expect(problems.join()).toContain('gives UTC offset 3600s, the zone has 7200s')
  })

  it('rejects observances that all begin after the event', () => {
    const problems = broken((s) =>
      s
        .replace('DTSTART:20260329T020000', 'DTSTART:20280326T020000')
        .replace('DTSTART:20261025T030000', 'DTSTART:20271031T030000')
    )
    expect(problems.join()).toContain('no Europe/Berlin observance starts on or before the event')
  })
})
