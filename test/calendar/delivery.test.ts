import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import type { CalendarEventInput } from '@shared/calendar-types'
import {
  listDelivery,
  recordMailOutcome,
  recordQueuedMail,
  recordScheduleStatus,
  scheduleStatusState
} from '@main/calendar/delivery'
import { setItipMailer } from '@main/calendar/mailer'
import { flushItipQueue } from '@main/calendar/organizer'
import { createEvent, setCalendarChangedHandler } from '@main/calendar/service'
import { setSetting } from '@main/db'
import { outboxWorker } from '@main/smtp/outbox'
import { rejectedRecipients, sendMail } from '@main/smtp/sender'
import { closeTestDb, createTestDb, seedAccount } from '../helpers/db'

vi.mock('@main/smtp/sender', async (importOriginal) => {
  const original = await importOriginal<typeof import('@main/smtp/sender')>()
  return { ...original, sendMail: vi.fn().mockResolvedValue({ sentCopy: null, rejected: [] }) }
})

const BOB = 'bob@partner.example.net'
const CARLA = 'carla@partner.example.net'
const UID = 'delivery@noctua'

let db: Database.Database
let calAccount: number
let calId: number

beforeEach(() => {
  db = createTestDb()
  setSetting('compose.undoSeconds', '0')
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
  setCalendarChangedHandler(() => {})
})
afterEach(() => {
  outboxWorker.stop()
  outboxWorker.setOutcomeListener(null)
  setItipMailer(null)
  setCalendarChangedHandler(() => {})
  vi.useRealTimers()
  vi.mocked(sendMail).mockReset().mockResolvedValue({ sentCopy: null, rejected: [] })
  closeTestDb(db)
})

const states = (uid = UID): Record<string, string> =>
  Object.fromEntries(listDelivery(db, uid).map((r) => [r.recipient, r.state]))

describe('delivery rows', () => {
  it('queued → sent, with a refused guest marked on its own', () => {
    recordQueuedMail(db, { uid: UID, method: 'REQUEST', to: [BOB, 'Carla@Partner.example.net'] }, 7)
    expect(states()).toEqual({ [BOB]: 'queued', [CARLA]: 'queued' })
    recordMailOutcome(db, 7, {
      state: 'sent',
      rejected: [{ address: CARLA, code: 550, response: '550 5.1.1 User unknown' }]
    })
    const rows = listDelivery(db, UID)
    expect(rows.find((r) => r.recipient === BOB)).toMatchObject({
      state: 'sent',
      method: 'REQUEST',
      channel: 'mail',
      code: null
    })
    expect(rows.find((r) => r.recipient === CARLA)).toMatchObject({
      state: 'rejected',
      code: '550',
      detail: '550 5.1.1 User unknown'
    })
  })

  it('a mail that failed or whose outcome is uncertain says so for every guest', () => {
    recordQueuedMail(db, { uid: UID, method: 'REQUEST', to: [BOB, CARLA] }, 7)
    recordMailOutcome(db, 7, { state: 'error', message: 'Invalid login', rejected: [] })
    expect(states()).toEqual({ [BOB]: 'failed', [CARLA]: 'failed' })
    expect(listDelivery(db, UID)[0].detail).toBe('Invalid login')

    recordQueuedMail(db, { uid: UID, method: 'REQUEST', to: [BOB, CARLA] }, 8)
    recordMailOutcome(db, 8, { state: 'unknown', message: 'interrupted', rejected: [] })
    expect(states()).toEqual({ [BOB]: 'unknown', [CARLA]: 'unknown' })
  })

  it('the result of an older mail never overwrites a newer message to the same guest', () => {
    recordQueuedMail(db, { uid: UID, method: 'REQUEST', to: [BOB, CARLA] }, 7)
    recordQueuedMail(db, { uid: UID, method: 'CANCEL', to: [CARLA] }, 8)
    recordMailOutcome(db, 7, { state: 'sent', rejected: [] })
    expect(listDelivery(db, UID).find((r) => r.recipient === CARLA)).toMatchObject({
      state: 'queued',
      method: 'CANCEL'
    })
    expect(states()[BOB]).toBe('sent')
  })

  it('results of mails that are not invitations change nothing', () => {
    recordQueuedMail(db, { uid: UID, method: 'REQUEST', to: [BOB] }, 7)
    recordMailOutcome(db, 99, { state: 'error', message: 'x', rejected: [] })
    expect(states()).toEqual({ [BOB]: 'queued' })
  })
})

