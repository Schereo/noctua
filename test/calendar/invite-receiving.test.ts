import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import ICAL from 'ical.js'
import { parseMail } from '@main/mail/parser'
import { storeBody, upsertEnvelope } from '@main/mail/ingest'
import { storeMessageHeaderDetails } from '@main/db/repos/message-headers'
import {
  findObjectByUid,
  getInvitationsForMessage,
  respondToInvitation
} from '@main/calendar/invitations'
import {
  ANSWER_HOLD_MS,
  answerInvitation,
  commitAnswer,
  commitRestore,
  holdRestore,
  restoreDeclined,
  resumeHeldAnswers,
  undoRestore,
  undoAnswer
} from '@main/calendar/invite-answers'
import { applyOrganizerUpdates } from '@main/calendar/invite-updates'
import { DECLINED_KEEP_MS, listDeclined, purgeDeclined } from '@main/calendar/declined'
import { myPartstatIn } from '@main/calendar/itip'
import { myAddresses } from '@main/calendar/identity'
import {
  createEvent,
  createObjectFromIcs,
  setCalendarChangedHandler,
  updateEvent
} from '@main/calendar/service'
import { setItipMailer, type ItipMail } from '@main/calendar/mailer'
import { closeTestDb, createTestDb, makeEnvelope, seedAccount, seedFolder } from '../helpers/db'
import { googleRequest, nextcloudRequest, rawInviteMail } from './invite-fixtures'

const UID = '6f1c2a1e-nc-0001@cloud.example.org'
const ALICE = 'alice@cloud.example.org'

let db: Database.Database
let mailAccount: number
let folder: number
let calId: number
let otherCalId: number
let sent: ItipMail[]
let uidSeq = 500

beforeEach(() => {
  db = createTestDb()
  mailAccount = seedAccount(db, { email: 'bob@mail.example.com' })
  folder = seedFolder(db, mailAccount, '\\Inbox')
  const calAccount = Number(
    db
      .prepare(
        `INSERT INTO cal_accounts (name, server_url, home_url, username, mail_account_id, created_at)
         VALUES ('T', 'https://x.test/', 'https://x.test/cal/', 'bob@mail.example.com', ?, 1)`
      )
      .run(mailAccount).lastInsertRowid
  )
  const addCalendar = (name: string): number =>
    Number(
      db
        .prepare(
          `INSERT INTO calendars (account_id, url, display_name, components)
           VALUES (?, ?, ?, 'VEVENT')`
        )
        .run(calAccount, `https://x.test/cal/${name}/`, name).lastInsertRowid
    )
  calId = addCalendar('Privat')
  otherCalId = addCalendar('Team')
  sent = []
  setItipMailer((_account, mail) => {
    sent.push(mail)
  })
  setCalendarChangedHandler(() => {})
})
afterEach(() => {
  setItipMailer(null)
  closeTestDb(db)
})

/** Stores a mail with the invitation; `verified` adds the receiving server's DMARC pass. */
async function ingest(ics: string, from: string, verified = false): Promise<number> {
  uidSeq += 1
  const raw = rawInviteMail(ics, 'REQUEST').replace(
    'From: Dieter Chef <dieter.chef@corp.example.com>',
    `From: <${from}>`
  )
  const env = upsertEnvelope(
    db,
    mailAccount,
    folder,
    makeEnvelope({ uid: uidSeq, messageId: `<r${uidSeq}@t>`, fromAddr: from })
  )!
  storeBody(db, env.messageId, await parseMail(Buffer.from(raw)))
  const domain = from.split('@')[1]
  storeMessageHeaderDetails(db, env.messageId, {
    from: [{ name: null, address: from }],
    sender: [],
    to: [],
    cc: [],
    bcc: [],
    replyTo: [],
    rawHeaders: Buffer.from(
      verified
        ? `Authentication-Results: mx.mail.example.com; dmarc=pass header.from=${domain}\r\nFrom: <${from}>\r\n`
        : `From: <${from}>\r\n`
    )
  })
  applyOrganizerUpdates(db, env.messageId)
  return env.messageId
}

const view = (messageId: number): ReturnType<typeof getInvitationsForMessage>[number] =>
  getInvitationsForMessage(db, messageId)[0]

const myPartstat = (uid = UID): string | null =>
  myPartstatIn(findObjectByUid(db, uid)!.ics, myAddresses(db), null).partstat

