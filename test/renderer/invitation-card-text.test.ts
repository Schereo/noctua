import { describe, expect, it } from 'vitest'
import type { InvitationView } from '@shared/invitation-types'
import { STRINGS, type StringKey } from '@renderer/i18n/strings'
import {
  cardKind,
  changeWords,
  givenAnswer,
  headerLine,
  stripLabel,
  stripModel,
  type Translate
} from '@renderer/features/paper/invitation/card-text'

const t: Translate = (key: StringKey, vars = {}) =>
  STRINGS[key].en.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''))

const at = (h: number, m = 0): number => Date.UTC(2026, 11, 17, h, m)

function invitation(over: Partial<InvitationView> = {}): InvitationView {
  return {
    id: 1,
    messageId: 1,
    method: 'REQUEST',
    uid: 'u1',
    sequence: 0,
    summary: 'Q4 budget review',
    location: null,
    description: null,
    organizer: { email: 'jonas@studio.example', name: 'Jonas Weber' },
    senderMismatch: false,
    startUtc: at(9),
    endUtc: at(10),
    allDay: false,
    startDay: null,
    endDay: null,
    tzid: 'UTC',
    timeZoneKnown: true,
    rrule: null,
    recurrenceId: null,
    attendeeCount: 3,
    attendees: [
      {
        email: 'jonas@studio.example',
        name: 'Jonas Weber',
        role: 'CHAIR',
        partstat: 'ACCEPTED',
        rsvp: false,
        cutype: 'INDIVIDUAL'
      }
    ],
    myAddress: 'nora@studio.example',
    myPartstat: 'NEEDS-ACTION',
    state: 'new',
    respondedPartstat: null,
    outdated: false,
    localEvent: null,
    suggestedCalendarId: 1,
    serverHandlesReply: false,
    reply: null,
    conference: null,
    changes: [],
    previous: null,
    needsNewAnswer: false,
    autoApplied: false,
    week: null,
    answerAs: null,
    day: null,
    pending: null,
    answerError: null,
    replyError: null,
    replyQueued: false,
    respondedAt: null,
    respondedSilent: false,
    seriesMissing: false,
    calendarRemembered: false,
    declinedId: null,
    newer: null,
    ...over
  }
}

describe('kind of card', () => {
  it('names what the mail is', () => {
    expect(cardKind(invitation())).toBe('invitation')
    expect(cardKind(invitation({ rrule: 'FREQ=WEEKLY' }))).toBe('series')
    expect(cardKind(invitation({ changes: ['time'] }))).toBe('update')
    expect(cardKind(invitation({ method: 'CANCEL' }))).toBe('canceled')
    expect(cardKind(invitation({ method: 'REPLY' }))).toBe('reply')
    expect(cardKind(invitation({ method: 'COUNTER' }))).toBe('proposal')
    expect(cardKind(invitation({ outdated: true, state: 'responded' }))).toBe('outdated')
  })

  it('shows the answer once it is given, not while it is held or asked again', () => {
    const answered = invitation({ state: 'responded', respondedPartstat: 'TENTATIVE' })
    expect(cardKind(answered)).toBe('maybe')
    expect(givenAnswer(invitation({ pending: { partstat: 'ACCEPTED', sendsAt: 1 } }))).toBeNull()
    expect(
      givenAnswer(
        invitation({
          needsNewAnswer: true,
          localEvent: {
            objectId: 1,
            calendarId: 1,
            calendarName: 'Work',
            myPartstat: 'ACCEPTED',
            recurrenceId: null
          }
        })
      )
    ).toBeNull()
  })
})

describe('line under the title', () => {
  it('counts the other guests without the organizer and the user', () => {
    expect(headerLine(invitation({ attendeeCount: 2 }), t)).toBe('Jonas Weber invites you')
    expect(headerLine(invitation({ attendeeCount: 3 }), t)).toBe(
      'Jonas Weber invites you and 1 other'
    )
    expect(headerLine(invitation({ attendeeCount: 7 }), t)).toBe(
      'Jonas Weber invites you and 5 others'
    )
  })

  it('says what an update changed', () => {
    expect(headerLine(invitation({ changes: ['time', 'location'] }), t)).toBe(
      'Jonas Weber changed the time and the place'
    )
    expect(changeWords(['summary', 'location', 'description'], t, true)).toBe(
      'the new title, the new place and the new notes'
    )
  })

  it('falls back to the address when the invitation gives no name', () => {
    const inv = invitation({ organizer: { email: 'sam@vendor.example', name: null } })
    expect(headerLine({ ...inv, attendeeCount: 1, attendees: [] }, t)).toBe(
      'sam@vendor.example invites you'
    )
  })
})

describe('day strip', () => {
  const inv = invitation({
    day: {
      startUtc: at(7),
      endUtc: at(14),
      events: [
        { summary: 'Standup', startUtc: at(8, 30), endUtc: at(8, 45), clash: false },
        { summary: 'Sprint planning', startUtc: at(9, 30), endUtc: at(11, 30), clash: true }
      ]
    }
  })

  it('places the blocks along the hours', () => {
    const model = stripModel(inv, 'this event', 'en', 'UTC')!
    expect(model.hours.map((h) => h.label)).toEqual([
      '07:00',
      '08:00',
      '09:00',
      '10:00',
      '11:00',
      '12:00',
      '13:00',
      '14:00'
    ])
    const own = model.blocks.find((b) => b.kind === 'this')!
    expect(own.left).toBeCloseTo((2 / 7) * 100)
    expect(own.width).toBeCloseTo((1 / 7) * 100)
    expect(model.blocks.map((b) => b.kind)).toEqual(['own', 'clash', 'this'])
    expect(model.clashes.map((c) => c.summary)).toEqual(['Sprint planning'])
  })

  it('reads the same day out in words', () => {
    const model = stripModel(inv, 'this event', 'en', 'UTC')!
    expect(stripLabel(model, 'Your Thursday, 17 December', t, 'en', 'UTC')).toBe(
      'Your Thursday, 17 December: Standup 08:30–08:45, this event 09:00–10:00, Sprint planning 09:30–11:30 clashes'
    )
  })

  it('has no strip for all-day events', () => {
    expect(stripModel(invitation({ day: null }), 'this event', 'en')).toBeNull()
  })
})
