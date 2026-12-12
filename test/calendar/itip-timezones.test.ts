import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import ICAL from 'ical.js'
import type { CalendarEventInput } from '@shared/calendar-types'
import { setItipMailer, type ItipMail } from '@main/calendar/mailer'
import { flushItipQueue } from '@main/calendar/organizer'
import { createEvent, setCalendarChangedHandler } from '@main/calendar/service'
import { offsetAtIana, wallToUtcIana } from '@main/calendar/tz'
import { closeTestDb, createTestDb, seedAccount } from '../helpers/db'
import { validateItip } from '../helpers/ics-validate'

/**
 * Time-zone matrix for outgoing invitations. A recipient computes the UTC
 * time of the event from the VTIMEZONE in the mail, not from its own zone
 * database, so the VTIMEZONE Noctua writes must give the right offset on the
 * event's date: an invitation that is right in winter and an hour off in
 * summer is exactly this failing. The check itself is in ics-validate.ts.
 */

const ME = 'me@mail.example.com'
let db: Database.Database
let calAccount: number
let calId: number
let sent: ItipMail[]

beforeEach(() => {
  db = createTestDb()
  const mail = seedAccount(db, { email: ME })
  calAccount = Number(
    db
      .prepare(
        `INSERT INTO cal_accounts (name, server_url, home_url, username, mail_account_id, created_at)
         VALUES ('T', 'https://x.test/', 'https://x.test/cal/', 'me', ?, 1)`
      )
      .run(mail).lastInsertRowid
  )
  calId = Number(
    db
      .prepare(
        `INSERT INTO calendars (account_id, url, display_name, components)
         VALUES (?, 'https://x.test/cal/p/', 'Privat', 'VEVENT')`
      )
      .run(calAccount).lastInsertRowid
  )
  sent = []
  setItipMailer((_account, mail) => sent.push(mail))
  setCalendarChangedHandler(() => {})
})
afterEach(() => {
  setItipMailer(null)
  setCalendarChangedHandler(() => {})
  closeTestDb(db)
})

function invite(start: string, end: string, tzid: string, rrule: string | null = null): string {
  const input: CalendarEventInput = {
    calendarId: calId,
    summary: 'Zeitzonen',
    location: null,
    description: null,
    time: { allDay: false, start, end, tzid },
    rrule,
    status: null,
    transparency: null,
    alarms: [],
    attendees: [
      {
        email: 'bob@partner.example.net',
        name: null,
        role: 'REQ-PARTICIPANT',
        partstat: 'NEEDS-ACTION',
        rsvp: true,
        cutype: 'INDIVIDUAL'
      }
    ],
    organizer: null
  }
  // Created well before the event, as invitations usually are
  createEvent(input, db, { now: Date.UTC(2026, 11, 1, 12, 0, 0), newUid: () => 'tz@noctua' })
  db.prepare('DELETE FROM cal_pending_ops').run()
  flushItipQueue(db, calAccount)
  expect(sent).toHaveLength(1)
  return sent[0].ics
}

const wall = (
  iso: string
): { y: number; m: number; d: number; h: number; mi: number; s: number } => ({
  y: Number(iso.slice(0, 4)),
  m: Number(iso.slice(5, 7)),
  d: Number(iso.slice(8, 10)),
  h: Number(iso.slice(11, 13)),
  mi: Number(iso.slice(14, 16)),
  s: 0
})

/** UTC instant of DTSTART as a recipient derives it: from the VTIMEZONE in the message only. */
function startFromMessage(ics: string): number {
  const root = new ICAL.Component(ICAL.parse(ics))
  const ev = root.getFirstSubcomponent('vevent')!
  const prop = ev.getFirstProperty('dtstart')!
  const tzid = String(prop.getParameter('tzid'))
  const vtz = root
    .getAllSubcomponents('vtimezone')
    .find((v) => v.getFirstPropertyValue('tzid') === tzid)!
  const zone = new ICAL.Timezone({ component: vtz, tzid })
  const t = prop.getFirstValue() as ICAL.Time
  const local = new ICAL.Time(
    {
      year: t.year,
      month: t.month,
      day: t.day,
      hour: t.hour,
      minute: t.minute,
      second: 0,
      isDate: false
    },
    zone
  )
  return local.toUnixTime() * 1000
}