describe('SCHEDULE-STATUS from a scheduling server', () => {
  it('maps the status codes', () => {
    expect(scheduleStatusState('1.0')).toEqual({ state: 'queued', code: '1.0' })
    expect(scheduleStatusState('1.1')).toEqual({ state: 'sent', code: '1.1' })
    expect(scheduleStatusState('1.2')).toEqual({ state: 'delivered', code: '1.2' })
    expect(scheduleStatusState('2.0;Success')).toEqual({ state: 'delivered', code: '2.0' })
    expect(scheduleStatusState('3.7;Invalid calendar user')).toEqual({
      state: 'rejected',
      code: '3.7'
    })
    expect(scheduleStatusState('5.1')).toEqual({ state: 'rejected', code: '5.1' })
    expect(scheduleStatusState('1.2,5.3')).toEqual({ state: 'rejected', code: '5.3' })
    expect(scheduleStatusState('nonsense')).toBeNull()
  })

  const stored = (lines: string[]): string =>
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Test//EN',
      'BEGIN:VEVENT',
      `UID:${UID}`,
      'DTSTAMP:20270105T090000Z',
      'DTSTART:20270625T080000Z',
      'SUMMARY:Planung',
      ...lines,
      'END:VEVENT',
      'END:VCALENDAR',
      ''
    ].join('\r\n')

  it('records the status of each guest of an event we organize', () => {
    recordScheduleStatus(
      db,
      stored([
        'ORGANIZER:mailto:me@mail.example.com',
        `ATTENDEE;PARTSTAT=NEEDS-ACTION;SCHEDULE-STATUS=1.2:mailto:${BOB}`,
        `ATTENDEE;PARTSTAT=NEEDS-ACTION;SCHEDULE-STATUS="3.7;Invalid calendar user":mailto:${CARLA}`,
        'ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:dora@partner.example.net'
      ])
    )
    expect(listDelivery(db, UID)).toMatchObject([
      { recipient: BOB, state: 'delivered', code: '1.2', channel: 'server', method: 'REQUEST' },
      { recipient: CARLA, state: 'rejected', code: '3.7', channel: 'server', method: 'REQUEST' }
    ])
  })

  it('records the status of our reply on an event we were invited to', () => {
    recordScheduleStatus(
      db,
      stored([
        'ORGANIZER;SCHEDULE-STATUS=1.1:mailto:chef@corp.example.com',
        'ATTENDEE;PARTSTAT=ACCEPTED:mailto:me@mail.example.com'
      ])
    )
    expect(listDelivery(db, UID)).toMatchObject([
      { recipient: 'chef@corp.example.com', state: 'sent', method: 'REPLY', channel: 'server' }
    ])
  })

  it('ignores events without a status and survives broken input', () => {
    recordScheduleStatus(db, stored([`ATTENDEE:mailto:${BOB}`]))
    recordScheduleStatus(db, 'SCHEDULE-STATUS but not a calendar')
    expect(listDelivery(db, UID)).toEqual([])
  })
})

