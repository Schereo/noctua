import { afterEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import { recordDeclined, type DeclinedInput } from '@main/calendar/declined'
import { DECLINED_STATUS, declinedInstances } from '@main/calendar/declined-grid'
import { closeTestDb, createTestDb } from '../helpers/db'

let open: Database.Database | null = null
function freshDb(): Database.Database {
  open = createTestDb()
  return open
}
afterEach(() => {
  if (open) closeTestDb(open)
  open = null
})

const utc = (iso: string): number => Date.parse(iso)

function declined(over: Partial<DeclinedInput>): DeclinedInput {
  return {
    uid: 'one@noctua.example',
    recurrenceId: null,
    ics: '',
    summary: 'Budget review',
    organizer: 'ada@noctua.example',
    organizerName: 'Ada',
    startUtc: utc('2099-03-10T09:00:00Z'),
    endUtc: utc('2099-03-10T10:00:00Z'),
    allDay: false,
    startDay: null,
    endDay: null,
    repeats: false,
    myAddress: 'me@noctua.example',
    mailAccountId: null,
    calendarId: null,
    ...over
  }
}

const WEEKLY = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Noctua//Test//EN',
  'METHOD:REQUEST',
  'BEGIN:VEVENT',
  'UID:weekly@noctua.example',
  'DTSTAMP:20990101T000000Z',
  'DTSTART:20990302T090000Z',
  'DTEND:20990302T093000Z',
  'RRULE:FREQ=WEEKLY;COUNT=4',
  'SUMMARY:Weekly sync',
  'END:VEVENT',
  'END:VCALENDAR'
].join('\r\n')

describe('declined events in the calendar grid', () => {
  it('returns a declined event inside the window, marked declined and read-only', () => {
    const db = freshDb()
    recordDeclined(db, declined({}))
    const out = declinedInstances(db, {
      rangeStart: utc('2099-03-09T00:00:00Z'),
      rangeEnd: utc('2099-03-16T00:00:00Z'),
      tz: 'UTC'
    })
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({
      summary: 'Budget review',
      status: DECLINED_STATUS,
      readOnly: true,
      pending: false,
      startUtc: utc('2099-03-10T09:00:00Z')
    })
    // Negative ids keep these apart from calendar objects
    expect(out[0].objectId).toBeLessThan(0)
    expect(out[0].key).toBe(`${out[0].objectId}:`)
  })

  it('leaves out what lies outside the window', () => {
    const db = freshDb()
    recordDeclined(db, declined({}))
    expect(
      declinedInstances(db, {
        rangeStart: utc('2099-03-16T00:00:00Z'),
        rangeEnd: utc('2099-03-23T00:00:00Z'),
        tz: 'UTC'
      })
    ).toEqual([])
    expect(declinedInstances(db, { rangeStart: 5, rangeEnd: 5 })).toEqual([])
  })

  it('shows every meeting of a declined series that falls in the window', () => {
    const db = freshDb()
    recordDeclined(
      db,
      declined({
        uid: 'weekly@noctua.example',
        ics: WEEKLY,
        summary: 'Weekly sync',
        startUtc: utc('2099-03-02T09:00:00Z'),
        endUtc: utc('2099-03-02T09:30:00Z'),
        repeats: true
      })
    )
    const out = declinedInstances(db, {
      rangeStart: utc('2099-03-08T00:00:00Z'),
      rangeEnd: utc('2099-03-22T00:00:00Z'),
      tz: 'UTC'
    })
    expect(out.map((e) => e.startUtc)).toEqual([
      utc('2099-03-09T09:00:00Z'),
      utc('2099-03-16T09:00:00Z')
    ])
    expect(out.every((e) => e.recurring && e.status === DECLINED_STATUS)).toBe(true)
    expect(new Set(out.map((e) => e.key)).size).toBe(2)
  })

  it('places an all-day event by its days', () => {
    const db = freshDb()
    recordDeclined(
      db,
      declined({
        uid: 'day@noctua.example',
        allDay: true,
        startUtc: utc('2099-03-12T00:00:00Z'),
        endUtc: utc('2099-03-13T00:00:00Z'),
        startDay: '2099-03-12',
        endDay: '2099-03-13'
      })
    )
    const week = { rangeStart: utc('2099-03-09T00:00:00Z'), rangeEnd: utc('2099-03-16T00:00:00Z') }
    expect(declinedInstances(db, { ...week, tz: 'UTC' })).toHaveLength(1)
    expect(
      declinedInstances(db, {
        rangeStart: utc('2099-03-13T00:00:00Z'),
        rangeEnd: utc('2099-03-14T00:00:00Z'),
        tz: 'UTC'
      })
    ).toEqual([])
  })

  it('skips a series whose stored invitation cannot be read', () => {
    const db = freshDb()
    recordDeclined(
      db,
      declined({ uid: 'bad@noctua.example', ics: 'not a calendar', repeats: true })
    )
    expect(
      declinedInstances(db, {
        rangeStart: utc('2099-03-09T00:00:00Z'),
        rangeEnd: utc('2099-03-16T00:00:00Z')
      })
    ).toEqual([])
  })
})