// [label, zone, start, end]; one-hour events unless the label says otherwise
const cases: Array<[string, string, string, string]> = [
  // EU change days 2027: 28 March and 31 October
  ['Berlin, day before summer time', 'Europe/Berlin', '2027-03-27T10:00:00', '2027-03-27T11:00:00'],
  [
    'Berlin, last hour of winter time',
    'Europe/Berlin',
    '2027-03-28T01:00:00',
    '2027-03-28T01:30:00'
  ],
  [
    'Berlin, first hour of summer time',
    'Europe/Berlin',
    '2027-03-28T03:00:00',
    '2027-03-28T04:00:00'
  ],
  ['Berlin, over the spring change', 'Europe/Berlin', '2027-03-28T01:00:00', '2027-03-28T04:00:00'],
  ['Berlin, midsummer', 'Europe/Berlin', '2027-06-25T10:00:00', '2027-06-25T11:00:00'],
  [
    'Berlin, last day of summer time',
    'Europe/Berlin',
    '2027-10-30T10:00:00',
    '2027-10-30T11:00:00'
  ],
  ['Berlin, over the autumn change', 'Europe/Berlin', '2027-10-31T01:00:00', '2027-10-31T04:00:00'],
  [
    'Berlin, first day of winter time',
    'Europe/Berlin',
    '2027-10-31T10:00:00',
    '2027-10-31T11:00:00'
  ],
  ['Berlin, midwinter', 'Europe/Berlin', '2027-01-15T10:00:00', '2027-01-15T11:00:00'],
  ['Berlin, eight years ahead', 'Europe/Berlin', '2035-07-02T10:00:00', '2035-07-02T11:00:00'],
  ['London, summer', 'Europe/London', '2027-07-01T09:00:00', '2027-07-01T10:00:00'],
  // US change days 2027: 14 March and 7 November; the weeks in between differ from the EU
  [
    'New York, US already on summer time, EU not yet',
    'America/New_York',
    '2027-03-20T09:00:00',
    '2027-03-20T10:00:00'
  ],
  [
    'New York, day of the spring change',
    'America/New_York',
    '2027-03-14T03:00:00',
    '2027-03-14T04:00:00'
  ],
  [
    'New York, EU back on winter time, US not yet',
    'America/New_York',
    '2027-11-03T09:00:00',
    '2027-11-03T10:00:00'
  ],
  [
    'New York, day of the autumn change',
    'America/New_York',
    '2027-11-07T12:00:00',
    '2027-11-07T13:00:00'
  ],
  ['Los Angeles, winter', 'America/Los_Angeles', '2027-12-10T17:00:00', '2027-12-10T18:00:00'],
  // Southern hemisphere: summer time runs over the new year
  [
    'Sydney, January (summer time)',
    'Australia/Sydney',
    '2027-01-20T09:00:00',
    '2027-01-20T10:00:00'
  ],
  [
    'Sydney, July (standard time)',
    'Australia/Sydney',
    '2027-07-20T09:00:00',
    '2027-07-20T10:00:00'
  ],
  [
    'Sydney, day of the April change',
    'Australia/Sydney',
    '2027-04-04T12:00:00',
    '2027-04-04T13:00:00'
  ],
  [
    'Auckland, September change week',
    'Pacific/Auckland',
    '2027-09-27T09:00:00',
    '2027-09-27T10:00:00'
  ],
  // Without summer time, and with offsets that are not whole hours
  [
    'Kolkata (+05:30, no summer time)',
    'Asia/Kolkata',
    '2027-06-25T10:00:00',
    '2027-06-25T11:00:00'
  ],
  ['Kathmandu (+05:45)', 'Asia/Kathmandu', '2027-06-25T10:00:00', '2027-06-25T11:00:00'],
  ['Tokyo', 'Asia/Tokyo', '2027-06-25T10:00:00', '2027-06-25T11:00:00'],
  [
    'Phoenix (no summer time inside the US)',
    'America/Phoenix',
    '2027-06-25T10:00:00',
    '2027-06-25T11:00:00'
  ],
  // Zones that dropped summer time, or change on irregular dates
  [
    'São Paulo (summer time abolished 2019)',
    'America/Sao_Paulo',
    '2027-12-10T10:00:00',
    '2027-12-10T11:00:00'
  ],
  [
    'Tehran (summer time abolished 2022)',
    'Asia/Tehran',
    '2027-06-25T10:00:00',
    '2027-06-25T11:00:00'
  ],
  [
    'Casablanca (changes around Ramadan)',
    'Africa/Casablanca',
    '2027-02-20T10:00:00',
    '2027-02-20T11:00:00'
  ],
  [
    'Casablanca, later in the year',
    'Africa/Casablanca',
    '2027-08-20T10:00:00',
    '2027-08-20T11:00:00'
  ],
  [
    'Lord Howe (half-hour summer time)',
    'Australia/Lord_Howe',
    '2027-01-20T09:00:00',
    '2027-01-20T10:00:00'
  ]
]

