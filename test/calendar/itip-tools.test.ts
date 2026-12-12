import { describe, expect, it } from 'vitest'
import ICAL from 'ical.js'
import { parseItip } from '@main/calendar/itip'
import { buildCounterIcs, buildDeclineCounterIcs, buildPublishIcs } from '@main/calendar/itip-tools'
import { validateItip } from '../helpers/ics-validate'
import { nextcloudRequest } from './invite-fixtures'

// COUNTER, DECLINECOUNTER and PUBLISH as Noctua sends them (RFC 5546 §3.2.7, §3.2.8, §3.2.1).

const NOW = Date.UTC(2026, 9, 5, 12, 0, 0)
const BOB = 'bob@mail.example.com'
const ALICE = 'alice@cloud.example.org'

const eventOf = (ics: string): ICAL.Component =>
  new ICAL.Component(ICAL.parse(ics)).getFirstSubcomponent('vevent')!

const WEEKLY = nextcloudRequest.replace(
  'SUMMARY:Projekt-Kickoff',
  'SUMMARY:Projekt-Kickoff\r\nRRULE:FREQ=WEEKLY;COUNT=5'
)

describe('COUNTER: a guest proposes another time', () => {
  const counter = buildCounterIcs(nextcloudRequest, {
    attendeeEmail: BOB,
    attendeeName: 'Bob Mensch',
    proposed: {
      allDay: false,
      startUtc: Date.UTC(2026, 9, 20, 12, 0),
      endUtc: Date.UTC(2026, 9, 20, 13, 0)
    },
    comment: 'An hour later would suit me.',
    now: NOW
  })

  it('is a sound message from the guest', () => {
    expect(validateItip(counter, { method: 'COUNTER', from: BOB })).toEqual([])
  })

  it('keeps UID, SEQUENCE and ORGANIZER of the invitation and carries the new time in UTC', () => {
    const parsed = parseItip(counter)!
    expect(parsed).toMatchObject({
      method: 'COUNTER',
      uid: '6f1c2a1e-nc-0001@cloud.example.org',
      sequence: 0,
      summary: 'Projekt-Kickoff',
      startUtc: Date.UTC(2026, 9, 20, 12, 0),
      endUtc: Date.UTC(2026, 9, 20, 13, 0)
    })
    expect(parsed.organizer?.email).toBe(ALICE)
    expect(parsed.attendees.map((a) => a.email)).toEqual([BOB])
    expect(counter).not.toContain('VTIMEZONE')
    expect(eventOf(counter).getFirstPropertyValue('comment')).toBe('An hour later would suit me.')
  })

  it('proposes whole days as dates', () => {
    const ics = buildCounterIcs(nextcloudRequest, {
      attendeeEmail: BOB,
      attendeeName: null,
      proposed: { allDay: true, startDay: '2026-10-21', endDay: '2026-10-22' },
      now: NOW
    })
    expect(validateItip(ics, { method: 'COUNTER', from: BOB })).toEqual([])
    expect(ics).toContain('DTSTART;VALUE=DATE:20261021')
    expect(ics).toContain('DTEND;VALUE=DATE:20261022')
  })

  it('refuses an end that is not after the start, and a whole series', () => {
    const base = { attendeeEmail: BOB, attendeeName: null, now: NOW }
    expect(() =>
      buildCounterIcs(nextcloudRequest, {
        ...base,
        proposed: { allDay: false, startUtc: 10, endUtc: 10 }
      })
    ).toThrow()
    const time = { allDay: false as const, startUtc: NOW, endUtc: NOW + 3_600_000 }
    expect(() => buildCounterIcs(WEEKLY, { ...base, proposed: time })).toThrow()
    // One meeting of the series is fine, and says which one
    const one = buildCounterIcs(WEEKLY, {
      ...base,
      proposed: time,
      recurrenceId: '2026-10-27T09:00:00Z'
    })
    expect(validateItip(one, { method: 'COUNTER', from: BOB })).toEqual([])
    expect(one).toContain('RECURRENCE-ID:20261027T090000Z')
    expect(one).not.toContain('RRULE')
  })

  it('names the sending account when it is not the guest address', () => {
    const ics = buildCounterIcs(nextcloudRequest, {
      attendeeEmail: BOB,
      attendeeName: null,
      proposed: { allDay: false, startUtc: NOW, endUtc: NOW + 1 },
      now: NOW,
      sentBy: 'other@mail.example.com'
    })
    expect(String(eventOf(ics).getFirstProperty('attendee')!.getParameter('sent-by'))).toBe(
      'mailto:other@mail.example.com'
    )
  })
})

describe('DECLINECOUNTER: the organizer keeps the time', () => {
  const counter = buildCounterIcs(nextcloudRequest, {
    attendeeEmail: BOB,
    attendeeName: 'Bob Mensch',
    proposed: { allDay: false, startUtc: NOW, endUtc: NOW + 3_600_000 },
    now: NOW
  })
  const decline = buildDeclineCounterIcs(counter, { now: NOW + 60_000, comment: 'Room is booked.' })

  it('is a sound message from the organizer that matches the proposal', () => {
    expect(validateItip(decline, { method: 'DECLINECOUNTER', from: ALICE })).toEqual([])
    const ev = eventOf(decline)
    expect(ev.getFirstPropertyValue('uid')).toBe('6f1c2a1e-nc-0001@cloud.example.org')
    expect(ev.getFirstPropertyValue('sequence')).toBe(0)
    expect(String(ev.getFirstProperty('attendee')!.getFirstValue())).toBe(`mailto:${BOB}`)
    expect(ev.getFirstPropertyValue('comment')).toBe('Room is booked.')
    // It proposes nothing itself
    expect(ev.hasProperty('dtstart')).toBe(false)
  })
})

describe('PUBLISH: the event for someone who is not a guest', () => {
  const stored = nextcloudRequest
    .replace('METHOD:REQUEST\r\n', '')
    .replace(
      'END:VEVENT',
      'BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:x\r\nTRIGGER:-PT15M\r\nEND:VALARM\r\nEND:VEVENT'
    )
  const publish = buildPublishIcs(stored, NOW, 'For your information.')

  it('is a sound message without guests or alarms, with the zone it uses', () => {
    expect(validateItip(publish, { method: 'PUBLISH', from: ALICE })).toEqual([])
    const ev = eventOf(publish)
    expect(ev.getAllProperties('attendee')).toHaveLength(0)
    expect(ev.getAllSubcomponents('valarm')).toHaveLength(0)
    expect(ev.getFirstPropertyValue('summary')).toBe('Projekt-Kickoff')
    expect(ev.getFirstPropertyValue('comment')).toBe('For your information.')
    expect(publish).toContain('BEGIN:VTIMEZONE')
  })
})
