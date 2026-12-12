import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import type { CalendarEventInput } from '@shared/calendar-types'
import type { EditContext } from '@main/calendar/edit'
import { respondToInvitation } from '@main/calendar/invitations'
import { setItipMailer, type ItipMail } from '@main/calendar/mailer'
import { flushItipQueue } from '@main/calendar/organizer'
import {
  createEvent,
  deleteEvent,
  setCalendarChangedHandler,
  updateEvent
} from '@main/calendar/service'
import { parseMail } from '@main/mail/parser'
import { storeBody, upsertEnvelope } from '@main/mail/ingest'
import { closeTestDb, createTestDb, makeEnvelope, seedAccount, seedFolder } from '../helpers/db'
import { validateItip, type ItipSendMethod } from '../helpers/ics-validate'
import {
  appleAllDayRequest,
  nextcloudRequest,
  outlookOccurrenceRequest,
  outlookRequest,
  rawInviteMail
} from './invite-fixtures'

/**
 * Golden files: the exact iCalendar text of every kind of invitation mail
 * Noctua sends, built through the same path as in the app (event service →
 * queue → mailer) with a fixed clock and UID. Each message must also pass the
 * standards check in test/helpers/ics-validate.ts.
 *
 * A diff in test/calendar/golden/ is a change to what guests receive. Review
 * it like an API change, then update with `pnpm vitest run -u test/calendar/itip-golden.test.ts`.
 */

const ME = 'me@mail.example.com'
const BOB = 'bob@partner.example.net'
const CARLA = 'carla@partner.example.net'
const DAY = 86_400_000
const T0 = Date.UTC(2027, 0, 5, 9, 0, 0)

let db: Database.Database
let mailAccount: number
let calAccount: number
let calId: number
let sent: ItipMail[]

/** Fixed clock, one day later per step, so DTSTAMP order is visible in the files. */
const at = (step: number, uid = 'golden@noctua'): EditContext => ({
  now: T0 + step * DAY,
  newUid: () => uid
})

const guest = (
  email: string,
  name: string | null = null
): CalendarEventInput['attendees'][number] => ({
  email,
  name,
  role: 'REQ-PARTICIPANT',
  partstat: 'NEEDS-ACTION',
  rsvp: true,
  cutype: 'INDIVIDUAL'
})

const event = (over: Partial<CalendarEventInput> = {}): CalendarEventInput => ({
  calendarId: calId,
  summary: 'Planung',
  location: 'Raum 2.14',
  description: null,
  time: {
    allDay: false,
    start: '2027-06-25T10:00:00',
    end: '2027-06-25T11:00:00',
    tzid: 'Europe/Berlin'
  },
  rrule: null,
  status: null,
  transparency: null,
  alarms: [],
  attendees: [guest(BOB, 'Bob Beispiel'), guest(CARLA)],
  organizer: null,
  ...over
})

/** The CalDAV PUT succeeded: queued mails may go out. Returns what was sent since the last call. */
function deliver(): ItipMail[] {
  db.prepare('DELETE FROM cal_pending_ops').run()
  db.prepare('UPDATE cal_objects SET pending_op = NULL, etag = ?').run('"e"')
  flushItipQueue(db, calAccount)
  return sent.splice(0)
}

async function golden(
  name: string,
  mail: ItipMail,
  method: ItipSendMethod,
  from: string
): Promise<void> {
  expect(mail.method).toBe(method)
  expect(validateItip(mail.ics, { method, from })).toEqual([])
  await expect(mail.ics).toMatchFileSnapshot(`./golden/${name}.ics`)
}