/** A later version of the kick-off: details only, or moved by an hour. */
function nextVersion(change: 'place' | 'time'): string {
  const ics = nextcloudRequest.replace('DTSTAMP:20261001T080000Z', 'DTSTAMP:20261002T080000Z')
  if (change === 'place') return ics.replace('Raum 4.12\\, Hauptstraße 1', 'Raum 2.01')
  return ics
    .replace('SEQUENCE:0', 'SEQUENCE:1')
    .replace('20261020T100000', '20261020T110000')
    .replace('20261020T110000\r\nORGANIZER', '20261020T120000\r\nORGANIZER')
}

describe('answer with an undo window', () => {
  it('holds the answer: nothing in the calendar, nothing sent, until it is carried out', async () => {
    const id = view(await ingest(nextcloudRequest, ALICE)).id
    const { sendsAt } = answerInvitation(db, { invitationId: id, partstat: 'ACCEPTED' }, 1000)
    expect(sendsAt).toBe(1000 + ANSWER_HOLD_MS)
    expect(findObjectByUid(db, UID)).toBeUndefined()
    expect(sent).toHaveLength(0)
    const held = getInvitationsForMessage(db, 1)[0]
    expect(held.pending).toEqual({ partstat: 'ACCEPTED', sendsAt, occurrence: null })
    expect(held.state).toBe('new')

    commitAnswer(db, id)
    expect(findObjectByUid(db, UID)).toBeDefined()
    expect(myPartstat()).toBe('ACCEPTED')
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ method: 'REPLY', to: [ALICE] })
    const done = getInvitationsForMessage(db, 1)[0]
    expect(done.pending).toBeNull()
    expect(done).toMatchObject({ state: 'responded', respondedPartstat: 'ACCEPTED' })
  })

  it('undo leaves no trace', async () => {
    const messageId = await ingest(nextcloudRequest, ALICE)
    const id = view(messageId).id
    answerInvitation(db, { invitationId: id, partstat: 'DECLINED' })
    undoAnswer(db, id)
    commitAnswer(db, id) // nothing is held any more
    expect(findObjectByUid(db, UID)).toBeUndefined()
    expect(sent).toHaveLength(0)
    expect(listDeclined(db)).toHaveLength(0)
    expect(view(messageId)).toMatchObject({ state: 'new', pending: null })
  })

  it('keeps the reason on the card when the held answer cannot be carried out', async () => {
    const messageId = await ingest(nextcloudRequest, ALICE)
    const id = view(messageId).id
    answerInvitation(db, { invitationId: id, partstat: 'ACCEPTED' })
    db.prepare('UPDATE calendars SET read_only = 1').run()
    commitAnswer(db, id)
    const v = view(messageId)
    expect(v.pending).toBeNull()
    expect(v.state).toBe('new')
    expect(v.answerError).toBeTruthy()
    expect(sent).toHaveLength(0)
  })

  it('answers without telling the organizer', async () => {
    const messageId = await ingest(nextcloudRequest, ALICE)
    const id = view(messageId).id
    answerInvitation(db, { invitationId: id, partstat: 'TENTATIVE', silent: true })
    commitAnswer(db, id)
    expect(myPartstat()).toBe('TENTATIVE')
    expect(sent).toHaveLength(0)
    expect(view(messageId)).toMatchObject({ state: 'responded', respondedSilent: true })
  })
})

describe('answer by mail in an account whose server schedules', () => {
  it('keeps answering by mail: the stored copy tells the server not to', async () => {
    db.prepare('UPDATE cal_accounts SET auto_schedule = 1').run()
    const messageId = await ingest(nextcloudRequest, ALICE)
    const id = view(messageId).id
    respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED' })
    expect(findObjectByUid(db, UID)!.ics).toContain('SCHEDULE-AGENT=CLIENT')
    expect(view(messageId).serverHandlesReply).toBe(false)
    respondToInvitation(db, { invitationId: id, partstat: 'TENTATIVE' })
    expect(sent.map((m) => m.method)).toEqual(['REPLY', 'REPLY'])
    expect(sent[1].ics).toContain('PARTSTAT=TENTATIVE')
  })
})

describe('remembered calendar', () => {
  it('suggests the calendar the account used for its last answer', async () => {
    const first = await ingest(nextcloudRequest, ALICE)
    expect(view(first)).toMatchObject({ suggestedCalendarId: calId, calendarRemembered: false })
    respondToInvitation(db, {
      invitationId: view(first).id,
      partstat: 'ACCEPTED',
      calendarId: otherCalId
    })
    const second = await ingest(googleRequest, 'gina@gmail.example.com')
    expect(view(second)).toMatchObject({
      suggestedCalendarId: otherCalId,
      calendarRemembered: true
    })
  })
})

