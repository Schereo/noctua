import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import { joinLinks } from '@main/calendar/join-link'
import { createEvent, setCalendarChangedHandler } from '@main/calendar/service'
import { closeTestDb, createTestDb, seedAccount } from '../helpers/db'

let db: Database.Database
let calId: number

beforeEach(() => {
  db = createTestDb()
  const mail = seedAccount(db, { email: 'me@mail.example.com' })
  const account = Number(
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
      .run(account).lastInsertRowid
  )
  setCalendarChangedHandler(() => {})
})
afterEach(() => closeTestDb(db))

const event = (over: Record<string, unknown>): number =>
  createEvent({
    calendarId: calId,
    summary: 'Sync',
    location: null,
    description: null,
    time: {
      allDay: false,
      start: '2099-03-23T09:00:00',
      end: '2099-03-23T10:00:00',
      tzid: 'Europe/Berlin'
    },
    rrule: null,
    status: null,
    transparency: null,
    alarms: [],
    attendees: [],
    organizer: null,
    ...over
  }).objectId

describe('join links for the agenda and reminders', () => {
  it('gives the meeting address of a known service, in the order asked', () => {
    const zoom = event({ conference: 'https://us02web.zoom.us/j/88123456789' })
    const none = event({})
    expect(
      joinLinks(db, [
        { objectId: none, recurrenceId: null },
        { objectId: zoom, recurrenceId: null },
        { objectId: 9999, recurrenceId: null }
      ])
    ).toEqual([null, 'https://us02web.zoom.us/j/88123456789', null])
  })

  it('never offers an address on an unknown host or one that is not https', () => {
    const unknown = event({ conference: 'https://meet.unknown-host.example/room' })
    const notes = event({ description: 'Slides: https://files.example.org/deck.pdf' })
    expect(
      joinLinks(db, [
        { objectId: unknown, recurrenceId: null },
        { objectId: notes, recurrenceId: null }
      ])
    ).toEqual([null, null])
  })
})
