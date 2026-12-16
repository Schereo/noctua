import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import { parseMail } from '@main/mail/parser'
import { storeBody, upsertEnvelope } from '@main/mail/ingest'
import { findObjectByUid, getInvitationsForMessage } from '@main/calendar/invitations'
import { answerInvitation, commitAnswer, undoAnswer } from '@main/calendar/invite-answers'
import { proposeTime } from '@main/calendar/invite-proposal-actions'
import {
  createEvent,
  deleteEvent,
  setCalendarChangedHandler,
  updateEvent
} from '@main/calendar/service'
import { setItipMailer, type ItipMail } from '@main/calendar/mailer'
import { flushItipQueue } from '@main/calendar/organizer'
import { schedulingInfo } from '@main/calendar/scheduling-info'
import { closeTestDb, createTestDb, makeEnvelope, seedAccount, seedFolder } from '../helpers/db'
import { validateItip } from '../helpers/ics-validate'
import { googleRequest, nextcloudRequest, rawInviteMail } from './invite-fixtures'

let db: Database.Database
let mailAccount: number
let folder: number
let calAccount: number
let calId: number
let sent: ItipMail[]
let uidSeq = 500

const crlf = (lines: string[]): string => `${lines.join('\r\n')}\r\n`
const unfold = (ics: string): string => ics.replace(/\r\n /g, '')

