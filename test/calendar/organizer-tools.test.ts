import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import type { CalendarEventInput } from '@shared/calendar-types'
import { createEvent, setCalendarChangedHandler } from '@main/calendar/service'
import { setItipMailer, type ItipMail } from '@main/calendar/mailer'
import { flushItipQueue } from '@main/calendar/organizer'
import { remindGuests, resendInvitation, sendAsInformation } from '@main/calendar/organizer-tools'
import { schedulingInfo } from '@main/calendar/scheduling-info'
import { setAttendeePartstat } from '@main/calendar/itip'
import { closeTestDb, createTestDb, seedAccount } from '../helpers/db'
import { validateItip } from '../helpers/ics-validate'

let db: Database.Database
let calAccount: number
let calId: number
let sent: ItipMail[]

const guest = (
  email: string,
  partstat = 'NEEDS-ACTION'
): CalendarEventInput['attendees'][number] => ({
  email,
  name: null,
  role: 'REQ-PARTICIPANT',
  partstat,
  rsvp: true,
  cutype: 'INDIVIDUAL'
})

const input = (over: Partial<CalendarEventInput> = {}): CalendarEventInput => ({
  calendarId: calId,
  summary: 'Harbour kickoff',
  location: 'Room 3',
  description: null,
  time: {
    allDay: false,
    start: '2099-03-23T10:00:00',
    end: '2099-03-23T11:00:00',
    tzid: 'Europe/Berlin'
  },
  rrule: null,
  status: null,
  transparency: null,
  alarms: [],
  attendees: [guest('ana@partner.example.net'), guest('sven@partner.example.net')],
  organizer: null,
  ...over
})

/** An event I organize whose invitation went out. */
function sentEvent(over: Partial<CalendarEventInput> = {}): number {
  const { objectId } = createEvent(input(over))
  db.prepare('DELETE FROM cal_pending_ops').run()
  flushItipQueue(db, calAccount)
  sent = []
  return objectId
}

/** A guest's answer, as an applied REPLY would leave it in the stored event. */
function answer(objectId: number, email: string, partstat: 'ACCEPTED' | 'DECLINED'): void {
  const obj = db.prepare('SELECT ics FROM cal_objects WHERE id = ?').get(objectId) as {
    ics: string
  }
  const res = setAttendeePartstat(obj.ics, new Set([email]), partstat, null)
  db.prepare('UPDATE cal_objects SET ics = ? WHERE id = ?').run(res.ics, objectId)
}