describe('decline and the Declined list', () => {
  it('takes the event out of the calendar and keeps it in the list', async () => {
    const messageId = await ingest(nextcloudRequest, ALICE)
    const id = view(messageId).id
    respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED' })
    sent.length = 0
    respondToInvitation(db, { invitationId: id, partstat: 'DECLINED' })
    expect(findObjectByUid(db, UID)).toBeUndefined()
    expect(sent).toHaveLength(1)
    expect(sent[0].ics).toContain('PARTSTAT=DECLINED')
    const list = listDeclined(db, Date.UTC(2026, 9, 1))
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({
      uid: UID,
      summary: 'Projekt-Kickoff',
      organizer: { email: ALICE, name: 'Alice Organizer' },
      repeats: false
    })
    expect(list[0].removedAt).toBe(list[0].endUtc! + DECLINED_KEEP_MS)
    expect(view(messageId).declinedId).toBe(list[0].id)
  })

  it('lists an invitation that was declined without ever being in the calendar', async () => {
    const id = view(await ingest(nextcloudRequest, ALICE)).id
    respondToInvitation(db, { invitationId: id, partstat: 'DECLINED' })
    expect(listDeclined(db, Date.UTC(2026, 9, 1))).toHaveLength(1)
  })

  it('restores with an answer: back in the calendar, the organizer is told', async () => {
    const messageId = await ingest(nextcloudRequest, ALICE)
    respondToInvitation(db, { invitationId: view(messageId).id, partstat: 'DECLINED' })
    sent.length = 0
    const [entry] = listDeclined(db, Date.UTC(2026, 9, 1))
    restoreDeclined(db, { id: entry.id, partstat: 'TENTATIVE' })
    expect(myPartstat()).toBe('TENTATIVE')
    expect(sent).toHaveLength(1)
    expect(sent[0].ics).toContain('PARTSTAT=TENTATIVE')
    expect(listDeclined(db, Date.UTC(2026, 9, 1))).toHaveLength(0)
    expect(view(messageId)).toMatchObject({ state: 'responded', respondedPartstat: 'TENTATIVE' })
  })

  it('restores without telling anyone: back as not answered', async () => {
    const messageId = await ingest(nextcloudRequest, ALICE)
    respondToInvitation(db, { invitationId: view(messageId).id, partstat: 'DECLINED' })
    sent.length = 0
    const [entry] = listDeclined(db, Date.UTC(2026, 9, 1))
    restoreDeclined(db, { id: entry.id, partstat: null })
    expect(myPartstat()).toBe('NEEDS-ACTION')
    expect(sent).toHaveLength(0)
    expect(view(messageId)).toMatchObject({ state: 'new', respondedPartstat: null })
  })

  it('removes an entry 30 days after the event ended, and keeps a series', async () => {
    for (const [ics, from] of [
      [nextcloudRequest, ALICE],
      [googleRequest, 'gina@gmail.example.com']
    ]) {
      respondToInvitation(db, {
        invitationId: view(await ingest(ics, from)).id,
        partstat: 'DECLINED'
      })
    }
    const end = Date.UTC(2026, 9, 20, 9, 0)
    expect(purgeDeclined(db, end + DECLINED_KEEP_MS - 1)).toBe(0)
    expect(purgeDeclined(db, end + DECLINED_KEEP_MS + 1)).toBe(1)
    const left = listDeclined(db, end + 10 * DECLINED_KEEP_MS)
    expect(left).toHaveLength(1)
    expect(left[0]).toMatchObject({ repeats: true, removedAt: null })
  })
})