beforeEach(() => {
  db = createTestDb()
  mailAccount = seedAccount(db, { email: ME })
  calAccount = Number(
    db
      .prepare(
        `INSERT INTO cal_accounts (name, server_url, home_url, username, mail_account_id, created_at)
         VALUES ('T', 'https://x.test/', 'https://x.test/cal/', 'me', ?, 1)`
      )
      .run(mailAccount).lastInsertRowid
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

describe('golden files: organizer', () => {
  it('invitation to a single event in summer time', async () => {
    createEvent(event(), db, at(0))
    const [mail] = deliver()
    expect(mail.to.sort()).toEqual([BOB, CARLA])
    await golden('request-single', mail, 'REQUEST', ME)
  })

  it('invitation with umlauts, emoji, escaped characters and long names', async () => {
    createEvent(
      event({
        summary:
          'Jahresplanung: Größe, Maß; „Ziele“ 🎉 und ein Titel, der länger als eine Zeile ist',
        location: 'Büro 3, Hauptstraße 1; Hinterhof',
        description: 'Agenda:\n1. Rückblick\n2. Ausblick, mit Gästen\nBackslash \\ bleibt',
        attendees: [
          guest(BOB, 'Dr. Bob, der Ältere; Müller-Lüdenscheidt von und zu Beispielhausen'),
          guest('zoe.celik@partner.example.net', 'Zoë Çelik 🌍')
        ]
      }),
      db,
      at(0)
    )
    await golden('request-text-escaping', deliver()[0], 'REQUEST', ME)
  })

  it('invitation to an all-day event over several days', async () => {
    createEvent(
      event({ time: { allDay: true, start: '2027-03-27', end: '2027-03-30', tzid: null } }),
      db,
      at(0)
    )
    await golden('request-all-day', deliver()[0], 'REQUEST', ME)
  })

  it('invitation to a weekly series that crosses the end of summer time', async () => {
    createEvent(
      event({
        time: {
          allDay: false,
          start: '2027-10-18T09:30:00',
          end: '2027-10-18T10:00:00',
          tzid: 'Europe/Berlin'
        },
        rrule: 'FREQ=WEEKLY;COUNT=4'
      }),
      db,
      at(0)
    )
    await golden('request-weekly-series', deliver()[0], 'REQUEST', ME)
  })

  it('invitation in a zone other than the organizer’s', async () => {
    createEvent(
      event({
        time: {
          allDay: false,
          start: '2027-03-15T09:00:00',
          end: '2027-03-15T10:00:00',
          tzid: 'America/New_York'
        }
      }),
      db,
      at(0)
    )
    await golden('request-new-york', deliver()[0], 'REQUEST', ME)
  })

  it('moved event: update with a higher SEQUENCE and answers reset', async () => {
    const { objectId } = createEvent(event(), db, at(0))
    deliver()
    db.prepare(
      `UPDATE cal_objects SET ics = replace(ics, 'PARTSTAT=NEEDS-ACTION', 'PARTSTAT=ACCEPTED')`
    ).run()
    updateEvent(
      objectId,
      'all',
      null,
      {
        time: {
          allDay: false,
          start: '2027-06-25T14:00:00',
          end: '2027-06-25T15:00:00',
          tzid: 'Europe/Berlin'
        }
      },
      db,
      at(1)
    )
    const [mail] = deliver()
    expect(mail.to.sort()).toEqual([BOB, CARLA])
    await golden('update-moved', mail, 'REQUEST', ME)
  })

  it('added guest: invitation only to the new guest', async () => {
    const { objectId } = createEvent(event({ attendees: [guest(BOB, 'Bob Beispiel')] }), db, at(0))
    deliver()
    updateEvent(
      objectId,
      'all',
      null,
      { attendees: [guest(BOB, 'Bob Beispiel'), guest(CARLA)] },
      db,
      at(1)
    )
    const [mail] = deliver()
    expect(mail.to).toEqual([CARLA])
    await golden('request-added-guest', mail, 'REQUEST', ME)
  })

  it('removed guest: cancellation only to that guest', async () => {
    const { objectId } = createEvent(event(), db, at(0))
    deliver()
    updateEvent(objectId, 'all', null, { attendees: [guest(BOB, 'Bob Beispiel')] }, db, at(1))
    const [mail] = deliver()
    expect(mail.to).toEqual([CARLA])
    await golden('cancel-removed-guest', mail, 'CANCEL', ME)
  })

  it('deleted event: cancellation to everyone', async () => {
    const { objectId } = createEvent(event(), db, at(0))
    deliver()
    deleteEvent(objectId, 'all', null, db, at(1))
    const [mail] = deliver()
    expect(mail.to.sort()).toEqual([BOB, CARLA])
    await golden('cancel-event', mail, 'CANCEL', ME)
  })

  it('deleted occurrence of a series: cancellation of that occurrence', async () => {
    const { objectId } = createEvent(
      event({
        time: {
          allDay: false,
          start: '2027-10-18T09:30:00',
          end: '2027-10-18T10:00:00',
          tzid: 'Europe/Berlin'
        },
        rrule: 'FREQ=WEEKLY;COUNT=4'
      }),
      db,
      at(0)
    )
    deliver()
    // Third occurrence, after the change to winter time: 09:30 CET
    deleteEvent(objectId, 'this', '2027-11-01T08:30:00Z', db, at(1))
    await golden('cancel-occurrence', deliver()[0], 'CANCEL', ME)
  })
})

describe('golden files: guest replies', () => {
  const BOB_INVITED = 'bob@mail.example.com'
  let seq = 0

  async function invitationId(ics: string, from: string): Promise<number> {
    const bob = seedAccount(db, { email: BOB_INVITED })
    const folder = seedFolder(db, bob, '\\Inbox')
    db.prepare('UPDATE cal_accounts SET mail_account_id = ?, username = ?').run(bob, BOB_INVITED)
    seq += 1
    const raw = rawInviteMail(ics).replace(
      'From: Dieter Chef <dieter.chef@corp.example.com>',
      `From: <${from}>`
    )
    const env = upsertEnvelope(
      db,
      bob,
      folder,
      makeEnvelope({ uid: seq, messageId: `<golden${seq}@t>`, fromAddr: from })
    )!
    storeBody(db, env.messageId, await parseMail(Buffer.from(raw)))
    const row = db
      .prepare('SELECT id FROM invitations WHERE message_id = ?')
      .get(env.messageId) as {
      id: number
    }
    return row.id
  }

  it('accepting an invitation with an IANA zone', async () => {
    const id = await invitationId(nextcloudRequest, 'alice@cloud.example.org')
    respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED' }, at(0))
    expect(sent[0].to).toEqual(['alice@cloud.example.org'])
    await golden('reply-accepted', sent[0], 'REPLY', BOB_INVITED)
  })

  it('declining with a comment, invitation with a Windows zone name', async () => {
    const id = await invitationId(outlookRequest, 'dieter.chef@corp.example.com')
    respondToInvitation(
      db,
      { invitationId: id, partstat: 'DECLINED', comment: 'Bin im Urlaub, gern danach; Grüße' },
      at(0)
    )
    await golden('reply-declined-comment', sent[0], 'REPLY', BOB_INVITED)
  })

  it('tentative answer to an all-day invitation', async () => {
    const id = await invitationId(appleAllDayRequest, 'alice@icloud.example.com')
    respondToInvitation(db, { invitationId: id, partstat: 'TENTATIVE' }, at(0))
    await golden('reply-tentative-all-day', sent[0], 'REPLY', BOB_INVITED)
  })

  it('accepting a single occurrence of a series', async () => {
    const id = await invitationId(outlookOccurrenceRequest, 'dieter.chef@corp.example.com')
    respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED' }, at(0))
    await golden('reply-occurrence', sent[0], 'REPLY', BOB_INVITED)
  })
})
