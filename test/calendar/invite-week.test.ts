import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import { daysAround } from '@main/calendar/invite-week'
import { createEvent, setCalendarChangedHandler } from '@main/calendar/service'
import { closeTestDb, createTestDb } from '../helpers/db'

// The user's days around an invitation that takes whole days (the week strip).

const TZ = 'Europe/Berlin'
let db: Database.Database
let calId: number

beforeEach(() => {
  db = createTestDb()
  const account = Number(
    db
      .prepare(
        `INSERT INTO cal_accounts (name, server_url, home_url, username, created_at)
         VALUES ('T', 'https://x.test/', 'https://x.test/cal/', 'me@noctua.example', 1)`
      )
      .run().lastInsertRowid
  )
  calId = Number(
    db
      .prepare(
        `INSERT INTO calendars (account_id, url, display_name, components)
         VALUES (?, 'https://x.test/cal/p/', 'Privat', 'VEVENT')`
      )
      .run(account).lastInsertRowid
  )
  setCalendarChangedHandler(() => {})
})
afterEach(() => closeTestDb(db))

function timed(summary: string, start: string, end: string): number {
  return createEvent(
    {
      calendarId: calId,
      summary,
      location: null,
      description: null,
      time: { allDay: false, start, end, tzid: TZ },
      rrule: null,
      status: null,
      transparency: null,
      alarms: [],
      attendees: [],
      organizer: null
    },
    db
  ).objectId
}

const allDay = (startDay: string, endDay: string): Parameters<typeof daysAround>[1] => ({
  start_utc: Date.parse(`${startDay}T00:00:00Z`),
  end_utc: Date.parse(`${endDay}T00:00:00Z`),
  all_day: 1,
  start_day: startDay,
  end_day: endDay
})

describe('days around a whole-day invitation', () => {
  it('is not used for an event of hours', () => {
    expect(
      daysAround(
        db,
        {
          start_utc: Date.parse('2027-01-05T09:00:00Z'),
          end_utc: Date.parse('2027-01-05T10:00:00Z'),
          all_day: 0,
          start_day: null,
          end_day: null
        },
        null,
        TZ
      )
    ).toBeNull()
  })

  it('gives the one day of an all-day event with what is on it', () => {
    timed('Standup', '2027-01-08T08:30:00', '2027-01-08T08:45:00')
    timed('Other day', '2027-01-09T08:30:00', '2027-01-09T08:45:00')
    const week = daysAround(db, allDay('2027-01-08', '2027-01-09'), null, TZ)!
    expect(week.days).toHaveLength(1)
    expect(week.days[0]).toMatchObject({ day: '2027-01-08', inEvent: true, count: 1 })
    expect(week.days[0].events[0].summary).toBe('Standup')
    expect(week.daysBeyond).toBe(0)
  })

  it('shows several days in their week, Monday first, with the event’s days marked', () => {
    const dentist = timed('Dentist', '2027-01-05T10:00:00', '2027-01-05T11:00:00')
    timed('Late', '2027-01-07T23:30:00', '2027-01-08T00:30:00')
    // Tue 5 to Wed 6 January 2027
    const week = daysAround(db, allDay('2027-01-05', '2027-01-07'), null, TZ)!
    expect(week.days.map((d) => d.day)).toEqual([
      '2027-01-04',
      '2027-01-05',
      '2027-01-06',
      '2027-01-07',
      '2027-01-08',
      '2027-01-09',
      '2027-01-10'
    ])
    expect(week.days.map((d) => d.inEvent)).toEqual([false, true, true, false, false, false, false])
    expect(week.days.map((d) => d.count)).toEqual([0, 1, 0, 1, 1, 0, 0])
    // The event itself, once it is in the calendar, is not one of the user's other events
    expect(daysAround(db, allDay('2027-01-05', '2027-01-07'), dentist, TZ)!.days[1].count).toBe(0)
  })

  it('treats a timed event of 24 hours or more by the days it touches', () => {
    const week = daysAround(
      db,
      {
        start_utc: Date.parse('2027-01-08T17:00:00Z'),
        end_utc: Date.parse('2027-01-10T11:00:00Z'),
        all_day: 0,
        start_day: null,
        end_day: null
      },
      null,
      TZ
    )!
    expect(week.days.filter((d) => d.inEvent).map((d) => d.day)).toEqual([
      '2027-01-08',
      '2027-01-09',
      '2027-01-10'
    ])
  })

  it('shows two weeks at most and tells how many days lie beyond', () => {
    const week = daysAround(db, allDay('2027-01-06', '2027-01-25'), null, TZ)!
    expect(week.days).toHaveLength(14)
    expect(week.days[0].day).toBe('2027-01-04')
    // Shown through Sun 17; the event's last day is Sun 24
    expect(week.daysBeyond).toBe(7)
  })
})