describe('updates from the organizer', () => {
  async function accepted(): Promise<number> {
    const messageId = await ingest(nextcloudRequest, ALICE, true)
    respondToInvitation(db, { invitationId: view(messageId).id, partstat: 'ACCEPTED' })
    sent.length = 0
    return messageId
  }

  it('applies a verified change of details and keeps the answer', async () => {
    const first = await accepted()
    const second = await ingest(nextVersion('place'), ALICE, true)
    expect(findObjectByUid(db, UID)!.ics).toContain('LOCATION:Raum 2.01')
    expect(myPartstat()).toBe('ACCEPTED')
    expect(view(second)).toMatchObject({
      autoApplied: true,
      state: 'responded',
      respondedPartstat: 'ACCEPTED',
      changes: ['location'],
      needsNewAnswer: false,
      previous: { location: 'Raum 4.12, Hauptstraße 1' }
    })
    expect(view(first).outdated).toBe(true)
    expect(view(first).newer).toMatchObject({ messageId: second })
    expect(sent).toHaveLength(0)
  })

  it('applies a verified new time and asks for the answer again', async () => {
    await accepted()
    const second = await ingest(nextVersion('time'), ALICE, true)
    expect(findObjectByUid(db, UID)!.ics).toContain('DTSTART;TZID=Europe/Berlin:20261020T110000')
    expect(myPartstat()).toBe('NEEDS-ACTION')
    expect(view(second)).toMatchObject({
      autoApplied: true,
      state: 'new',
      changes: ['time'],
      needsNewAnswer: true
    })
  })

  it('leaves the event alone when the sender is not verified, or is not the organizer', async () => {
    await accepted()
    const unverified = await ingest(nextVersion('place'), ALICE, false)
    expect(findObjectByUid(db, UID)!.ics).toContain('Raum 4.12')
    expect(view(unverified)).toMatchObject({ autoApplied: false, state: 'new' })
    const stranger = await ingest(
      nextVersion('place').replace('20261002T080000Z', '20261003T080000Z'),
      'mallory@evil.example.net',
      true
    )
    expect(findObjectByUid(db, UID)!.ics).toContain('Raum 4.12')
    expect(view(stranger)).toMatchObject({ autoApplied: false, senderMismatch: true })
  })

  it('never puts an event into the calendar that is not there', async () => {
    const messageId = await ingest(nextcloudRequest, ALICE, true)
    expect(findObjectByUid(db, UID)).toBeUndefined()
    expect(view(messageId).autoApplied).toBe(false)
  })
})

describe('what the card shows', () => {
  it('finds the meeting link and tells where it came from', async () => {
    const v = view(await ingest(googleRequest, 'gina@gmail.example.com'))
    expect(v.conference).toEqual({
      url: 'https://meet.google.com/abc-defg-hij',
      provider: 'Google Meet',
      fromText: true
    })
    expect(view(await ingest(nextcloudRequest, ALICE)).conference).toBeNull()
  })

  it('shows the hours around the event and marks what clashes', async () => {
    const at = (h: number, m = 0): number => Date.UTC(2026, 9, 20, h, m)
    const add = (summary: string, startUtc: number, endUtc: number): void => {
      const wall = (ms: number): string => new Date(ms).toISOString().slice(0, 19)
      createEvent(
        {
          calendarId: calId,
          summary,
          location: null,
          description: null,
          time: { allDay: false, start: wall(startUtc), end: wall(endUtc), tzid: 'UTC' },
          rrule: null,
          status: null,
          transparency: null,
          alarms: [],
          attendees: [],
          organizer: null
        },
        db
      )
    }
    // The kick-off is 08:00–09:00 UTC
    add('Standup', at(6, 30), at(7))
    add('Planning', at(8, 30), at(10))
    add('Next day', at(30), at(31))
    const v = view(await ingest(nextcloudRequest, ALICE))
    expect(v.day).toEqual({
      startUtc: at(6),
      endUtc: at(13),
      events: [
        { summary: 'Standup', startUtc: at(6, 30), endUtc: at(7), clash: false },
        { summary: 'Planning', startUtc: at(8, 30), endUtc: at(10), clash: true }
      ]
    })
  })

  it('leaves the event itself out of its own day', async () => {
    const messageId = await ingest(nextcloudRequest, ALICE)
    respondToInvitation(db, { invitationId: view(messageId).id, partstat: 'ACCEPTED' })
    expect(view(messageId).day?.events).toEqual([])
  })
})

it('preserves reminders after organizer moves the meeting', async () => {
  const id = view(await ingest(nextcloudRequest, ALICE, true)).id
  respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED' })
  updateEvent(findObjectByUid(db, UID)!.id, 'all', null, {
    alarms: [
      {
        action: 'DISPLAY',
        relativeTo: 'START',
        absoluteUtc: null,
        offsetSeconds: -900,
        description: 'Reminder'
      }
    ]
  })
  expect(findObjectByUid(db, UID)!.ics).toContain('BEGIN:VALARM')
  const changed = await ingest(nextVersion('time').replace('SEQUENCE:1', 'SEQUENCE:2'), ALICE, true)
  expect(view(changed).autoApplied).toBe(true)
  expect(findObjectByUid(db, UID)!.ics).toContain('BEGIN:VALARM')
})