beforeEach(() => {
  db = createTestDb()
  mailAccount = seedAccount(db, { email: 'bob@mail.example.com' })
  folder = seedFolder(db, mailAccount, '\\Inbox')
  calAccount = Number(
    db
      .prepare(
        `INSERT INTO cal_accounts (name, server_url, home_url, username, mail_account_id, created_at)
         VALUES ('T', 'https://x.test/', 'https://x.test/cal/', 'bob@mail.example.com', ?, 1)`
      )
      .run(mailAccount).lastInsertRowid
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
  setItipMailer((_account, mail) => sent.push(mail))
  setCalendarChangedHandler(() => {})
})
afterEach(() => {
  setItipMailer(null)
  setCalendarChangedHandler(() => {})
  closeTestDb(db)
})

async function ingest(ics: string, from: string, method: string): Promise<number> {
  uidSeq += 1
  const raw = rawInviteMail(ics, method).replace(
    'From: Dieter Chef <dieter.chef@corp.example.com>',
    `From: <${from}>`
  )
  const env = upsertEnvelope(
    db,
    mailAccount,
    folder,
    makeEnvelope({ uid: uidSeq, messageId: `<p${uidSeq}@t>`, fromAddr: from })
  )!
  storeBody(db, env.messageId, await parseMail(Buffer.from(raw)))
  return env.messageId
}

const view = (messageId: number): ReturnType<typeof getInvitationsForMessage>[number] =>
  getInvitationsForMessage(db, messageId)[0]

// 20.10.2026 14:00–15:00 Berlin (12:00Z) instead of 10:00–11:00
const PROPOSED = { startUtc: Date.UTC(2026, 9, 20, 12), endUtc: Date.UTC(2026, 9, 20, 13) }

describe('as a guest: propose another time', () => {
  it('sends the answer for now and a COUNTER to the organizer, and shows the open proposal', async () => {
    const msg = await ingest(nextcloudRequest, 'alice@cloud.example.org', 'REQUEST')
    const inv = view(msg)
    expect(inv.canPropose).toBe(true)
    proposeTime(db, {
      invitationId: inv.id,
      proposed: PROPOSED,
      comment: 'Mornings are blocked by the audit.',
      partstat: 'TENTATIVE'
    })
    expect(sent.map((m) => m.method)).toEqual(['REPLY', 'COUNTER'])
    const counter = sent[1]
    expect(counter.to).toEqual(['alice@cloud.example.org'])
    expect(counter.subject).toMatch(/^Neue Zeit vorgeschlagen: Projekt-Kickoff/)
    expect(validateItip(counter.ics, { method: 'COUNTER', from: 'bob@mail.example.com' })).toEqual(
      []
    )
    const ics = unfold(counter.ics)
    expect(ics).toMatch(/DTSTART:20261020T120000Z/)
    expect(ics).toMatch(/COMMENT:Mornings are blocked by the audit\./)
    // The event stays at the organizer's time, answered maybe
    const obj = findObjectByUid(db, inv.uid)!
    expect(obj.ics).toMatch(/DTSTART;TZID=Europe\/Berlin:20261020T100000/)
    expect(unfold(obj.ics)).toMatch(/PARTSTAT=TENTATIVE[^\r\n]*bob@mail/)
    expect(view(msg).myProposal).toMatchObject({
      ...PROPOSED,
      comment: 'Mornings are blocked by the audit.'
    })
  })

  it('does not send the same answer twice', async () => {
    const msg = await ingest(nextcloudRequest, 'alice@cloud.example.org', 'REQUEST')
    const id = view(msg).id
    proposeTime(db, { invitationId: id, proposed: PROPOSED, partstat: 'ACCEPTED' })
    proposeTime(db, { invitationId: id, proposed: PROPOSED, partstat: 'ACCEPTED' })
    expect(sent.map((m) => m.method)).toEqual(['REPLY', 'COUNTER', 'COUNTER'])
  })

  it('is not offered for a whole series, and refuses a time that ends before it starts', async () => {
    const series = view(await ingest(googleRequest, 'gina@gmail.example.com', 'REQUEST'))
    expect(series.canPropose).toBe(false)
    expect(() =>
      proposeTime(db, { invitationId: series.id, proposed: PROPOSED, partstat: 'ACCEPTED' })
    ).toThrow(/cannot be proposed|keine neue Zeit/)
    const single = view(await ingest(nextcloudRequest, 'alice@cloud.example.org', 'REQUEST'))
    expect(() =>
      proposeTime(db, {
        invitationId: single.id,
        proposed: { startUtc: PROPOSED.endUtc, endUtc: PROPOSED.startUtc },
        partstat: 'ACCEPTED'
      })
    ).toThrow(/end is not after|Ende liegt nicht/)
    expect(sent).toHaveLength(0)
  })

  it('shows "keeps the time" from the organizer, which ends the open proposal', async () => {
    const msg = await ingest(nextcloudRequest, 'alice@cloud.example.org', 'REQUEST')
    const id = view(msg).id
    proposeTime(db, { invitationId: id, proposed: PROPOSED, partstat: 'TENTATIVE' })
    const decline = crlf([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Other//EN',
      'METHOD:DECLINECOUNTER',
      'BEGIN:VEVENT',
      'UID:6f1c2a1e-nc-0001@cloud.example.org',
      'DTSTAMP:20261013T080000Z',
      'SEQUENCE:0',
      'ORGANIZER;CN=Alice Organizer:mailto:alice@cloud.example.org',
      'ATTENDEE:mailto:bob@mail.example.com',
      'COMMENT:The afternoon does not work for Carla.',
      'END:VEVENT',
      'END:VCALENDAR'
    ])
    const forged = await ingest(decline, 'mallory@evil.example.net', 'DECLINECOUNTER')
    expect(view(forged).kept).toMatchObject({ trusted: false, invitationId: null })
    expect(view(msg).myProposal).not.toBeNull()
    const kept = await ingest(decline, 'alice@cloud.example.org', 'DECLINECOUNTER')
    expect(view(kept).kept).toEqual({
      trusted: true,
      comment: 'The afternoon does not work for Carla.',
      invitationId: id,
      myPartstat: 'TENTATIVE'
    })
    // No title or time in the DECLINECOUNTER: those of the invitation, the time that stays
    const shown = view(kept)
    expect(shown.summary).toBe(view(msg).summary)
    expect(shown.summary).not.toBeNull()
    expect(shown.startUtc).toBe(view(msg).startUtc)
    expect(view(msg).myProposal).toBeNull()
  })
})

describe('as the organizer: a guest proposes another time', () => {
  function ownEvent(): string {
    createEvent({
      calendarId: calId,
      summary: 'Planung',
      location: null,
      description: null,
      time: {
        allDay: false,
        start: '2026-10-22T10:00:00',
        end: '2026-10-22T11:00:00',
        tzid: 'Europe/Berlin'
      },
      rrule: null,
      status: null,
      transparency: null,
      alarms: [],
      attendees: ['jonas@partner.example.net', 'marta@partner.example.net'].map((email) => ({
        email,
        name: null,
        role: 'REQ-PARTICIPANT',
        partstat: 'NEEDS-ACTION',
        rsvp: true,
        cutype: 'INDIVIDUAL'
      })),
      organizer: { email: 'bob@mail.example.com', name: null }
    })
    db.prepare('DELETE FROM cal_pending_ops').run()
    flushItipQueue(db, calAccount)
    sent = []
    return (db.prepare('SELECT uid FROM cal_objects').get() as { uid: string }).uid
  }

  const counter = (uid: string, sequence = 0): string =>
    crlf([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Other//EN',
      'METHOD:COUNTER',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      'DTSTAMP:20261013T080000Z',
      `SEQUENCE:${sequence}`,
      'ORGANIZER:mailto:bob@mail.example.com',
      'ATTENDEE;CN=Jonas Weber;PARTSTAT=TENTATIVE:mailto:jonas@partner.example.net',
      'SUMMARY:Planung',
      'DTSTART:20261022T120000Z',
      'DTEND:20261022T130000Z',
      'COMMENT:Mornings are blocked.',
      'END:VEVENT',
      'END:VCALENDAR'
    ])

  it('shows an open proposal from the guest, with the current time and who gets the update', async () => {
    const uid = ownEvent()
    const msg = await ingest(counter(uid), 'jonas@partner.example.net', 'COUNTER')
    const inv = view(msg)
    expect(inv.counter).toEqual({
      status: 'open',
      proposer: { email: 'jonas@partner.example.net', name: 'Jonas Weber' },
      comment: 'Mornings are blocked.',
      current: {
        startUtc: Date.UTC(2026, 9, 22, 8),
        endUtc: Date.UTC(2026, 9, 22, 9),
        allDay: false
      },
      guestCount: 2,
      decidedAt: null
    })
    expect(inv.day).not.toBeNull()
    const obj = findObjectByUid(db, uid)!
    expect(schedulingInfo(db, { calendarId: calId, objectId: obj.id }).proposals).toEqual([
      expect.objectContaining({
        email: 'jonas@partner.example.net',
        startUtc: Date.UTC(2026, 9, 22, 12),
        comment: 'Mornings are blocked.',
        messageId: msg
      })
    ])
  })

  it('does not trust a proposal from another sender, and refuses to act on it', async () => {
    const uid = ownEvent()
    const inv = view(await ingest(counter(uid), 'mallory@evil.example.net', 'COUNTER'))
    expect(inv.counter?.status).toBe('untrusted')
    expect(() => answerInvitation(db, { invitationId: inv.id, partstat: 'ACCEPTED' })).toThrow(
      /cannot be trusted|nicht vertrauen/
    )
    const obj = findObjectByUid(db, uid)!
    expect(schedulingInfo(db, { calendarId: calId, objectId: obj.id }).proposals).toEqual([])
  })

  it('accepts after the undo window: the event moves and every guest gets the update', async () => {
    const uid = ownEvent()
    const inv = view(await ingest(counter(uid), 'jonas@partner.example.net', 'COUNTER'))
    const held = answerInvitation(db, { invitationId: inv.id, partstat: 'ACCEPTED' })
    expect(held.sendsAt).toBeGreaterThan(Date.now())
    expect(view(inv.messageId).pending?.partstat).toBe('ACCEPTED')
    // Nothing happened yet
    expect(findObjectByUid(db, uid)!.ics).toMatch(/DTSTART;TZID=Europe\/Berlin:20261022T100000/)
    commitAnswer(db, inv.id)
    const obj = findObjectByUid(db, uid)!
    expect(obj.ics).toMatch(/DTSTART;TZID=Europe\/Berlin:20261022T140000/)
    expect(obj.sequence).toBe(1)
    db.prepare('DELETE FROM cal_pending_ops').run()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(1)
    expect(sent[0].method).toBe('REQUEST')
    expect(sent[0].to.sort()).toEqual(['jonas@partner.example.net', 'marta@partner.example.net'])
    const after = view(inv.messageId)
    expect(after.counter?.status).toBe('accepted')
    expect(after.counter?.decidedAt).not.toBeNull()
    expect(after.pending).toBeNull()
  })

  it('after an accepted proposal, a new note still reaches every guest', async () => {
    const uid = ownEvent()
    const inv = view(await ingest(counter(uid), 'jonas@partner.example.net', 'COUNTER'))
    answerInvitation(db, { invitationId: inv.id, partstat: 'ACCEPTED' })
    commitAnswer(db, inv.id)
    db.prepare('DELETE FROM cal_pending_ops').run()
    flushItipQueue(db, calAccount)
    sent = []
    const obj = findObjectByUid(db, uid)!
    updateEvent(obj.id, 'all', null, { description: 'Agenda folgt' }, db, undefined, {
      notifyAttendees: true
    })
    db.prepare('DELETE FROM cal_pending_ops').run()
    flushItipQueue(db, calAccount)
    expect(sent).toHaveLength(1)
    expect(sent[0].to.sort()).toEqual(['jonas@partner.example.net', 'marta@partner.example.net'])
  })

  it('keeps the time: only the proposing guest is told, with the message', async () => {
    const uid = ownEvent()
    const inv = view(await ingest(counter(uid), 'jonas@partner.example.net', 'COUNTER'))
    answerInvitation(db, {
      invitationId: inv.id,
      partstat: 'DECLINED',
      comment: 'Can you join for the first half hour?'
    })
    commitAnswer(db, inv.id)
    expect(sent).toHaveLength(1)
    const mail = sent[0]
    expect(mail.method).toBe('DECLINECOUNTER')
    expect(mail.to).toEqual(['jonas@partner.example.net'])
    expect(mail.subject).toMatch(/^Zeit bleibt: Planung/)
    expect(
      validateItip(mail.ics, { method: 'DECLINECOUNTER', from: 'bob@mail.example.com' })
    ).toEqual([])
    expect(unfold(mail.ics)).toMatch(/COMMENT:Can you join for the first half hour\?/)
    expect(findObjectByUid(db, uid)!.ics).toMatch(/20261022T100000/)
    expect(view(inv.messageId).counter?.status).toBe('kept')
  })

  it('undo leaves everything as it was; Maybe is no decision on a proposal', async () => {
    const uid = ownEvent()
    const inv = view(await ingest(counter(uid), 'jonas@partner.example.net', 'COUNTER'))
    expect(() => answerInvitation(db, { invitationId: inv.id, partstat: 'TENTATIVE' })).toThrow()
    answerInvitation(db, { invitationId: inv.id, partstat: 'ACCEPTED' })
    undoAnswer(db, inv.id)
    commitAnswer(db, inv.id)
    expect(sent).toHaveLength(0)
    expect(view(inv.messageId).counter?.status).toBe('open')
  })

  it('a proposal for an older version is out of date and cannot be accepted', async () => {
    const uid = ownEvent()
    db.prepare('UPDATE cal_objects SET sequence = 2 WHERE uid = ?').run(uid)
    const inv = view(await ingest(counter(uid, 1), 'jonas@partner.example.net', 'COUNTER'))
    expect(inv.counter?.status).toBe('outdated')
    expect(() => answerInvitation(db, { invitationId: inv.id, partstat: 'ACCEPTED' })).toThrow(
      /older version|ältere Fassung/
    )
  })
})

describe('review fixes: proposals for a series, sender and calendar, "keeps the time"', () => {
  const GINA = 'gina@gmail.example.com'
  const ALICE = 'alice@cloud.example.org'

  function ownSeries(): { uid: string; objectId: number } {
    const { objectId } = createEvent({
      calendarId: calId,
      summary: 'Weekly sync',
      location: null,
      description: null,
      time: {
        allDay: false,
        start: '2026-10-22T10:00:00',
        end: '2026-10-22T11:00:00',
        tzid: 'Europe/Berlin'
      },
      rrule: 'FREQ=WEEKLY;COUNT=6',
      status: null,
      transparency: null,
      alarms: [],
      attendees: [
        {
          email: 'jonas@partner.example.net',
          name: null,
          role: 'REQ-PARTICIPANT',
          partstat: 'NEEDS-ACTION',
          rsvp: true,
          cutype: 'INDIVIDUAL'
        }
      ],
      organizer: { email: 'bob@mail.example.com', name: null }
    })
    // One meeting moved, one cancelled
    updateEvent(objectId, 'this', '2026-10-29T09:00:00Z', {
      time: {
        allDay: false,
        start: '2026-10-29T15:00:00',
        end: '2026-10-29T16:00:00',
        tzid: 'Europe/Berlin'
      }
    })
    deleteEvent(objectId, 'this', '2026-11-05T09:00:00Z')
    db.prepare('DELETE FROM cal_pending_ops').run()
    flushItipQueue(db, calAccount)
    sent = []
    return { uid: findObjectByUid(db, findUid(objectId))!.uid, objectId }
  }
  const findUid = (objectId: number): string =>
    (db.prepare('SELECT uid FROM cal_objects WHERE id = ?').get(objectId) as { uid: string }).uid

  const seriesCounter = (uid: string, sequence: number, rid: string | null): string =>
    crlf([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Other//EN',
      'METHOD:COUNTER',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      'DTSTAMP:20261013T080000Z',
      `SEQUENCE:${sequence}`,
      ...(rid ? [`RECURRENCE-ID:${rid}`] : []),
      'ORGANIZER:mailto:bob@mail.example.com',
      'ATTENDEE;CN=Jonas Weber;PARTSTAT=TENTATIVE:mailto:jonas@partner.example.net',
      'SUMMARY:Weekly sync',
      'DTSTART:20261112T120000Z',
      'DTEND:20261112T130000Z',
      'END:VEVENT',
      'END:VCALENDAR'
    ])

  it('never applies a proposal for a whole series; one meeting moves alone', async () => {
    const { uid } = ownSeries()
    const before = findObjectByUid(db, uid)!
    expect(before.ics).toContain('EXDATE')
    expect(before.ics).toContain('RECURRENCE-ID')
    const whole = view(
      await ingest(
        seriesCounter(uid, before.sequence, null),
        'jonas@partner.example.net',
        'COUNTER'
      )
    )
    expect(whole.counter?.status).toBe('series')
    expect(() => answerInvitation(db, { invitationId: whole.id, partstat: 'ACCEPTED' })).toThrow(
      /single meeting|einzelnen Termin/
    )
    expect(findObjectByUid(db, uid)!.ics).toBe(before.ics)

    const one = view(
      await ingest(
        seriesCounter(uid, before.sequence, '20261112T090000Z'),
        'jonas@partner.example.net',
        'COUNTER'
      )
    )
    expect(one.counter?.status).toBe('open')
    answerInvitation(db, { invitationId: one.id, partstat: 'ACCEPTED' })
    commitAnswer(db, one.id)
    const after = unfold(findObjectByUid(db, uid)!.ics)
    expect(after).toMatch(/RRULE:FREQ=WEEKLY;COUNT=6/)
    expect(after).toMatch(/DTSTART;TZID=Europe\/Berlin:20261022T100000/)
    expect(after).toContain('EXDATE')
    expect(after).toMatch(/DTSTART;TZID=Europe\/Berlin:20261029T150000/)
    expect(after).toMatch(/DTSTART;TZID=Europe\/Berlin:20261112T130000/)
  })

  it('a proposal goes out from the address and into the calendar chosen on the card', async () => {
    const work = seedAccount(db, { email: 'bob@work.example.org' })
    const team = Number(
      db
        .prepare(
          `INSERT INTO calendars (account_id, url, display_name, components)
           VALUES (?, 'https://x.test/cal/team/', 'Team', 'VEVENT')`
        )
        .run(calAccount).lastInsertRowid
    )
    const accounts: number[] = []
    setItipMailer((account, mail) => {
      accounts.push(account)
      sent.push(mail)
    })
    const inv = view(await ingest(nextcloudRequest, ALICE, 'REQUEST'))
    // An address that cannot answer here: nothing goes out from anywhere
    expect(() =>
      proposeTime(db, {
        invitationId: inv.id,
        proposed: PROPOSED,
        partstat: 'ACCEPTED',
        answerAs: 'someone@else.example.net'
      })
    ).toThrow(/cannot answer with this address|nicht antworten/)
    expect(() =>
      proposeTime(db, {
        invitationId: inv.id,
        proposed: PROPOSED,
        partstat: 'ACCEPTED',
        calendarId: 9999
      })
    ).toThrow()
    expect(sent).toHaveLength(0)

    proposeTime(db, {
      invitationId: inv.id,
      proposed: PROPOSED,
      partstat: 'ACCEPTED',
      answerAs: 'bob@work.example.org',
      calendarId: team
    })
    expect(sent.map((m) => m.method)).toEqual(['REPLY', 'COUNTER'])
    expect(accounts).toEqual([work, work])
    expect(unfold(sent[1].ics)).toMatch(/ATTENDEE[^\r\n]*:mailto:bob@work\.example\.org/)
    expect(findObjectByUid(db, inv.uid)!.calendar_id).toBe(team)
  })

  const declineCounter = (uid: string, sequence: number, rid: string | null): string =>
    crlf([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Other//EN',
      'METHOD:DECLINECOUNTER',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      'DTSTAMP:20261013T080000Z',
      `SEQUENCE:${sequence}`,
      ...(rid ? [`RECURRENCE-ID:${rid}`] : []),
      'ORGANIZER:mailto:' + (uid.includes('google') ? GINA : ALICE),
      'ATTENDEE:mailto:bob@mail.example.com',
      'END:VEVENT',
      'END:VCALENDAR'
    ])

  it('trusts "keeps the time" after declining until the organizer decides', async () => {
    const msg = await ingest(nextcloudRequest, ALICE, 'REQUEST')
    const inv = view(msg)
    proposeTime(db, { invitationId: inv.id, proposed: PROPOSED, partstat: 'DECLINED' })
    expect(findObjectByUid(db, inv.uid)).toBeUndefined()
    const forged = await ingest(
      declineCounter(inv.uid, 0, null),
      'mallory@evil.example.net',
      'DECLINECOUNTER'
    )
    expect(view(forged).kept).toMatchObject({ trusted: false, invitationId: null })
    const kept = await ingest(declineCounter(inv.uid, 0, null), ALICE, 'DECLINECOUNTER')
    expect(view(kept).kept).toMatchObject({ trusted: true, invitationId: inv.id })
  })

  it('"keeps the time" ends only the proposal for that meeting and version', async () => {
    const G_UID = 'abcdefghijklmnop1234567890@google.com'
    const meeting = (rid: string, sequence: number): string =>
      googleRequest
        .replace('RRULE:FREQ=WEEKLY;BYDAY=TU\r\n', `RECURRENCE-ID:${rid}\r\n`)
        .replace('DTSTART:20261006T130000Z', `DTSTART:${rid}`)
        .replace('DTEND:20261006T133000Z', `DTEND:${rid.replace('1300', '1330')}`)
        .replace('SEQUENCE:0', `SEQUENCE:${sequence}`)
    const first = view(await ingest(meeting('20261013T130000Z', 0), GINA, 'REQUEST'))
    const second = view(await ingest(meeting('20261020T130000Z', 1), GINA, 'REQUEST'))
    expect(first.canPropose && second.canPropose).toBe(true)
    proposeTime(db, { invitationId: first.id, proposed: PROPOSED, partstat: 'ACCEPTED' })
    proposeTime(db, { invitationId: second.id, proposed: PROPOSED, partstat: 'ACCEPTED' })
    await ingest(declineCounter(G_UID, 0, '20261013T130000Z'), GINA, 'DECLINECOUNTER')
    expect(view(first.messageId).myProposal).toBeNull()
    expect(view(second.messageId).myProposal).not.toBeNull()
    // A "keep" for an older version of the second meeting does not end its proposal
    await ingest(declineCounter(G_UID, 0, '20261020T130000Z'), GINA, 'DECLINECOUNTER')
    expect(view(second.messageId).myProposal).not.toBeNull()
    await ingest(declineCounter(G_UID, 1, '20261020T130000Z'), GINA, 'DECLINECOUNTER')
    expect(view(second.messageId).myProposal).toBeNull()
  })

  it('sends no answer when the proposal itself cannot be built', async () => {
    // A series by RDATE: the card may offer it, the proposal cannot name one meeting
    const rdate = nextcloudRequest.replace(
      'SEQUENCE:0',
      'SEQUENCE:0\r\nRDATE;TZID=Europe/Berlin:20261027T100000'
    )
    const inv = view(await ingest(rdate, ALICE, 'REQUEST'))
    expect(() =>
      proposeTime(db, { invitationId: inv.id, proposed: PROPOSED, partstat: 'ACCEPTED' })
    ).toThrow()
    expect(sent).toHaveLength(0)
    expect(findObjectByUid(db, inv.uid)).toBeUndefined()
    expect(view(inv.messageId).state).toBe('new')
  })

  it('a proposal for an older version of one meeting cannot overwrite it', async () => {
    const { uid, objectId } = ownSeries()
    // The organizer changes 29 Oct once more: that meeting is newer than the series
    updateEvent(objectId, 'this', '2026-10-29T09:00:00Z', { location: 'Room 5' })
    db.prepare('DELETE FROM cal_pending_ops').run()
    flushItipQueue(db, calAccount)
    sent = []
    const obj = findObjectByUid(db, uid)!
    const moved = (sequence: number): string => seriesCounter(uid, sequence, '20261029T090000Z')
    const old = view(await ingest(moved(obj.sequence), 'jonas@partner.example.net', 'COUNTER'))
    expect(old.counter?.status).toBe('outdated')
    expect(() => answerInvitation(db, { invitationId: old.id, partstat: 'ACCEPTED' })).toThrow(
      /older version|ältere Fassung/
    )
    expect(findObjectByUid(db, uid)!.ics).toBe(obj.ics)
    const current = view(
      await ingest(moved(obj.sequence + 1), 'jonas@partner.example.net', 'COUNTER')
    )
    expect(current.counter?.status).toBe('open')
  })
})