beforeEach(() => {
  db = createTestDb()
  const mail = seedAccount(db, { email: 'me@mail.example.com' })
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
         VALUES (?, 'https://x.test/cal/p/', 'Work', 'VEVENT')`
      )
      .run(calAccount).lastInsertRowid
  )
  sent = []
  setItipMailer((_account, m) => sent.push(m))
  setCalendarChangedHandler(() => {})
})
afterEach(() => {
  setItipMailer(null)
  setCalendarChangedHandler(() => {})
  closeTestDb(db)
})

describe('remind guests who have not answered', () => {
  it('sends the current invitation, marked as a reminder, only to guests without an answer', () => {
    const id = sentEvent()
    answer(id, 'ana@partner.example.net', 'ACCEPTED')
    const res = remindGuests(db, { objectId: id, message: 'Could you answer by Tuesday?' })
    expect(res.reminded).toEqual(['sven@partner.example.net'])
    expect(sent).toHaveLength(1)
    const mail = sent[0]
    expect(mail.method).toBe('REQUEST')
    expect(mail.to).toEqual(['sven@partner.example.net'])
    expect(mail.subject).toMatch(/^Erinnerung: Harbour kickoff/)
    expect(mail.text).toContain('Could you answer by Tuesday?')
    expect(validateItip(mail.ics, { method: 'REQUEST', from: 'me@mail.example.com' })).toEqual([])
    // Same version: no answer is reset, the guest's program updates in place
    expect(mail.ics).toMatch(/SEQUENCE:0/)
    expect(mail.ics.replace(/\r\n /g, '')).toMatch(/PARTSTAT=ACCEPTED[^\r\n]*ana@partner/)
  })

  it('records when each guest was reminded; a later mail clears it', () => {
    const id = sentEvent()
    remindGuests(db, { objectId: id }, 1_000)
    const info = schedulingInfo(db, { calendarId: calId, objectId: id })
    expect(info.delivery.map((d) => d.remindedAt)).toEqual([1_000, 1_000])
    resendInvitation(db, { objectId: id, email: 'ana@partner.example.net' })
    const after = schedulingInfo(db, { calendarId: calId, objectId: id })
    expect(after.delivery.find((d) => d.email === 'ana@partner.example.net')?.remindedAt).toBeNull()
  })

  it('narrows to the guests asked for, and refuses when all of them answered', () => {
    const id = sentEvent()
    expect(
      remindGuests(db, { objectId: id, emails: ['SVEN@partner.example.net'] }).reminded
    ).toEqual(['sven@partner.example.net'])
    answer(id, 'ana@partner.example.net', 'DECLINED')
    answer(id, 'sven@partner.example.net', 'ACCEPTED')
    expect(() => remindGuests(db, { objectId: id })).toThrow(/answered already|schon geantwortet/)
  })

  it('is refused while the last change waits to go out, and where the server sends', () => {
    const { objectId } = createEvent(input())
    expect(() => remindGuests(db, { objectId })).toThrow(/not been sent yet|noch nicht versendet/)
    const id = sentEvent()
    db.prepare('UPDATE cal_accounts SET auto_schedule = 1').run()
    expect(() => remindGuests(db, { objectId: id })).toThrow(/calendar server|Kalenderserver/)
    expect(sent).toHaveLength(0)
  })

  it('is refused for an event someone else organizes', () => {
    const id = sentEvent({ organizer: { email: 'nora@elsewhere.example.org', name: null } })
    expect(() => remindGuests(db, { objectId: id })).toThrow(/organize|organisierst/)
  })
})

describe('send the invitation again to one guest', () => {
  it('sends the invitation as it stands to that guest only, without the reminder mark', () => {
    const id = sentEvent()
    resendInvitation(db, { objectId: id, email: ' Ana@Partner.example.net ' })
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toEqual(['ana@partner.example.net'])
    expect(sent[0].subject).toMatch(/^Einladung: /)
  })

  it('refuses an address that is not a guest', () => {
    const id = sentEvent()
    expect(() => resendInvitation(db, { objectId: id, email: 'x@other.example.org' })).toThrow(
      /not a guest|kein Gast/
    )
  })
})

describe('send as information (PUBLISH)', () => {
  it('sends the event without its guest list to people who are not guests', () => {
    const id = sentEvent()
    const res = sendAsInformation(db, {
      objectId: id,
      to: ['frontdesk@harbour.example', 'FRONTDESK@harbour.example', 'lena@harbour.example'],
      message: 'For your information'
    })
    expect(res.sent).toEqual(['frontdesk@harbour.example', 'lena@harbour.example'])
    const mail = sent[0]
    expect(mail.method).toBe('PUBLISH')
    expect(mail.subject).toMatch(/^Zur Information: Harbour kickoff/)
    expect(mail.ics).not.toMatch(/ATTENDEE/)
    expect(mail.ics).toMatch(/ORGANIZER[^\r\n]*me@mail\.example\.com/)
    expect(validateItip(mail.ics, { method: 'PUBLISH', from: 'me@mail.example.com' })).toEqual([])
    // Not followed per guest: the people are no guests
    expect(schedulingInfo(db, { calendarId: calId, objectId: id }).delivery).toHaveLength(2)
  })

  it('names me as organizer for my own event without guests, and leaves the stored event alone', () => {
    const { objectId } = createEvent(input({ attendees: [] }))
    sendAsInformation(db, { objectId, to: ['lena@harbour.example'] })
    expect(sent[0].ics).toMatch(/ORGANIZER:mailto:me@mail\.example\.com/)
    const stored = db.prepare('SELECT ics FROM cal_objects WHERE id = ?').get(objectId) as {
      ics: string
    }
    expect(stored.ics).not.toMatch(/ORGANIZER/)
  })

  it('refuses bad, missing or too many addresses, and other people’s events', () => {
    const id = sentEvent()
    expect(() => sendAsInformation(db, { objectId: id, to: ['not an address'] })).toThrow(
      /valid address|gültige Adresse/
    )
    expect(() => sendAsInformation(db, { objectId: id, to: [' '] })).toThrow(/at least|mindestens/)
    const many = Array.from({ length: 51 }, (_, i) => `p${i}@harbour.example`)
    expect(() => sendAsInformation(db, { objectId: id, to: many })).toThrow(/At most|Höchstens/)
    const theirs = sentEvent({ organizer: { email: 'nora@elsewhere.example.org', name: null } })
    expect(() => sendAsInformation(db, { objectId: theirs, to: ['a@harbour.example'] })).toThrow(
      /own events|eigene Termine/
    )
    expect(sent).toHaveLength(0)
  })
})