it('preserves silent choice when server event arrives during undo', async () => {
  db.prepare('UPDATE cal_accounts SET auto_schedule=1').run()
  const msg = await ingest(nextcloudRequest, ALICE, true)
  const id = view(msg).id
  expect(view(msg).serverHandlesReply).toBe(false)
  answerInvitation(db, { invitationId: id, partstat: 'ACCEPTED', silent: true })
  // Simulate CalDAV sync adding the server-managed event during the hold.
  createObjectFromIcs(calId, UID, nextcloudRequest.replace('METHOD:REQUEST\r\n', ''), db)
  db.prepare('DELETE FROM cal_pending_ops').run()
  db.prepare("UPDATE cal_objects SET pending_op=NULL,etag='known'").run()
  expect(view(msg).serverHandlesReply).toBe(true)
  commitAnswer(db, id)
  expect(db.prepare('SELECT count(*) as ops FROM cal_pending_ops').get()).toEqual({ ops: 0 })
  expect(view(msg)).toMatchObject({ state: 'new', pending: null, answerError: expect.any(String) })
  expect(sent).toHaveLength(0)
})

it.each(['REQUEST', 'CANCEL'])('blocks restore after a newer %s', async (method) => {
  const id = view(await ingest(nextcloudRequest, ALICE, true)).id
  respondToInvitation(db, { invitationId: id, partstat: 'DECLINED' })
  const [entry] = listDeclined(db, Date.UTC(2026, 9, 1))
  sent.length = 0
  const changed = await ingest(
    nextVersion('time').replace('METHOD:REQUEST', 'METHOD:' + method),
    ALICE,
    true
  )
  expect(view(changed).method).toBe(method)
  for (const partstat of ['ACCEPTED', null] as const) {
    expect(() => restoreDeclined(db, { id: entry.id, partstat })).toThrow(/nicht mehr aktuell/)
  }
  expect(sent).toHaveLength(0)
  expect(findObjectByUid(db, UID)).toBeUndefined()
  expect(view(changed).state).toBe('new')
  expect(listDeclined(db, Date.UTC(2026, 9, 1))).toEqual([entry])
})

describe('updates from the organizer for one meeting of a series', () => {
  const GINA = 'gina@gmail.example.com'
  const G_UID = 'abcdefghijklmnop1234567890@google.com'
  /** The meeting of 13 Oct alone, as its own invitation. */
  const oneMeeting = (change: 'place' | 'time' | 'none', rid = '20261013T130000Z'): string =>
    googleRequest
      .replace('RRULE:FREQ=WEEKLY;BYDAY=TU\r\n', `RECURRENCE-ID:${rid}\r\n`)
      .replace(
        'DTSTART:20261006T130000Z',
        `DTSTART:${change === 'time' ? '20261013T150000Z' : rid}`
      )
      .replace(
        'DTEND:20261006T133000Z',
        `DTEND:${change === 'time' ? '20261013T153000Z' : '20261013T133000Z'}`
      )
      .replace('DTSTAMP:20261003T120000Z', 'DTSTAMP:20261005T120000Z')
      .replace('SEQUENCE:0', change === 'time' ? 'SEQUENCE:1' : 'SEQUENCE:0')
      .replace(
        'LOCATION:Google Meet',
        change === 'place' ? 'LOCATION:Raum 7' : 'LOCATION:Google Meet'
      )
  const partstats = (): string[] =>
    new ICAL.Component(ICAL.parse(findObjectByUid(db, G_UID)!.ics))
      .getAllSubcomponents('vevent')
      .map((ev) =>
        String(
          ev
            .getAllProperties('attendee')
            .find((a) => String(a.getFirstValue()).toLowerCase().includes('bob@mail'))
            ?.getParameter('partstat')
        )
      )

  async function acceptedSeries(): Promise<void> {
    const messageId = await ingest(googleRequest, GINA, true)
    respondToInvitation(db, { invitationId: view(messageId).id, partstat: 'ACCEPTED' })
    sent.length = 0
  }

  it('applies new details to that meeting and keeps the answer', async () => {
    await acceptedSeries()
    const update = await ingest(oneMeeting('place'), GINA, true)
    const ics = findObjectByUid(db, G_UID)!.ics
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=TU')
    expect(ics).toContain('RECURRENCE-ID:20261013T130000Z')
    expect(ics).toContain('LOCATION:Raum 7')
    expect(partstats()).toEqual(['ACCEPTED', 'ACCEPTED'])
    expect(view(update)).toMatchObject({
      autoApplied: true,
      state: 'responded',
      needsNewAnswer: false
    })
    expect(sent).toHaveLength(0)
  })

  it('applies a new time for that meeting and asks again for it only', async () => {
    await acceptedSeries()
    const update = await ingest(oneMeeting('time'), GINA, true)
    expect(findObjectByUid(db, G_UID)!.ics).toContain('DTSTART:20261013T150000Z')
    expect(partstats().sort()).toEqual(['ACCEPTED', 'NEEDS-ACTION'])
    expect(view(update)).toMatchObject({ autoApplied: true, state: 'new', needsNewAnswer: true })
  })

  it('leaves a meeting alone that the series does not have, or that is not verified', async () => {
    await acceptedSeries()
    const before = findObjectByUid(db, G_UID)!.ics
    const wrongDay = await ingest(oneMeeting('place', '20261014T130000Z'), GINA, true)
    expect(view(wrongDay).autoApplied).toBe(false)
    const unverified = await ingest(oneMeeting('place'), GINA, false)
    expect(view(unverified).autoApplied).toBe(false)
    expect(findObjectByUid(db, G_UID)!.ics).toBe(before)
  })
})