describe('invitation mail through the outbox', () => {
  const input = (): CalendarEventInput => ({
    calendarId: calId,
    summary: 'Planung',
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
    attendees: [BOB, CARLA].map((email) => ({
      email,
      name: null,
      role: 'REQ-PARTICIPANT' as const,
      partstat: 'NEEDS-ACTION' as const,
      rsvp: true,
      cutype: 'INDIVIDUAL' as const
    })),
    organizer: null
  })

  /** Wires mailer, outbox and delivery as the app does at startup. */
  function invite(): void {
    outboxWorker.init(db, () => {})
    outboxWorker.setOutcomeListener((id, outcome) => recordMailOutcome(db, id, outcome))
    setItipMailer(
      (accountId, mail) =>
        outboxWorker.enqueue(
          accountId,
          { to: mail.to, cc: [], subject: mail.subject, textBody: mail.text },
          { immediate: true }
        ).outboxId
    )
    createEvent(input(), db, { now: Date.now(), newUid: () => UID })
    db.prepare('DELETE FROM cal_pending_ops').run()
    flushItipQueue(db, calAccount)
  }

  it('marks every guest queued, then sent once the server took the mail', async () => {
    vi.useFakeTimers()
    invite()
    expect(states()).toEqual({ [BOB]: 'queued', [CARLA]: 'queued' })
    outboxWorker.start()
    await vi.advanceTimersByTimeAsync(2000)
    expect(states()).toEqual({ [BOB]: 'sent', [CARLA]: 'sent' })
  })

  it('shows which guest the server refused while the mail went out to the other', async () => {
    vi.mocked(sendMail).mockResolvedValue({
      sentCopy: null,
      rejected: [{ address: CARLA, code: 550, response: '550 no such user' }]
    })
    vi.useFakeTimers()
    invite()
    outboxWorker.start()
    await vi.advanceTimersByTimeAsync(2000)
    expect(states()).toEqual({ [BOB]: 'sent', [CARLA]: 'rejected' })
  })

  it('shows every guest as rejected when the server refused them all', async () => {
    // What nodemailer throws when no recipient was accepted
    const refusal = (recipient: string): Error =>
      Object.assign(new Error('550 no such user'), {
        recipient,
        responseCode: 550,
        response: '550 no such user'
      })
    vi.mocked(sendMail).mockRejectedValue(
      Object.assign(new Error("Can't send mail - all recipients were rejected"), {
        code: 'EENVELOPE',
        responseCode: 550,
        rejected: [BOB, CARLA],
        rejectedErrors: [refusal(BOB), refusal(CARLA)]
      })
    )
    vi.useFakeTimers()
    invite()
    outboxWorker.start()
    await vi.advanceTimersByTimeAsync(2000)
    expect(listDelivery(db, UID)).toMatchObject([
      { recipient: BOB, state: 'rejected', code: '550' },
      { recipient: CARLA, state: 'rejected', code: '550' }
    ])
  })

  it('keeps guests queued while a transient error is retried', async () => {
    vi.mocked(sendMail).mockRejectedValueOnce(
      Object.assign(new Error('421'), { responseCode: 421 })
    )
    vi.useFakeTimers()
    invite()
    outboxWorker.start()
    await vi.advanceTimersByTimeAsync(2000)
    expect(states()).toEqual({ [BOB]: 'queued', [CARLA]: 'queued' })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(states()).toEqual({ [BOB]: 'sent', [CARLA]: 'sent' })
  })
})

describe('rejectedRecipients', () => {
  it('reads refused recipients from a send result', () => {
    expect(
      rejectedRecipients({
        accepted: [BOB],
        rejected: [CARLA],
        rejectedErrors: [
          Object.assign(new Error('x'), {
            recipient: CARLA,
            responseCode: 552,
            response: '552 Mailbox full'
          })
        ]
      })
    ).toEqual([{ address: CARLA, code: 552, response: '552 Mailbox full' }])
  })

  it('returns nothing for results without rejections or of unknown shape', () => {
    expect(rejectedRecipients({ accepted: [BOB], rejected: [] })).toEqual([])
    expect(rejectedRecipients(undefined)).toEqual([])
    expect(rejectedRecipients(new Error('Invalid login'))).toEqual([])
  })
})