describe('time-zone matrix: single events', () => {
  it.each(cases)('%s', (_label, tzid, start, end) => {
    const ics = invite(start, end, tzid)
    expect(validateItip(ics, { method: 'REQUEST', from: ME })).toEqual([])
    // What the recipient computes equals what the organizer meant
    expect(startFromMessage(ics)).toBe(wallToUtcIana(wall(start), tzid))
  })
})

describe('time-zone matrix: series', () => {
  // [label, zone, first start, rule, occurrences to check]
  const series: Array<[string, string, string, string, number]> = [
    [
      'Berlin weekly over the autumn change',
      'Europe/Berlin',
      '2027-10-18T09:30:00',
      'FREQ=WEEKLY;COUNT=6',
      6
    ],
    [
      'Berlin weekly over the spring change',
      'Europe/Berlin',
      '2027-03-15T09:30:00',
      'FREQ=WEEKLY;COUNT=6',
      6
    ],
    [
      'Berlin daily over the spring change',
      'Europe/Berlin',
      '2027-03-26T08:00:00',
      'FREQ=DAILY;COUNT=5',
      5
    ],
    [
      'New York weekly between the US and EU changes',
      'America/New_York',
      '2027-03-08T09:00:00',
      'FREQ=WEEKLY;COUNT=5',
      5
    ],
    [
      'Sydney monthly over a year',
      'Australia/Sydney',
      '2027-01-10T09:00:00',
      'FREQ=MONTHLY;COUNT=12',
      12
    ],
    [
      'Berlin yearly for eight years',
      'Europe/Berlin',
      '2027-07-01T09:00:00',
      'FREQ=YEARLY;COUNT=8',
      8
    ],
    [
      'Berlin weekly without an end, first two years',
      'Europe/Berlin',
      '2027-01-04T09:00:00',
      'FREQ=WEEKLY',
      104
    ]
  ]

  it.each(series)('%s', (_label, tzid, start, rrule, count) => {
    const ics = invite(
      start,
      start.replace(
        /T(\d\d):(\d\d)/,
        (_m, h: string, mi: string) => `T${String(Number(h) + 1).padStart(2, '0')}:${mi}`
      ),
      tzid,
      rrule
    )
    expect(validateItip(ics, { method: 'REQUEST', from: ME })).toEqual([])

    const root = new ICAL.Component(ICAL.parse(ics))
    const ev = root.getFirstSubcomponent('vevent')!
    const vtz = root.getFirstSubcomponent('vtimezone')!
    const zone = new ICAL.Timezone({ component: vtz, tzid })
    const first = ev.getFirstPropertyValue('dtstart') as ICAL.Time
    const dtstart = new ICAL.Time(
      {
        year: first.year,
        month: first.month,
        day: first.day,
        hour: first.hour,
        minute: first.minute,
        second: 0,
        isDate: false
      },
      zone
    )
    const it = new ICAL.RecurExpansion({ component: ev, dtstart })
    let checked = 0
    for (let next = it.next(); next && checked < count; next = it.next()) {
      const local = new ICAL.Time(
        {
          year: next.year,
          month: next.month,
          day: next.day,
          hour: next.hour,
          minute: next.minute,
          second: 0,
          isDate: false
        },
        zone
      )
      const utcMs = local.toUnixTime() * 1000
      // Every occurrence keeps its wall time; the VTIMEZONE alone yields the right instant
      expect({ at: local.toString(), offset: zone.utcOffset(local) }).toEqual({
        at: local.toString(),
        offset: offsetAtIana(utcMs, tzid) / 1000
      })
      checked += 1
    }
    expect(checked).toBe(count)
  })
})