describe('answering one meeting of a series ("Only this one")', () => {
  const GINA = 'gina@gmail.example.com'
  const G_UID = 'abcdefghijklmnop1234567890@google.com'
  const RID = '2026-10-13T13:00:00Z'
  const NOW = Date.UTC(2026, 9, 7)

  async function acceptedSeries(): Promise<number> {
    const messageId = await ingest(googleRequest, GINA)
    respondToInvitation(db, { invitationId: view(messageId).id, partstat: 'ACCEPTED' })
    sent.length = 0
    return messageId
  }
  const reply = (): ICAL.Component =>
    new ICAL.Component(ICAL.parse(sent[0].ics)).getFirstSubcomponent('vevent')!

  it('declines one meeting: it leaves the series, the reply names it, the series stays accepted', async () => {
    const messageId = await acceptedSeries()
    const id = view(messageId).id
    respondToInvitation(db, { invitationId: id, partstat: 'DECLINED', occurrence: RID })
    const ics = findObjectByUid(db, G_UID)!.ics
    expect(ics).toContain('EXDATE')
    expect(myPartstat(G_UID)).toBe('ACCEPTED')
    expect(sent).toHaveLength(1)
    expect(sent[0].method).toBe('REPLY')
    expect(String(reply().getFirstPropertyValue('recurrence-id'))).toContain('2026-10-13T13:00:00')
    expect(reply().getFirstProperty('attendee')!.getParameter('partstat')).toBe('DECLINED')
    expect(view(messageId)).toMatchObject({ state: 'responded', respondedPartstat: 'ACCEPTED' })
    const declined = listDeclined(db, NOW)
    expect(declined).toHaveLength(1)
    expect(declined[0]).toMatchObject({ recurrenceId: RID, repeats: false })
    expect(view(messageId).occurrenceAnswers).toEqual([])

    // Restore puts the one meeting back
    restoreDeclined(db, { id: declined[0].id, partstat: 'TENTATIVE' })
    const back = findObjectByUid(db, G_UID)!.ics
    expect(back).not.toContain('EXDATE')
    expect(back).toContain('RECURRENCE-ID')
    expect(back).toContain('RRULE:FREQ=WEEKLY;BYDAY=TU')
  })

  it('answers one meeting with maybe: an exception with its own answer, reply for that meeting', async () => {
    const messageId = await acceptedSeries()
    respondToInvitation(db, {
      invitationId: view(messageId).id,
      partstat: 'TENTATIVE',
      occurrence: RID
    })
    const root = new ICAL.Component(ICAL.parse(findObjectByUid(db, G_UID)!.ics))
    expect(root.getAllSubcomponents('vevent')).toHaveLength(2)
    expect(sent).toHaveLength(1)
    expect(reply().getFirstProperty('attendee')!.getParameter('partstat')).toBe('TENTATIVE')
    expect(reply().hasProperty('recurrence-id')).toBe(true)
    expect(view(messageId)).toMatchObject({ state: 'responded', respondedPartstat: 'ACCEPTED' })
  })

  it('refuses before the series is answered, and for a date the series does not have', async () => {
    const messageId = await ingest(googleRequest, GINA)
    const id = view(messageId).id
    expect(() =>
      respondToInvitation(db, { invitationId: id, partstat: 'DECLINED', occurrence: RID })
    ).toThrow(/zuerst auf die Serie/)
    respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED' })
    sent.length = 0
    expect(() =>
      respondToInvitation(db, {
        invitationId: id,
        partstat: 'DECLINED',
        occurrence: '2026-10-14T13:00:00Z'
      })
    ).toThrow(/gibt es in der Serie nicht/)
    expect(sent).toHaveLength(0)
  })

  it('holds the answer for one meeting like any other, and says which meeting', async () => {
    const messageId = await acceptedSeries()
    const id = view(messageId).id
    answerInvitation(db, { invitationId: id, partstat: 'DECLINED', occurrence: RID }, 1000)
    expect(view(messageId).pending).toEqual({
      partstat: 'DECLINED',
      sendsAt: 1000 + ANSWER_HOLD_MS,
      occurrence: RID
    })
    expect(findObjectByUid(db, G_UID)!.ics).not.toContain('EXDATE')
    commitAnswer(db, id)
    expect(findObjectByUid(db, G_UID)!.ics).toContain('EXDATE')
  })
})

