import { describe, expect, it } from 'vitest'
import { messageTime } from '@renderer/lib/i18n'
import {
  avatarHue,
  avatarInitial,
  recipientLine
} from '@renderer/features/paper/email/message-header'

const now = new Date(2026, 11, 17, 14, 30)
const at = (d: number, h: number, m: number): number => new Date(2026, 11, d, h, m).getTime()

describe('messageTime', () => {
  it('says today, yesterday, the weekday, then the date', () => {
    expect(messageTime('en', at(17, 9, 5), now)).toBe('Today at 09:05')
    expect(messageTime('de', at(16, 3, 57), now)).toBe('Gestern um 03:57')
    expect(messageTime('en', at(15, 8, 0), now)).toBe('Tuesday at 08:00')
    expect(messageTime('en', at(1, 8, 0), now)).toBe('1 Dec 2026 at 08:00')
    expect(messageTime('en', null, now)).toBe('')
  })
})

describe('message header helpers', () => {
  it('takes the first letter of the name, past quotes and symbols', () => {
    expect(avatarInitial('"jonas" Weber')).toBe('J')
    expect(avatarInitial('ögon')).toBe('Ö')
    expect(avatarInitial('—')).toBe('?')
  })

  it('gives the same sender the same colour', () => {
    expect(avatarHue('Jonas@acme.example')).toBe(avatarHue('jonas@acme.example'))
    expect(avatarHue('a@x.example')).toBeGreaterThanOrEqual(0)
    expect(avatarHue('a@x.example')).toBeLessThan(360)
  })

  it('lists up to three recipients and counts the rest', () => {
    const r = (name: string | null, address: string): { name: string | null; address: string } => ({
      name,
      address
    })
    expect(recipientLine([r('Nils', 'n@x.example')])).toBe('Nils')
    expect(
      recipientLine([
        r(null, 'a@x.example'),
        r('B', 'b@x.example'),
        r('C', 'c@x.example'),
        r('D', 'd@x.example'),
        r('E', 'e@x.example')
      ])
    ).toBe('a@x.example, B, C +2')
  })
})

describe('dueLabel', () => {
  it('says today, tomorrow, the weekday, then the date, and marks past dates', async () => {
    const { dueLabel } = await import('@renderer/lib/i18n')
    expect(dueLabel('en', '2026-12-17', now)).toEqual({ text: 'Today', when: 'soon' })
    expect(dueLabel('de', '2026-12-18', now)).toEqual({ text: 'Morgen', when: 'soon' })
    expect(dueLabel('en', '2026-12-16', now)).toEqual({ text: 'Yesterday', when: 'past' })
    expect(dueLabel('en', '2026-12-20', now)).toEqual({ text: 'Sun', when: 'later' })
    expect(dueLabel('en', '2026-12-01', now)).toEqual({ text: '1 Dec', when: 'past' })
    expect(dueLabel('en', '2027-01-30', now).text).toBe('30 Jan 2027')
    expect(dueLabel('en', 'Friday', now)).toEqual({ text: 'Friday', when: 'later' })
  })
})
