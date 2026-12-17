import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import ICAL from 'ical.js'
import type { CalendarEventInput } from '@shared/calendar-types'
import {
  createEvent,
  deleteEvent,
  setCalendarChangedHandler,
  updateEvent
} from '@main/calendar/service'
import { flushItipQueue } from '@main/calendar/organizer'
import { setItipMailer, type ItipMail } from '@main/calendar/mailer'
import { setSetting } from '@main/db'
import { validateItip } from '../helpers/ics-validate'
import { closeTestDb, createTestDb, seedAccount } from '../helpers/db'

let db: Database.Database
let calAccount: number
let calId: number
let sent: Array<{ account: number; mail: ItipMail }>

const attendee = (email: string): CalendarEventInput['attendees'][number] => ({
  email,
  name: null,
  role: 'REQ-PARTICIPANT',
  partstat: 'NEEDS-ACTION',
  rsvp: true,
  cutype: 'INDIVIDUAL'
})

const input = (over: Partial<CalendarEventInput> = {}): CalendarEventInput => ({
  calendarId: calId,
  summary: 'Planung',
  location: 'Büro',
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
  attendees: [attendee('bob@partner.example.net'), attendee('carla@partner.example.net')],
  organizer: null,
  ...over
})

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
         VALUES (?, 'https://x.test/cal/p/', 'Privat', 'VEVENT')`
      )
      .run(calAccount).lastInsertRowid
  )
  sent = []
  setItipMailer((account, m) => sent.push({ account, mail: m }))
  setCalendarChangedHandler(() => {})
})
afterEach(() => {
  setItipMailer(null)
  setCalendarChangedHandler(() => {})
  closeTestDb(db)
})

/** Simulates the successful PUT: ops gone, objects transferred. */
const clearOps = (): void => {
  db.prepare('DELETE FROM cal_pending_ops').run()
  db.prepare('UPDATE cal_objects SET pending_op = NULL, etag = ?').run('"e"')
}
const ev = (ics: string): ICAL.Component =>
  new ICAL.Component(ICAL.parse(ics)).getFirstSubcomponent('vevent')!

describe('Organisator-Einladungen ohne Server-Scheduling', () => {
  it('Organisator wird der Nutzer; REQUEST geht erst nach erfolgreichem PUT raus', () => {
    createEvent(input())
    const obj = db.prepare('SELECT ics FROM cal_objects').get() as { ics: string }
    expect(obj.ics).toMatch(/ORGANIZER.*me@mail\.example\.com/)
    expect(flushItipQueue(db, calAccount)).toBe(0) // PUT still pending
    expect(sent).toHaveLength(0)
    clearOps()
    expect(flushItipQueue(db, calAccount)).toBe(1)
    const { mail, account } = sent[0]
    expect(account).toBeGreaterThan(0)
    expect(mail.method).toBe('REQUEST')
    expect(mail.to.sort()).toEqual(['bob@partner.example.net', 'carla@partner.example.net'])
    expect(mail.ics).toContain('METHOD:REQUEST')
    expect(mail.subject).toContain('Planung')
    expect(flushItipQueue(db, calAccount)).toBe(0) // not twice
  })

  it('endgültig gescheiterter PUT: keine Einladung', () => {
    createEvent(input())
    db.prepare(`UPDATE cal_pending_ops SET status = 'dead'`).run()
    expect(flushItipQueue(db, calAccount)).toBe(0)
    expect(sent).toHaveLength(0)
    expect(db.prepare('SELECT count(*) c FROM cal_itip_queue').get()).toEqual({ c: 0 })
  })

  it('Server-Scheduling: nur PUT, keine eigene Mail (kein Doppelversand)', () => {
    db.prepare('UPDATE cal_accounts SET auto_schedule = 1').run()
    createEvent(input())
    clearOps()
    expect(flushItipQueue(db, calAccount)).toBe(0)
    expect(sent).toHaveLength(0)
  })

  it('notifyAttendees=false unterdrückt die Mail', () => {
    createEvent(input(), db, undefined, { notifyAttendees: false })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(0)
  })

  it('ohne Teilnehmer oder mit fremdem Organisator: keine Mail', () => {
    createEvent(input({ attendees: [] }))
    createEvent(input({ organizer: { email: 'chef@other.example.com', name: null } }))
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(0)
  })

  it('wesentliche Änderung: REQUEST mit höherer SEQUENCE und PARTSTAT-Reset', () => {
    const { objectId } = createEvent(input())
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    db.prepare(
      `UPDATE cal_objects SET ics = replace(ics, 'PARTSTAT=NEEDS-ACTION', 'PARTSTAT=ACCEPTED')`
    ).run()
    updateEvent(objectId, 'all', null, {
      time: {
        allDay: false,
        start: '2099-03-23T11:00:00',
        end: '2099-03-23T12:00:00',
        tzid: 'Europe/Berlin'
      }
    })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(1)
    const e = ev(sent[0].mail.ics)
    expect(e.getFirstPropertyValue('sequence')).toBe(1)
    for (const p of e.getAllProperties('attendee'))
      expect(p.getParameter('partstat')).toBe('NEEDS-ACTION')
  })

  it('unwesentliche Änderung (Beschreibung): keine Mail, SEQUENCE bleibt', () => {
    const { objectId } = createEvent(input())
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    updateEvent(objectId, 'all', null, { description: 'neu' })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(0)
    const obj = db.prepare('SELECT sequence FROM cal_objects').get() as { sequence: number }
    expect(obj.sequence).toBe(0)
  })

  it('entfernter Teilnehmer bekommt CANCEL, neuer Teilnehmer REQUEST', () => {
    const { objectId } = createEvent(input())
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    updateEvent(objectId, 'all', null, {
      attendees: [attendee('carla@partner.example.net'), attendee('dora@partner.example.net')]
    })
    clearOps()
    flushItipQueue(db, calAccount)
    const req = sent.find((s) => s.mail.method === 'REQUEST')!
    const cancel = sent.find((s) => s.mail.method === 'CANCEL')!
    expect(req.mail.to).toEqual(['dora@partner.example.net'])
    expect(cancel.mail.to).toEqual(['bob@partner.example.net'])
    expect(ev(cancel.mail.ics).getAllProperties('attendee')).toHaveLength(1)
  })

  it('Löschen: CANCEL an alle; nie übertragener Termin: nichts', () => {
    const a = createEvent(input())
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    deleteEvent(a.objectId, 'all', null)
    expect(flushItipQueue(db, calAccount)).toBe(0) // DELETE still pending
    db.prepare('DELETE FROM cal_pending_ops').run()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(1)
    expect(sent[0].mail.method).toBe('CANCEL')
    expect(sent[0].mail.to).toHaveLength(2)
    expect(ev(sent[0].mail.ics).getFirstPropertyValue('status')).toBe('CANCELLED')

    sent.length = 0
    const b = createEvent(input({ summary: 'Nie gesendet' }))
    deleteEvent(b.objectId, 'all', null)
    db.prepare('DELETE FROM cal_pending_ops').run()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(0)
  })

  it('Mailer noch nicht bereit: Zeile bleibt für den nächsten Durchlauf', () => {
    createEvent(input())
    clearOps()
    setItipMailer(null)
    expect(flushItipQueue(db, calAccount)).toBe(0)
    expect(db.prepare('SELECT count(*) c FROM cal_itip_queue').get()).toEqual({ c: 1 })
    setItipMailer((account, m) => sent.push({ account, mail: m }))
    expect(flushItipQueue(db, calAccount)).toBe(1)
  })
})

describe('updates for changes guests can see', () => {
  const created = (over: Partial<CalendarEventInput> = {}): number => {
    const { objectId } = createEvent(input(over))
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    return objectId
  }
  const flush = (): void => {
    clearOps()
    flushItipQueue(db, calAccount)
  }
  const accept = (objectId: number, email: string): void => {
    const row = db.prepare('SELECT ics FROM cal_objects WHERE id = ?').get(objectId) as {
      ics: string
    }
    const root = new ICAL.Component(ICAL.parse(row.ics))
    for (const p of root.getFirstSubcomponent('vevent')!.getAllProperties('attendee')) {
      if (String(p.getFirstValue()).endsWith(email)) p.setParameter('partstat', 'ACCEPTED')
    }
    db.prepare('UPDATE cal_objects SET ics = ? WHERE id = ?').run(root.toString(), objectId)
  }
  const partstats = (ics: string): string[] =>
    ev(ics)
      .getAllProperties('attendee')
      .map((p) => String(p.getParameter('partstat')))

  it('asks by default: a new title or note is saved without a mail unless the editor says send', () => {
    const id = created()
    updateEvent(id, 'all', null, { summary: 'Planung Q3' })
    flush()
    expect(sent).toHaveLength(0)
    updateEvent(id, 'all', null, { description: 'Agenda folgt' }, db, undefined, {
      notifyAttendees: true
    })
    flush()
    expect(sent).toHaveLength(1)
  })

  it('sends title, notes and place to every guest and keeps their answers', () => {
    const id = created()
    accept(id, 'bob@partner.example.net')
    updateEvent(
      id,
      'all',
      null,
      { summary: 'Planung Q3', description: 'Agenda folgt' },
      db,
      undefined,
      { notifyAttendees: true }
    )
    flush()
    expect(sent).toHaveLength(1)
    const { mail } = sent[0]
    expect(mail.method).toBe('REQUEST')
    expect(mail.to.sort()).toEqual(['bob@partner.example.net', 'carla@partner.example.net'])
    expect(mail.subject).toBe('Aktualisierte Einladung: Planung Q3')
    expect(mail.text).toContain('Planung') // the previous title
    expect(mail.html).toContain('Planung Q3')
    // Same SEQUENCE, newer DTSTAMP: an update that does not reschedule (RFC 5546 §2.1.4)
    expect(ev(mail.ics).getFirstPropertyValue('sequence')).toBe(0)
    expect(partstats(mail.ics)).toContain('ACCEPTED')
    expect(validateItip(mail.ics, { method: 'REQUEST', from: 'me@mail.example.com' })).toEqual([])
  })

  it('sends automatically when the setting says so, and never with notifyAttendees=false', () => {
    setSetting('calendar.guestUpdates', 'auto')
    const id = created()
    updateEvent(id, 'all', null, { location: 'Café' })
    flush()
    expect(sent).toHaveLength(1)
    expect(sent[0].mail.text).toContain('Büro')
    sent.length = 0
    updateEvent(id, 'all', null, { summary: 'Still' }, db, undefined, { notifyAttendees: false })
    flush()
    expect(sent).toHaveLength(0)
  })

  it('always sends a new time, resets the answers and asks again', () => {
    const id = created()
    accept(id, 'bob@partner.example.net')
    updateEvent(id, 'all', null, {
      time: {
        allDay: false,
        start: '2099-03-24T09:00:00',
        end: '2099-03-24T10:00:00',
        tzid: 'Europe/Berlin'
      }
    })
    flush()
    expect(sent).toHaveLength(1)
    expect(ev(sent[0].mail.ics).getFirstPropertyValue('sequence')).toBe(1)
    expect(partstats(sent[0].mail.ics)).toEqual(['NEEDS-ACTION', 'NEEDS-ACTION'])
    expect(sent[0].mail.text).toMatch(/23\. März 2099/) // the previous date
  })

  it('invites an added guest only, when nothing else is sent', () => {
    const id = created()
    updateEvent(id, 'all', null, {
      summary: 'Planung Q3',
      attendees: [
        attendee('bob@partner.example.net'),
        attendee('carla@partner.example.net'),
        attendee('dora@partner.example.net')
      ]
    })
    flush()
    expect(sent).toHaveLength(1)
    expect(sent[0].mail.to).toEqual(['dora@partner.example.net'])
    expect(sent[0].mail.subject).toBe('Einladung: Planung Q3')
  })

  it('a moved event with a new guest: invitation to the new one, update to the others', () => {
    const id = created()
    updateEvent(id, 'all', null, {
      time: {
        allDay: false,
        start: '2099-03-24T09:00:00',
        end: '2099-03-24T10:00:00',
        tzid: 'Europe/Berlin'
      },
      attendees: [
        attendee('bob@partner.example.net'),
        attendee('carla@partner.example.net'),
        attendee('dora@partner.example.net')
      ]
    })
    flush()
    expect(sent).toHaveLength(2)
    const invite = sent.find((s) => s.mail.subject.startsWith('Einladung'))!
    const update = sent.find((s) => s.mail.subject.startsWith('Aktualisierte Einladung'))!
    expect(invite.mail.to).toEqual(['dora@partner.example.net'])
    expect(update.mail.to.sort()).toEqual(['bob@partner.example.net', 'carla@partner.example.net'])
    expect(invite.mail.ics).toBe(update.mail.ics)
  })

  it('carries the personal message in the mail and as COMMENT, not in the stored event', () => {
    createEvent(input(), db, undefined, { message: '  Bitte pünktlich.  ' })
    flush()
    expect(sent[0].mail.text).toContain('Bitte pünktlich.')
    expect(sent[0].mail.html).toContain('Bitte pünktlich.')
    expect(ev(sent[0].mail.ics).getFirstPropertyValue('comment')).toBe('Bitte pünktlich.')
    const stored = db.prepare('SELECT ics FROM cal_objects').get() as { ics: string }
    expect(stored.ics).not.toContain('pünktlich')
  })

  it('carries the message of a cancellation', () => {
    const id = created()
    deleteEvent(id, 'all', null, db, undefined, { message: 'Leider krank.' })
    db.prepare('DELETE FROM cal_pending_ops').run()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(1)
    expect(sent[0].mail.subject).toBe('Termin abgesagt: Planung')
    expect(sent[0].mail.text).toContain('Leider krank.')
    expect(ev(sent[0].mail.ics).getFirstPropertyValue('comment')).toBe('Leider krank.')
    expect(
      validateItip(sent[0].mail.ics, { method: 'CANCEL', from: 'me@mail.example.com' })
    ).toEqual([])
  })

  it('a moved single occurrence asks its guests again', () => {
    const id = created({ rrule: 'FREQ=WEEKLY;COUNT=4' })
    accept(id, 'bob@partner.example.net')
    updateEvent(id, 'this', '2099-03-30T07:00:00Z', {
      time: {
        allDay: false,
        start: '2099-03-30T11:00:00',
        end: '2099-03-30T12:00:00',
        tzid: 'Europe/Berlin'
      }
    })
    flush()
    expect(sent).toHaveLength(1)
    const root = new ICAL.Component(ICAL.parse(sent[0].mail.ics))
    const moved = root.getAllSubcomponents('vevent').find((e) => e.hasProperty('recurrence-id'))!
    const answers = moved.getAllProperties('attendee').map((p) => p.getParameter('partstat'))
    expect(answers.filter((p) => p === 'NEEDS-ACTION')).toHaveLength(2)
  })
})

describe('who sends invitations', () => {
  it('Noctua sends although the server could, and tells the server not to', () => {
    db.prepare(`UPDATE cal_accounts SET auto_schedule = 1, itip_sender = 'noctua'`).run()
    createEvent(input())
    const stored = db.prepare('SELECT ics FROM cal_objects').get() as { ics: string }
    const agents = ev(stored.ics)
      .getAllProperties('attendee')
      .map((p) => p.getParameter('schedule-agent'))
    expect(agents.filter((a) => a === 'CLIENT')).toHaveLength(2)
    clearOps()
    expect(flushItipQueue(db, calAccount)).toBe(1)
    // An instruction to our server, not something guests should receive
    expect(sent[0].mail.ics).not.toMatch(/SCHEDULE-AGENT/i)
  })

  it('the server sends when it can and nothing else was chosen', () => {
    db.prepare(`UPDATE cal_accounts SET auto_schedule = 1, itip_sender = 'server'`).run()
    createEvent(input())
    const stored = db.prepare('SELECT ics FROM cal_objects').get() as { ics: string }
    expect(stored.ics).not.toMatch(/SCHEDULE-AGENT/i)
    clearOps()
    expect(flushItipQueue(db, calAccount)).toBe(0)
  })
})

it('sends to all still-invited guests after two offline saves', () => {
  const { objectId } = createEvent(input())
  updateEvent(objectId, 'all', null, {
    attendees: [...input().attendees, attendee('dora@partner.example.net')]
  })
  clearOps()
  flushItipQueue(db, calAccount)
  expect(sent.flatMap((s) => s.mail.to).sort()).toEqual([
    'bob@partner.example.net',
    'carla@partner.example.net',
    'dora@partner.example.net'
  ])
})

it('keeps unsent invitations only for remaining guests and avoids duplicates after rescheduling', () => {
  const { objectId } = createEvent(input())
  updateEvent(objectId, 'all', null, { attendees: [attendee('bob@partner.example.net')] })
  clearOps()
  flushItipQueue(db, calAccount)
  expect(sent.filter((s) => s.mail.method === 'REQUEST').flatMap((s) => s.mail.to)).toEqual([
    'bob@partner.example.net'
  ])
  sent.length = 0
  updateEvent(objectId, 'all', null, { attendees: input().attendees })
  updateEvent(objectId, 'all', null, {
    time: { ...input().time, start: '2099-03-23T12:00:00', end: '2099-03-23T13:00:00' }
  })
  clearOps()
  flushItipQueue(db, calAccount)
  expect(sent.flatMap((s) => s.mail.to).sort()).toEqual([
    'bob@partner.example.net',
    'carla@partner.example.net'
  ])
})

it.each([true, false])(
  'can switch existing events back to server scheduling (synced=%s)',
  (synced) => {
    db.prepare("UPDATE cal_accounts SET auto_schedule=1,itip_sender='noctua'").run()
    const { objectId } = createEvent(input())
    if (synced) {
      clearOps()
      flushItipQueue(db, calAccount)
    }
    db.prepare("UPDATE cal_accounts SET itip_sender='server'").run()
    updateEvent(objectId, 'all', null, {
      time: { ...input().time, start: '2099-03-23T12:00:00', end: '2099-03-23T13:00:00' }
    })
    clearOps()
    expect(flushItipQueue(db, calAccount)).toBe(0)
    expect(
      ev((db.prepare('SELECT ics FROM cal_objects').get() as { ics: string }).ics)
        .getFirstProperty('attendee')!
        .getParameter('schedule-agent')
    ).not.toBe('CLIENT')
  }
)

it('sends an update for a second edit to one occurrence', () => {
  const { objectId } = createEvent(input({ rrule: 'FREQ=WEEKLY;COUNT=4' }))
  clearOps()
  flushItipQueue(db, calAccount)
  updateEvent(objectId, 'this', '2099-03-30T07:00:00Z', { summary: 'Title B' }, db, undefined, {
    notifyAttendees: true
  })
  clearOps()
  expect(flushItipQueue(db, calAccount)).toBe(1)
  updateEvent(objectId, 'this', '2099-03-30T07:00:00Z', { summary: 'Title C' }, db, undefined, {
    notifyAttendees: true
  })
  clearOps()
  expect(flushItipQueue(db, calAccount)).toBe(1)
  expect(sent.at(-1)?.mail.subject).toContain('Title C')
  expect(sent.at(-1)?.mail.text).toContain('Title B')
})

it('does not report a new time when only the title of one occurrence changes', () => {
  const { objectId } = createEvent(input({ rrule: 'FREQ=WEEKLY;COUNT=4' }))
  clearOps()
  flushItipQueue(db, calAccount)
  sent.length = 0
  updateEvent(objectId, 'this', '2099-03-30T07:00:00Z', { summary: 'Title B' }, db, undefined, {
    notifyAttendees: true
  })
  clearOps()
  expect(flushItipQueue(db, calAccount)).toBe(1)
  const first = sent.at(-1)!.mail.text
  expect(first).toContain('Vorher: Planung')
  expect(first).toContain('Montag, 30. März 2099, 09:00 – 10:00')
  expect(first).not.toContain('23. März')
  expect(first).not.toContain('Zeit und Titel')
  expect(first).not.toContain('Vorher: Montag')
  // The second edit compares against the exception the first one created
  updateEvent(objectId, 'this', '2099-03-30T07:00:00Z', { location: 'Raum 2' }, db, undefined, {
    notifyAttendees: true
  })
  clearOps()
  flushItipQueue(db, calAccount)
  const second = sent.at(-1)!.mail.text
  expect(second).toContain('Vorher: Büro')
  expect(second).not.toContain('Vorher: Planung')
  expect(second).not.toContain('23. März')
})

describe('guests whose first invitation is still waiting', () => {
  const later = { ...input().time, start: '2099-03-23T12:00:00', end: '2099-03-23T13:00:00' }

  it('sends them the invitation as the event is now, not an update', () => {
    const { objectId } = createEvent(input(), db, undefined, { message: 'Bitte pünktlich.' })
    updateEvent(objectId, 'all', null, { time: later })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(1)
    const mail = sent[0].mail
    expect(mail.to.sort()).toEqual(['bob@partner.example.net', 'carla@partner.example.net'])
    expect(mail.subject).toBe('Einladung: Planung')
    expect(mail.text).toContain('12:00 – 13:00')
    expect(mail.text).not.toContain('Vorher')
    // The message written for the invitation still goes with it
    expect(mail.text).toContain('Bitte pünktlich.')
    expect(ev(mail.ics).getFirstPropertyValue('comment')).toBe('Bitte pünktlich.')
    expect(validateItip(mail.ics, { method: 'REQUEST', from: 'me@mail.example.com' })).toEqual([])
  })

  it('sends no cancellation to a guest who was removed before the invitation went out', () => {
    const { objectId } = createEvent(input())
    updateEvent(objectId, 'all', null, { attendees: [attendee('bob@partner.example.net')] })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent.map((s) => [s.mail.method, s.mail.to])).toEqual([
      ['REQUEST', ['bob@partner.example.net']]
    ])
    expect(sent[0].mail.ics).not.toContain('carla@')
  })

  it('still cancels for a guest who had the invitation', () => {
    const { objectId } = createEvent(input())
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    updateEvent(objectId, 'all', null, { attendees: [attendee('bob@partner.example.net')] })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent.map((s) => [s.mail.method, s.mail.to])).toEqual([
      ['CANCEL', ['carla@partner.example.net']]
    ])
  })

  it('a quiet edit still brings the waiting invitation up to date, and drops a removed guest', () => {
    const { objectId } = createEvent(input())
    updateEvent(
      objectId,
      'all',
      null,
      { summary: 'Planung Q2', attendees: [attendee('bob@partner.example.net')] },
      db,
      undefined,
      { notifyAttendees: false }
    )
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent.map((s) => [s.mail.method, s.mail.to, s.mail.subject])).toEqual([
      ['REQUEST', ['bob@partner.example.net'], 'Einladung: Planung Q2']
    ])
  })

  it('describes the whole series after an edit of one occurrence', () => {
    const { objectId } = createEvent(input({ rrule: 'FREQ=WEEKLY;COUNT=4' }))
    updateEvent(objectId, 'this', '2099-03-30T07:00:00Z', { summary: 'Planung (lang)' })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(1)
    expect(sent[0].mail.subject).toBe('Einladung: Planung')
    expect(sent[0].mail.text).toContain('23. März 2099')
    expect(sent[0].mail.ics).toContain('Planung (lang)')
  })

  it('a waiting invitation leaves out a deleted meeting, and its guests get no cancellation', () => {
    const { objectId } = createEvent(input({ rrule: 'FREQ=WEEKLY;COUNT=4' }))
    clearOps()
    deleteEvent(objectId, 'this', '2099-03-30T07:00:00Z')
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent.map((s) => s.mail.method)).toEqual(['REQUEST'])
    expect(sent[0].mail.ics).toMatch(/EXDATE[^\r\n]*20990330T090000/)
    expect(sent[0].mail.subject).toBe('Einladung: Planung')
  })

  it('deleting the event before the invitation went out sends nothing', () => {
    const { objectId } = createEvent(input())
    clearOps()
    deleteEvent(objectId, 'all', null, db, undefined, { notifyAttendees: false })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(0)
  })

  it('cancels only for guests who had the invitation', () => {
    const { objectId } = createEvent(input())
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    updateEvent(objectId, 'all', null, {
      attendees: [...input().attendees, attendee('dora@partner.example.net')]
    })
    deleteEvent(objectId, 'all', null)
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(1)
    expect(sent[0].mail.method).toBe('CANCEL')
    expect(sent[0].mail.to.sort()).toEqual(['bob@partner.example.net', 'carla@partner.example.net'])
    expect(sent[0].mail.ics).not.toContain('dora@')
    expect(
      validateItip(sent[0].mail.ics, { method: 'CANCEL', from: 'me@mail.example.com' })
    ).toEqual([])
  })
})

describe('an update that is still waiting when the event is edited again', () => {
  const later = { ...input().time, start: '2099-03-23T12:00:00', end: '2099-03-23T13:00:00' }
  const synced = (): number => {
    const { objectId } = createEvent(input())
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    return objectId
  }

  it('goes out with the event as it is now after a quiet edit, and names both changes', () => {
    const id = synced()
    updateEvent(id, 'all', null, { time: later })
    updateEvent(id, 'all', null, { summary: 'Planung Q2' }, db, undefined, {
      notifyAttendees: false
    })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(1)
    const mail = sent[0].mail
    expect(mail.to.sort()).toEqual(['bob@partner.example.net', 'carla@partner.example.net'])
    expect(ev(mail.ics).getFirstPropertyValue('summary')).toBe('Planung Q2')
    expect(mail.subject).toContain('Planung Q2')
    expect(mail.text).toContain('12:00 – 13:00')
    expect(mail.text).toContain('09:00 – 10:00')
    expect(mail.text).toContain('Vorher: Planung')
    expect(validateItip(mail.ics, { method: 'REQUEST', from: 'me@mail.example.com' })).toEqual([])
  })

  it('still asks for a new answer when a later edit only changes the title', () => {
    const id = synced()
    updateEvent(id, 'all', null, { time: later })
    const first = db.prepare('SELECT subject, body FROM cal_itip_queue').get() as {
      subject: string
      body: string
    }
    updateEvent(id, 'all', null, { summary: 'Planung Q2' }, db, undefined, {
      notifyAttendees: true
    })
    const rows = db.prepare('SELECT subject, body, needs_answer FROM cal_itip_queue').all() as {
      subject: string
      body: string
      needs_answer: number
    }[]
    expect(rows).toHaveLength(1)
    expect(rows[0].needs_answer).toBe(1)
    expect(rows[0].subject).toBe(first.subject.replace('Planung', 'Planung Q2'))
  })

  it('names what changed since the guests last heard, not since the unsent edit', () => {
    const id = synced()
    updateEvent(id, 'all', null, { location: 'Raum 2' }, db, undefined, { notifyAttendees: true })
    updateEvent(id, 'all', null, { location: 'Raum 3' }, db, undefined, { notifyAttendees: true })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(1)
    expect(sent[0].mail.text).toContain('Raum 3')
    expect(sent[0].mail.text).toContain('Vorher: Büro')
    expect(sent[0].mail.text).not.toContain('Raum 2')
  })

  it('leaves out a meeting deleted without notifying', () => {
    const { objectId: id } = createEvent(input({ rrule: 'FREQ=WEEKLY;COUNT=4' }))
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    updateEvent(id, 'all', null, { location: 'Raum 2' }, db, undefined, { notifyAttendees: true })
    deleteEvent(id, 'this', '2099-03-30T07:00:00Z', db, undefined, { notifyAttendees: false })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent.map((s) => s.mail.method)).toEqual(['REQUEST'])
    const mail = sent[0].mail
    expect(ev(mail.ics).getFirstPropertyValue('location')).toBe('Raum 2')
    expect(mail.ics).toMatch(/EXDATE[^\r\n]*20990330T090000/)
    expect(mail.text).toContain('Vorher: Büro')
    expect(validateItip(mail.ics, { method: 'REQUEST', from: 'me@mail.example.com' })).toEqual([])
  })

  it('drops an update about a meeting that is deleted without notifying', () => {
    const { objectId: id } = createEvent(input({ rrule: 'FREQ=WEEKLY;COUNT=4' }))
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    updateEvent(id, 'this', '2099-03-30T07:00:00Z', { location: 'Raum 2' }, db, undefined, {
      notifyAttendees: true
    })
    deleteEvent(id, 'this', '2099-03-30T07:00:00Z', db, undefined, { notifyAttendees: false })
    clearOps()
    expect(flushItipQueue(db, calAccount)).toBe(0)
  })

  it('leaves out meetings deleted from this one on, and keeps the later edit', () => {
    const { objectId: id } = createEvent(input({ rrule: 'FREQ=WEEKLY;COUNT=4' }))
    clearOps()
    flushItipQueue(db, calAccount)
    sent.length = 0
    updateEvent(id, 'all', null, { location: 'Raum 2' }, db, undefined, { notifyAttendees: true })
    deleteEvent(id, 'following', '2099-04-06T07:00:00Z', db, undefined, {
      notifyAttendees: false
    })
    clearOps()
    flushItipQueue(db, calAccount)
    expect(sent.map((s) => s.mail.method)).toEqual(['REQUEST'])
    const rrule = String(ev(sent[0].mail.ics).getFirstPropertyValue('rrule'))
    expect(rrule).not.toContain('COUNT=4')
    expect(ev(sent[0].mail.ics).getFirstPropertyValue('location')).toBe('Raum 2')
  })

  it('a quiet edit with nothing waiting still sends nothing', () => {
    const id = synced()
    updateEvent(id, 'all', null, { summary: 'Planung Q2' }, db, undefined, {
      notifyAttendees: false
    })
    clearOps()
    expect(flushItipQueue(db, calAccount)).toBe(0)
  })
})