describe("one meeting of a series keeps the organizer's version", () => {
  const GINA = 'gina@gmail.example.com'
  const G_UID = 'abcdefghijklmnop1234567890@google.com'
  const RID = '2026-10-13T13:00:00Z'
  const RID2 = '2026-10-20T13:00:00Z'
  /** The series after one update from the organizer: SEQUENCE:1 */
  const series1 = googleRequest.replace('SEQUENCE:0', 'SEQUENCE:1')

  async function acceptedSeries(): Promise<number> {
    const messageId = await ingest(series1, GINA)
    respondToInvitation(db, { invitationId: view(messageId).id, partstat: 'ACCEPTED' })
    sent.length = 0
    return messageId
  }
  const lastReply = (): ICAL.Component =>
    new ICAL.Component(ICAL.parse(sent[sent.length - 1].ics)).getFirstSubcomponent('vevent')!
  const meetingPartstat = (rid: string): string | null =>
    myPartstatIn(findObjectByUid(db, G_UID)!.ics, myAddresses(db), rid).partstat

  it('declining one meeting is no new revision: the invitation stays current', async () => {
    const messageId = await acceptedSeries()
    const id = view(messageId).id
    respondToInvitation(db, { invitationId: id, partstat: 'DECLINED', occurrence: RID })
    const obj = findObjectByUid(db, G_UID)!
    expect(obj.ics).toContain('EXDATE')
    expect(obj.sequence).toBe(1)
    expect(obj.ics).toMatch(/SEQUENCE:1\r\n/)
    expect(view(messageId).outdated).toBe(false)
    expect(view(messageId).nextOccurrence).not.toBeNull()
    // Another meeting can still be answered on its own
    respondToInvitation(db, { invitationId: id, partstat: 'TENTATIVE', occurrence: RID2 })
    expect(meetingPartstat(RID2)).toBe('TENTATIVE')
    expect(String(lastReply().getFirstPropertyValue('sequence'))).toBe('1')
  })

  it("the reply for one meeting carries the organizer's SEQUENCE", async () => {
    const messageId = await acceptedSeries()
    respondToInvitation(db, {
      invitationId: view(messageId).id,
      partstat: 'TENTATIVE',
      occurrence: RID
    })
    expect(sent).toHaveLength(1)
    expect(String(lastReply().getFirstPropertyValue('recurrence-id'))).toContain(
      '2026-10-13T13:00:00'
    )
    expect(String(lastReply().getFirstPropertyValue('sequence'))).toBe('1')
    // The stored exception has the organizer's revision too
    const root = new ICAL.Component(ICAL.parse(findObjectByUid(db, G_UID)!.ics))
    const override = root
      .getAllSubcomponents('vevent')
      .find((ev) => ev.hasProperty('recurrence-id'))!
    expect(String(override.getFirstPropertyValue('sequence'))).toBe('1')
  })

  it('a silent or failed answer for one meeting can be sent again', async () => {
    const messageId = await acceptedSeries()
    const id = view(messageId).id
    respondToInvitation(db, {
      invitationId: id,
      partstat: 'TENTATIVE',
      occurrence: RID,
      silent: true
    })
    expect(sent).toHaveLength(0)
    respondToInvitation(db, { invitationId: id, partstat: 'TENTATIVE', occurrence: RID })
    expect(sent).toHaveLength(1)
    respondToInvitation(db, { invitationId: id, partstat: 'TENTATIVE', occurrence: RID })
    expect(sent).toHaveLength(1)
    // The reply did not get through: the same answer goes out again
    db.prepare(
      `INSERT INTO cal_itip_delivery (uid, recipient, method, channel, state, updated_at)
       VALUES (?, ?, 'REPLY', 'mail', 'failed', 1)
       ON CONFLICT(uid, recipient) DO UPDATE SET method = 'REPLY', state = 'failed'`
    ).run(G_UID, GINA)
    respondToInvitation(db, { invitationId: id, partstat: 'TENTATIVE', occurrence: RID })
    expect(sent).toHaveLength(2)
  })

  it('a meeting the organizer moved by several days can still be answered', async () => {
    const messageId = await acceptedSeries()
    // The organizer moves the meeting of 13 Oct to 18 Oct (verified update, applied)
    const moved = series1
      .replace('RRULE:FREQ=WEEKLY;BYDAY=TU\r\n', 'RECURRENCE-ID:20261013T130000Z\r\n')
      .replace('DTSTART:20261006T130000Z', 'DTSTART:20261018T130000Z')
      .replace('DTEND:20261006T133000Z', 'DTEND:20261018T133000Z')
      .replace('DTSTAMP:20261003T120000Z', 'DTSTAMP:20261005T120000Z')
      .replace('SEQUENCE:1', 'SEQUENCE:2')
    await ingest(moved, GINA, true)
    expect(findObjectByUid(db, G_UID)!.ics).toContain('DTSTART:20261018T130000Z')
    sent.length = 0
    respondToInvitation(db, {
      invitationId: view(messageId).id,
      partstat: 'TENTATIVE',
      occurrence: RID
    })
    expect(meetingPartstat(RID)).toBe('TENTATIVE')
    expect(sent).toHaveLength(1)
  })

  it("compares an answer for one meeting with that meeting's answer", async () => {
    const messageId = await acceptedSeries()
    const id = view(messageId).id
    respondToInvitation(db, { invitationId: id, partstat: 'TENTATIVE', occurrence: RID })
    expect(meetingPartstat(RID)).toBe('TENTATIVE')
    // Accepting that meeting again: the series is accepted, the meeting is not
    respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED', occurrence: RID })
    expect(meetingPartstat(RID)).toBe('ACCEPTED')
    expect(sent).toHaveLength(2)
    expect(lastReply().getFirstProperty('attendee')!.getParameter('partstat')).toBe('ACCEPTED')
    // The same answer once more sends nothing
    respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED', occurrence: RID })
    expect(sent).toHaveLength(2)
  })
})

describe('Restore from Declined is held for the undo window', () => {
  const NOW = Date.UTC(2026, 9, 1)
  const declined = async (): Promise<number> => {
    const messageId = await ingest(nextcloudRequest, ALICE)
    respondToInvitation(db, { invitationId: view(messageId).id, partstat: 'DECLINED' })
    sent.length = 0
    return listDeclined(db, NOW)[0].id
  }
  const objects = (): number =>
    (db.prepare('SELECT COUNT(*) AS n FROM cal_objects').get() as { n: number }).n

  it('puts nothing back and sends nothing until the window is over; undo leaves it declined', async () => {
    const id = await declined()
    const before = objects()
    expect(holdRestore(db, { id, partstat: 'ACCEPTED' }, 1000)).toEqual({ sendsAt: 11_000 })
    expect(listDeclined(db, NOW)[0].pending).toEqual({ partstat: 'ACCEPTED', sendsAt: 11_000 })
    expect(objects()).toBe(before)
    expect(sent).toHaveLength(0)

    undoRestore(db, id)
    expect(listDeclined(db, NOW)[0].pending).toBeNull()
    commitRestore(db, id) // nothing is held any more
    expect(objects()).toBe(before)
    expect(sent).toHaveLength(0)

    holdRestore(db, { id, partstat: 'ACCEPTED' })
    commitRestore(db, id)
    expect(listDeclined(db, NOW)).toHaveLength(0)
    expect(myPartstat()).toBe('ACCEPTED')
    expect(sent).toHaveLength(1)
  })

  it('keeps the reason when the held Restore cannot be carried out', async () => {
    const id = await declined()
    holdRestore(db, { id, partstat: null })
    db.prepare('DELETE FROM calendars').run()
    commitRestore(db, id)
    const after = listDeclined(db, NOW)[0]
    expect(after.pending).toBeNull()
    expect(after.restoreError).toBeTruthy()
  })

  it('a held Restore is not purged, and is carried out at the next start', async () => {
    const id = await declined()
    holdRestore(db, { id, partstat: null }, NOW)
    expect(listDeclined(db, NOW + 400 * 24 * 3600 * 1000)).toHaveLength(1)
    vi.useFakeTimers()
    try {
      resumeHeldAnswers(db, NOW + 60_000)
      vi.runAllTimers()
    } finally {
      vi.useRealTimers()
    }
    expect(myPartstat()).toBe('NEEDS-ACTION')
  })
})
