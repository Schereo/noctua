import type Database from 'better-sqlite3-multiple-ciphers'
import { UserError } from '@shared/errors'
import type { CalendarAttendee } from '@shared/calendar-types'
import type { InvitationRespondInput, InvitationView, RsvpPartstat } from '@shared/invitation-types'
import { getSetting } from '../db'
import type { ParsedCalendarPart } from '../mail/parser'
import { defaultEditContext, type EditContext } from './edit'
import { forgetDeclined, recordDeclined } from './declined'
import { listDelivery } from './delivery'
import { findZone } from './tz'
import { calendarAccountAddresses, myAddresses } from './identity'
import { parseCalendar, vtimezonesOf } from './ics'
import {
  buildReplyIcs,
  buildStoredCopy,
  clientSchedules,
  compareRevision,
  findMyAttendee,
  mergeInvitation,
  myPartstatIn,
  organizerOf,
  parseItip,
  setAttendeePartstat,
  type ItipMessage,
  type Partstat
} from './itip'
import { renderInviteMail, type MailLang } from './invite-mail'
import {
  changesBetween,
  conferenceOf,
  dayAround,
  inviteState,
  newestVersion,
  previousVersion,
  scheduleDiffers
} from './invite-view'
import { mailWhen } from './invite-mail-model'
import {
  answerOneMeeting,
  nextOccurrence,
  occurrenceAnswers,
  occurrenceOf,
  organizerHas,
  recordOccurrenceReply
} from './invite-occurrence'
import { answerAsOf, chosenAnswerAs, replySender } from './invite-identity'
import { daysAround } from './invite-week'
import {
  canProposeFor,
  counterOf,
  keptOf,
  myProposalOf,
  withEventDetails
} from './invite-proposals'
import { sendItipMail } from './mailer'
import {
  getCalAccount,
  getCalendar,
  type CalAccountRow,
  type CalendarRow,
  type CalObjectRow
} from './repo'
import {
  applyIcsToObject,
  createObjectFromIcs,
  deleteEventInTx,
  excludeOccurrenceInTx,
  notifyCalendarWrite
} from './service'

/**
 * Incoming invitations (iMIP): parsing at ingest, card for the mail view,
 * RSVP and processing of replies. Mails are untrusted — an event is never
 * created without user action. Only exception: a REPLY that updates the
 * PARTSTAT of an attendee on an event that WE organize,
 * and whose sender address matches the attendee.
 */

const MAX_PARTS_PER_MESSAGE = 4
const VISIBLE_METHODS = new Set(['REQUEST', 'CANCEL', 'REPLY', 'COUNTER', 'DECLINECOUNTER'])

export interface InvitationRow {
  id: number
  message_id: number
  part_index: number
  uid: string
  method: string
  sequence: number
  dtstamp: number | null
  organizer: string | null
  organizer_name: string | null
  summary: string | null
  location: string | null
  description: string | null
  start_utc: number | null
  end_utc: number | null
  all_day: number
  start_day: string | null
  end_day: string | null
  tzid: string | null
  rrule: string | null
  recurrence_id: string | null
  attendees_json: string
  my_address: string | null
  my_partstat: string | null
  ics: string
  cal_object_id: number | null
  state: string
  responded_partstat: string | null
  responded_at: number | null
  created_at: number
}

function lang(): MailLang {
  return getSetting('ui.language') === 'en' ? 'en' : 'de'
}

// --- Calendar object by UID ------------------------------------------------------------------------

/** Event in the user's calendar (by UID). Prefers accounts with server scheduling. */
export function findObjectByUid(db: Database.Database, uid: string): CalObjectRow | undefined {
  return db
    .prepare(
      `SELECT o.* FROM cal_objects o
         JOIN calendars c ON c.id = o.calendar_id
         JOIN cal_accounts a ON a.id = c.account_id
        WHERE o.uid = ? AND o.component = 'VEVENT' AND o.pending_op IS NOT 'delete'
        ORDER BY a.auto_schedule DESC, o.id LIMIT 1`
    )
    .get(uid) as CalObjectRow | undefined
}

function accountOfObject(db: Database.Database, obj: CalObjectRow): CalAccountRow | undefined {
  const cal = getCalendar(db, obj.calendar_id)
  return cal ? getCalAccount(db, cal.account_id) : undefined
}

/** Default calendar for "Accept": first writable VEVENT calendar of the matching account. */
export function suggestCalendarId(
  db: Database.Database,
  mailAccountId: number,
  address: string | null
): number | null {
  const calendars = db
    .prepare(
      `SELECT c.*, a.mail_account_id, a.username, a.user_addresses FROM calendars c
         JOIN cal_accounts a ON a.id = c.account_id
        WHERE c.read_only = 0 AND (',' || c.components || ',') LIKE '%,VEVENT,%'
        ORDER BY c.account_id, c.sort_order, c.id`
    )
    .all() as Array<
    CalendarRow & { mail_account_id: number | null; username: string; user_addresses: string }
  >
  if (calendars.length === 0) return null
  // The calendar this account's last answer went into
  const remembered = db
    .prepare('SELECT calendar_id FROM cal_invite_calendar WHERE mail_account_id = ?')
    .get(mailAccountId) as { calendar_id: number } | undefined
  if (remembered && calendars.some((c) => c.id === remembered.calendar_id))
    return remembered.calendar_id
  const addr = address?.toLowerCase() ?? null
  const matches = calendars.filter(
    (c) =>
      c.mail_account_id === mailAccountId ||
      (addr !== null &&
        (c.username.toLowerCase() === addr ||
          calendarAccountAddresses({
            username: c.username,
            user_addresses: c.user_addresses
          }).includes(addr)))
  )
  if (matches.length > 0) return matches[0].id
  const configured = Number(getSetting('calendar.defaultCalendarId') ?? '')
  if (Number.isFinite(configured) && calendars.some((c) => c.id === configured)) return configured
  return calendars[0].id
}

// --- Ingest ---------------------------------------------------------------------------------------

/**
 * Stores the invitation parts of a mail (from storeBody). Never throws — a
 * broken invitation must not disrupt mail fetching.
 */
export function storeInvitations(
  db: Database.Database,
  messageId: number,
  parts: ParsedCalendarPart[] | undefined
): void {
  if (!parts || parts.length === 0) return
  try {
    const msg = db
      .prepare('SELECT account_id, from_addr FROM messages WHERE id = ?')
      .get(messageId) as { account_id: number; from_addr: string | null } | undefined
    if (!msg) return
    const account = db.prepare('SELECT email FROM accounts WHERE id = ?').get(msg.account_id) as
      { email: string } | undefined
    const mine = myAddresses(db)
    const seen = new Set<string>()
    let index = 0
    for (const part of parts.slice(0, MAX_PARTS_PER_MESSAGE)) {
      const parsed = parseItip(part.content, part.method)
      if (!parsed) continue
      // text/calendar alternative and .ics attachment are the same invitation
      const key = `${parsed.method}|${parsed.uid}|${parsed.sequence}|${parsed.recurrenceId ?? ''}`
      if (seen.has(key)) continue
      seen.add(key)
      const partIndex = index++
      const meAtt = findMyAttendee(parsed.attendees, mine)
      const myAddress =
        parsed.method === 'REPLY' ? null : (meAtt?.email ?? account?.email.toLowerCase() ?? null)
      const obj = findObjectByUid(db, parsed.uid)
      db.prepare(
        `INSERT INTO invitations (message_id, part_index, uid, method, sequence, dtstamp, organizer,
           organizer_name, summary, location, description, start_utc, end_utc, all_day, start_day,
           end_day, tzid, rrule, recurrence_id, attendees_json, my_address, my_partstat, ics,
           cal_object_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(message_id, part_index) DO UPDATE SET
           uid = excluded.uid, method = excluded.method, sequence = excluded.sequence,
           dtstamp = excluded.dtstamp, organizer = excluded.organizer,
           organizer_name = excluded.organizer_name, summary = excluded.summary,
           location = excluded.location, description = excluded.description,
           start_utc = excluded.start_utc, end_utc = excluded.end_utc, all_day = excluded.all_day,
           start_day = excluded.start_day, end_day = excluded.end_day, tzid = excluded.tzid,
           rrule = excluded.rrule, recurrence_id = excluded.recurrence_id,
           attendees_json = excluded.attendees_json,
           my_address = COALESCE(invitations.my_address, excluded.my_address),
           my_partstat = excluded.my_partstat, ics = excluded.ics,
           cal_object_id = excluded.cal_object_id`
      ).run(
        messageId,
        partIndex,
        parsed.uid,
        parsed.method,
        parsed.sequence,
        parsed.dtstamp,
        parsed.organizer?.email ?? null,
        parsed.organizer?.name ?? null,
        parsed.summary,
        parsed.location,
        parsed.description,
        parsed.startUtc,
        parsed.endUtc,
        parsed.allDay ? 1 : 0,
        parsed.startDay,
        parsed.endDay,
        parsed.tzid,
        parsed.rrule,
        parsed.recurrenceId,
        JSON.stringify(parsed.attendees),
        myAddress,
        meAtt?.partstat ?? null,
        parsed.ics,
        obj?.id ?? null,
        Date.now()
      )
      if (parsed.method === 'REPLY') {
        const row = db
          .prepare('SELECT id FROM invitations WHERE message_id = ? AND part_index = ?')
          .get(messageId, partIndex) as { id: number }
        processReply(db, row.id, parsed, msg.from_addr)
      }
    }
  } catch (error) {
    console.warn(
      `[invitations] Einladung nicht verarbeitet: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}

/**
 * An attendee's reply (REPLY). Only applied if
 * (a) we are the event's organizer, (b) the mail's sender exactly matches the
 * attendee whose PARTSTAT changes (spoofing protection),
 * (c) the attendee is in our event and (d) the reply is not based on
 * an older SEQUENCE. Everything else is ignored.
 */
function processReply(
  db: Database.Database,
  invitationId: number,
  reply: ItipMessage,
  senderAddr: string | null
): void {
  const setState = (state: string): void => {
    db.prepare('UPDATE invitations SET state = ? WHERE id = ?').run(state, invitationId)
  }
  const sender = senderAddr?.toLowerCase() ?? null
  const att = sender ? reply.attendees.find((a) => a.email.toLowerCase() === sender) : undefined
  const partstat = att?.partstat
  if (!att || !partstat || !['ACCEPTED', 'TENTATIVE', 'DECLINED'].includes(partstat)) {
    setState('reply-ignored')
    return
  }
  const obj = findObjectByUid(db, reply.uid)
  const mine = myAddresses(db)
  if (!obj || !mine.has(organizerOf(obj.ics) ?? '') || reply.sequence < obj.sequence) {
    setState('reply-ignored')
    return
  }
  const res = setAttendeePartstat(
    obj.ics,
    new Set([att.email.toLowerCase()]),
    partstat,
    reply.recurrenceId
  )
  if (!res.matched) {
    setState('reply-ignored')
    return
  }
  if (res.changed) {
    try {
      applyIcsToObject(obj.id, res.ics, db)
    } catch (error) {
      // e.g. read-only calendar
      console.warn(
        `[invitations] Antwort nicht übernommen: ${error instanceof Error ? error.message : String(error)}`
      )
      setState('reply-ignored')
      return
    }
  }
  db.prepare('UPDATE invitations SET state = ?, cal_object_id = ? WHERE id = ?').run(
    'reply-applied',
    obj.id,
    invitationId
  )
}

// --- View -------------------------------------------------------------------------------------------

export function parseAttendeesJson(json: string): CalendarAttendee[] {
  try {
    const v = JSON.parse(json) as unknown
    return Array.isArray(v) ? (v as CalendarAttendee[]) : []
  } catch {
    return []
  }
}

export function isOutdated(
  db: Database.Database,
  row: Pick<InvitationRow, 'uid' | 'method' | 'recurrence_id' | 'sequence' | 'dtstamp'>,
  obj: CalObjectRow | undefined
): boolean {
  if (row.method !== 'REQUEST' && row.method !== 'CANCEL') return false
  if (obj && row.recurrence_id === null && obj.sequence > row.sequence) return true
  const others = db
    .prepare(
      `SELECT method, sequence, dtstamp FROM invitations
        WHERE uid = ? AND recurrence_id IS ? AND method IN ('REQUEST', 'CANCEL')`
    )
    .all(row.uid, row.recurrence_id) as Array<
    Pick<InvitationRow, 'method' | 'sequence' | 'dtstamp'>
  >
  return others.some((other) => {
    const revision = compareRevision(other, row)
    return revision > 0 || (revision === 0 && other.method === 'CANCEL' && row.method === 'REQUEST')
  })
}

/** Whether the invitation's time is tied to a zone, or only assumed to be in the system zone. */
function timeZoneKnown(row: InvitationRow): boolean {
  if (row.all_day === 1 || row.start_utc === null) return true
  if (row.tzid === null) return false // floating time
  if (findZone(row.tzid)) return true
  try {
    return findZone(row.tzid, vtimezonesOf(parseCalendar(row.ics))) !== null
  } catch {
    return false
  }
}

function heldOccurrence(optsJson: string | null | undefined): string | null {
  try {
    const value = JSON.parse(optsJson ?? '{}') as { occurrence?: unknown }
    return typeof value.occurrence === 'string' ? value.occurrence : null
  } catch {
    return null
  }
}

export function toInvitationView(
  db: Database.Database,
  raw: InvitationRow,
  senderAddr: string | null,
  mailAccountId: number
): InvitationView {
  const row = withEventDetails(db, raw)
  const mine = myAddresses(db)
  const attendees = parseAttendeesJson(row.attendees_json)
  const obj = findObjectByUid(db, row.uid)
  const cal = obj ? getCalendar(db, obj.calendar_id) : undefined
  const account = obj ? accountOfObject(db, obj) : undefined
  const stored = obj ? myPartstatIn(obj.ics, mine, row.recurrence_id) : null
  const organizerIsMe = obj ? mine.has(organizerOf(obj.ics) ?? '') : false
  const serverHandlesReply =
    !!obj &&
    account?.auto_schedule === 1 &&
    stored?.hasMe === true &&
    !organizerIsMe &&
    !clientSchedules(obj.ics)
  const replyAtt = row.method === 'REPLY' ? attendees[0] : undefined
  const orgEmail = row.organizer
  const isRequest = row.method === 'REQUEST'
  // A proposal shows the user's day around the proposed time
  const withDay = isRequest || row.method === 'COUNTER'
  const prev = previousVersion(db, row)
  const changes = prev ? changesBetween(prev, row) : []
  const state = inviteState(db, row.id)
  const outdated = isOutdated(db, row, obj)
  const suggested = suggestCalendarId(db, mailAccountId, row.my_address)
  // A series invitation whose series is in the calendar: single meetings can be answered
  const inSeries =
    isRequest &&
    !outdated &&
    row.recurrence_id === null &&
    row.rrule !== null &&
    obj !== undefined &&
    stored?.hasMe === true &&
    !organizerIsMe
  const declined = db
    .prepare('SELECT id FROM cal_declined WHERE uid = ? AND recurrence_id = ?')
    .get(row.uid, row.recurrence_id ?? '') as { id: number } | undefined
  return {
    id: row.id,
    messageId: row.message_id,
    method: row.method as InvitationView['method'],
    uid: row.uid,
    sequence: row.sequence,
    summary: row.summary,
    location: row.location,
    description: row.description,
    organizer: orgEmail ? { email: orgEmail, name: row.organizer_name } : null,
    senderMismatch:
      (row.method === 'REQUEST' || row.method === 'CANCEL') &&
      !!orgEmail &&
      !!senderAddr &&
      orgEmail.toLowerCase() !== senderAddr.toLowerCase(),
    startUtc: row.start_utc,
    endUtc: row.end_utc,
    allDay: row.all_day === 1,
    startDay: row.start_day,
    endDay: row.end_day,
    tzid: row.tzid,
    timeZoneKnown: timeZoneKnown(row),
    rrule: row.rrule,
    recurrenceId: row.recurrence_id,
    attendeeCount: attendees.length,
    attendees: attendees.slice(0, 20),
    myAddress: row.my_address,
    answerAs: isRequest ? answerAsOf(db, row, mailAccountId) : null,
    myPartstat: row.my_partstat,
    state: row.state as InvitationView['state'],
    respondedPartstat: row.responded_partstat,
    outdated,
    localEvent:
      obj && cal
        ? {
            objectId: obj.id,
            calendarId: cal.id,
            calendarName: cal.display_name,
            myPartstat: stored?.partstat ?? null,
            recurrenceId: row.recurrence_id
          }
        : null,
    suggestedCalendarId: suggested,
    serverHandlesReply,
    reply: replyAtt
      ? { email: replyAtt.email, name: replyAtt.name, partstat: replyAtt.partstat }
      : null,
    conference: conferenceOf(row.ics),
    changes,
    previous:
      prev && changes.length > 0
        ? {
            summary: prev.summary,
            location: prev.location,
            startUtc: prev.start_utc,
            endUtc: prev.end_utc,
            allDay: prev.all_day === 1
          }
        : null,
    needsNewAnswer:
      !!prev &&
      prev.state === 'responded' &&
      row.state !== 'responded' &&
      scheduleDiffers(prev, row),
    autoApplied: state?.auto_applied === 1,
    day: withDay ? dayAround(db, row, obj?.id ?? null) : null,
    week: isRequest ? daysAround(db, row, obj?.id ?? null) : null,
    pending:
      state?.pending_partstat && state.pending_until !== null
        ? {
            partstat: state.pending_partstat as RsvpPartstat,
            sendsAt: state.pending_until,
            occurrence: heldOccurrence(state.pending_opts)
          }
        : null,
    answerError: state?.error ?? null,
    replyError: isRequest && row.state === 'responded' ? replyFailure(db, row.uid) : null,
    replyQueued: isRequest && row.state === 'responded' && replyQueued(db, row.uid),
    respondedAt: row.responded_at,
    respondedSilent: state?.silent === 1,
    seriesMissing: isRequest && row.recurrence_id !== null && !obj,
    calendarRemembered:
      db
        .prepare('SELECT 1 FROM cal_invite_calendar WHERE mail_account_id = ? AND calendar_id IS ?')
        .get(mailAccountId, suggested) !== undefined,
    declinedId: declined?.id ?? null,
    nextOccurrence: inSeries ? nextOccurrence(obj.ics, Date.now()) : null,
    occurrenceAnswers: inSeries ? occurrenceAnswers(db, row.uid, obj.ics, mine, Date.now()) : [],
    newer: outdated ? newestVersion(db, row) : null,
    counter: counterOf(row, obj, senderAddr, mine),
    myProposal: myProposalOf(db, row, outdated),
    canPropose: canProposeFor(row, outdated, serverHandlesReply, organizerIsMe),
    kept: keptOf(db, row, obj, senderAddr)
  }
}

/** Invitation cards of a message (REQUEST/CANCEL/REPLY/COUNTER/DECLINECOUNTER only). */
export function getInvitationsForMessage(
  db: Database.Database,
  messageId: number
): InvitationView[] {
  const msg = db
    .prepare('SELECT account_id, from_addr FROM messages WHERE id = ?')
    .get(messageId) as { account_id: number; from_addr: string | null } | undefined
  if (!msg) return []
  const rows = db
    .prepare('SELECT * FROM invitations WHERE message_id = ? ORDER BY part_index')
    .all(messageId) as InvitationRow[]
  return rows
    .filter((r) => VISIBLE_METHODS.has(r.method))
    .map((r) => toInvitationView(db, r, msg.from_addr, msg.account_id))
}

// --- RSVP -----------------------------------------------------------------------------------------------

export interface RespondResult {
  path: 'server' | 'imip' | 'local'
  objectId: number | null
  mailQueued: boolean
}

export function requireInvitation(db: Database.Database, id: number): InvitationRow {
  const row = db.prepare('SELECT * FROM invitations WHERE id = ?').get(id) as
    InvitationRow | undefined
  if (!row) throw new UserError('Einladung nicht gefunden', 'Invitation not found')
  return row
}

/**
 * Records the user's answer on all mails about the same event. `partstat`
 * null: the event is back without an answer (restored without telling anyone).
 */
export function markAnswered(
  db: Database.Database,
  uid: string,
  recurrenceId: string | null,
  partstat: string | null,
  silent: boolean
): void {
  db.prepare(
    `UPDATE invitations SET state = ?, responded_partstat = ?, responded_at = ?
      WHERE uid = ? AND recurrence_id IS ? AND method = 'REQUEST'`
  ).run(partstat ? 'responded' : 'new', partstat, partstat ? Date.now() : null, uid, recurrenceId)
  db.prepare(
    `INSERT INTO cal_invite_state (invitation_id, silent)
       SELECT id, ? FROM invitations WHERE uid = ? AND recurrence_id IS ? AND method = 'REQUEST'
     ON CONFLICT(invitation_id) DO UPDATE SET silent = excluded.silent, error = NULL`
  ).run(silent ? 1 : 0, uid, recurrenceId)
}

/**
 * Determine the reply path (pure decision, testable separately):
 * - 'server': the event already lives in an account with calendar-auto-schedule and contains
 *   us as ATTENDEE → only change the server copy, the server sends the reply.
 *   NO iMIP mail (otherwise the organizer gets a duplicate reply).
 * - 'imip': otherwise store the event locally (SCHEDULE-AGENT=CLIENT on the ORGANIZER so the
 *   server does not reply as well) and send the reply by mail via the outbox.
 */
export function chooseRsvpPath(db: Database.Database, row: InvitationRow): 'server' | 'imip' {
  const obj = findObjectByUid(db, row.uid)
  if (!obj) return 'imip'
  const account = accountOfObject(db, obj)
  if (account?.auto_schedule !== 1 || clientSchedules(obj.ics)) return 'imip'
  const mine = myAddresses(db)
  if (mine.has(organizerOf(obj.ics) ?? '')) return 'imip'
  return myPartstatIn(obj.ics, mine, row.recurrence_id).hasMe ||
    myPartstatIn(obj.ics, mine, null).hasMe
    ? 'server'
    : 'imip'
}

/** What a reply needs to know about the invitation it answers. */
export interface ReplySource {
  uid: string
  ics: string
  summary: string | null
  startUtc: number | null
  endUtc: number | null
  allDay: boolean
  tzid: string | null
  organizer: string
  myAddress: string
  myName: string | null
  mailAccountId: number
  /** The answer is for this one meeting of a series (the source holds it as an exception) */
  recurrenceId?: string | null
}

/** Sends the answer to the organizer by mail (iMIP REPLY) through the outbox. */
export function sendReply(
  db: Database.Database,
  src: ReplySource,
  partstat: Partstat,
  comment: string | undefined,
  ctx: EditContext
): void {
  const l = lang()
  const sender = replySender(db, src.myAddress, src.mailAccountId)
  const ics = buildReplyIcs(src.ics, {
    attendeeEmail: src.myAddress,
    attendeeName: src.myName,
    partstat,
    comment,
    now: ctx.now,
    recurrenceId: src.recurrenceId ?? null,
    sentBy: sender.sentBy
  })
  const rendered = renderInviteMail(
    {
      kind: 'reply',
      event: {
        title: src.summary,
        when: mailWhen(l, {
          startUtc: src.startUtc,
          endUtc: src.endUtc,
          allDay: src.allDay,
          tzid: src.tzid
        }),
        location: null,
        link: null,
        repeats: null
      },
      attendee: { name: src.myName, email: src.myAddress },
      partstat,
      comment: comment ?? null
    },
    l
  )
  sendItipMail(db, sender.mailAccountId, {
    uid: src.uid,
    to: [src.organizer],
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    method: 'REPLY',
    ics
  })
}

/** Name the user is invited under, for the reply's ATTENDEE line and the mail. */
export function myNameFor(
  db: Database.Database,
  attendees: readonly CalendarAttendee[],
  myAddress: string,
  mailAccountId: number
): string | null {
  const attendee = attendees.find((a) => a.email.toLowerCase() === myAddress)
  if (attendee?.name) return attendee.name
  const account = db
    .prepare('SELECT display_name FROM accounts WHERE id = ?')
    .get(mailAccountId) as { display_name: string | null } | undefined
  return account?.display_name ?? null
}

/**
 * Puts an accepted (or maybe) invitation into the calendar: merged into the
 * event that is there, or created in the chosen calendar, which is then
 * remembered for the receiving account.
 */
export function placeInCalendar(
  db: Database.Database,
  src: { uid: string; ics: string; mailAccountId: number; myAddress: string },
  partstat: Partstat | 'NEEDS-ACTION',
  calendarId: number | undefined
): number {
  const stored = buildStoredCopy(src.ics, {
    myAddresses: new Set([...myAddresses(db), src.myAddress]),
    partstat,
    scheduleAgentClient: true
  })
  const obj = findObjectByUid(db, src.uid)
  if (obj) {
    applyIcsToObject(obj.id, mergeInvitation(obj.ics, stored), db)
    return obj.id
  }
  const target = calendarId ?? suggestCalendarId(db, src.mailAccountId, src.myAddress)
  if (target === null)
    throw new UserError(
      'Kein Kalender mit Schreibzugriff vorhanden',
      'No calendar you can write to'
    )
  const objectId = createObjectFromIcs(target, src.uid, stored, db)
  db.prepare(
    `INSERT INTO cal_invite_calendar (mail_account_id, calendar_id, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(mail_account_id) DO UPDATE SET
       calendar_id = excluded.calendar_id, updated_at = excluded.updated_at`
  ).run(src.mailAccountId, target, Date.now())
  return objectId
}

/** The last reply for this event did not reach the organizer. */
export function replyFailure(
  db: Database.Database,
  uid: string
): { rejected: boolean; code: string | null; reason: string | null } | null {
  const row = listDelivery(db, uid).find(
    (d) => d.method === 'REPLY' && (d.state === 'rejected' || d.state === 'failed')
  )
  return row ? { rejected: row.state === 'rejected', code: row.code, reason: row.detail } : null
}

/** The reply for this event is still waiting in the outbox. */
export function replyQueued(db: Database.Database, uid: string): boolean {
  return listDelivery(db, uid).some((d) => d.method === 'REPLY' && d.state === 'queued')
}

function wasSilent(db: Database.Database, invitationId: number): boolean {
  const row = db
    .prepare('SELECT silent FROM cal_invite_state WHERE invitation_id = ?')
    .get(invitationId) as { silent: number } | undefined
  return row?.silent === 1
}

/**
 * Decline: the event leaves the calendar (and with it the server, free/busy
 * and reminders); the invitation is kept in the Declined list.
 */
function declineEvent(
  db: Database.Database,
  row: InvitationRow,
  mailAccountId: number,
  obj: CalObjectRow | undefined,
  ctx: EditContext
): void {
  const remove = obj !== undefined && !myAddresses(db).has(organizerOf(obj.ics) ?? '')
  const cal = db.transaction(() => {
    recordDeclined(db, {
      uid: row.uid,
      recurrenceId: row.recurrence_id,
      ics: row.ics,
      summary: row.summary,
      organizer: row.organizer,
      organizerName: row.organizer_name,
      startUtc: row.start_utc,
      endUtc: row.end_utc,
      allDay: row.all_day === 1,
      startDay: row.start_day,
      endDay: row.end_day,
      repeats: row.rrule !== null,
      myAddress: row.my_address,
      mailAccountId,
      calendarId: obj?.calendar_id ?? null
    })
    if (!remove || !obj) return null
    return row.recurrence_id
      ? excludeOccurrenceInTx(obj.id, row.recurrence_id, db, ctx)
      : deleteEventInTx(obj.id, 'all', null, db, ctx, { notifyAttendees: false })
  })()
  if (cal) notifyCalendarWrite(cal)
}

export function respondToInvitation(
  db: Database.Database,
  input: InvitationRespondInput,
  ctx: EditContext = defaultEditContext()
): RespondResult {
  const row = requireInvitation(db, input.invitationId)
  if (row.method !== 'REQUEST')
    throw new UserError(
      'Auf diese Nachricht kann nicht geantwortet werden',
      'This message cannot be answered'
    )
  const msg = db.prepare('SELECT account_id FROM messages WHERE id = ?').get(row.message_id) as
    { account_id: number } | undefined
  if (!msg) throw new UserError('Nachricht nicht gefunden', 'Message not found')
  const obj = findObjectByUid(db, row.uid)
  if (isOutdated(db, row, obj))
    throw new UserError('Diese Einladung ist nicht mehr aktuell', 'This invitation is out of date')
  const partstat: RsvpPartstat = input.partstat
  const comment = input.comment?.trim() || undefined
  const path = chooseRsvpPath(db, row)
  // "Answer as": the chosen address is the user's address in this invitation from now on
  let otherAddress = false
  if (input.answerAs && path !== 'server') {
    const address = chosenAnswerAs(db, row, msg.account_id, input.answerAs)
    if (address !== row.my_address?.toLowerCase()) {
      otherAddress = true
      db.prepare('UPDATE invitations SET my_address = ? WHERE id = ?').run(address, row.id)
      row.my_address = address
    }
  }
  // Sync can add a server-managed copy during the undo window. Never turn
  // an explicit silent answer into a PUT or DELETE that notifies the organizer.
  const silent = input.silent === true
  if (silent && path === 'server')
    throw new UserError(
      'Der Kalenderserver würde den Organisator benachrichtigen',
      'The calendar server would notify the organizer'
    )

  // One meeting of a series: compared with that meeting's own answer, not the series'
  if (input.occurrence)
    return respondForOneMeeting(db, row, input.occurrence, {
      partstat,
      comment,
      silent,
      otherAddress,
      path,
      mailAccountId: msg.account_id,
      ctx
    })

  // Avoid double sending: the same answer again is only sent with a new
  // comment, or when the last reply did not get through
  if (
    row.state === 'responded' &&
    row.responded_partstat === partstat &&
    !comment &&
    !otherAddress &&
    wasSilent(db, row.id) === silent &&
    replyFailure(db, row.uid) === null
  ) {
    return { path, objectId: obj?.id ?? null, mailQueued: false }
  }

  if (path === 'server' && obj) {
    // Server scheduling: change the server copy (PUT/DELETE via the sync op); the
    // server sends the reply. Deleting the event is a decline (RFC 6638 §3.2.2.2).
    if (partstat === 'DECLINED') {
      declineEvent(db, row, msg.account_id, obj, ctx)
    } else {
      const res = setAttendeePartstat(obj.ics, myAddresses(db), partstat, row.recurrence_id, ctx)
      if (res.changed) applyIcsToObject(obj.id, res.ics, db)
    }
    markAnswered(db, row.uid, row.recurrence_id, partstat, false)
    return { path: 'server', objectId: partstat === 'DECLINED' ? null : obj.id, mailQueued: false }
  }

  // iMIP path
  const myAddress = (row.my_address ?? '').toLowerCase()
  if (!myAddress)
    throw new UserError(
      'Deine Adresse wurde in der Einladung nicht gefunden',
      'Your address is not in the invitation'
    )
  const organizer = row.organizer
  if (!organizer)
    throw new UserError(
      'Die Einladung nennt keinen Organisator',
      'The invitation names no organizer'
    )

  let objectId: number | null = null
  if (partstat === 'DECLINED') {
    declineEvent(db, row, msg.account_id, obj, ctx)
  } else {
    objectId = placeInCalendar(
      db,
      { uid: row.uid, ics: row.ics, mailAccountId: msg.account_id, myAddress },
      partstat,
      input.calendarId
    )
    forgetDeclined(db, row.uid, row.recurrence_id)
  }

  if (!silent) {
    sendReply(
      db,
      {
        uid: row.uid,
        ics: row.ics,
        summary: row.summary,
        startUtc: row.start_utc,
        endUtc: row.end_utc,
        allDay: row.all_day === 1,
        tzid: row.tzid,
        organizer,
        myAddress,
        myName: myNameFor(db, parseAttendeesJson(row.attendees_json), myAddress, msg.account_id),
        mailAccountId: msg.account_id
      },
      partstat,
      comment,
      ctx
    )
  }
  markAnswered(db, row.uid, row.recurrence_id, partstat, silent)
  return { path: silent ? 'local' : 'imip', objectId, mailQueued: !silent }
}

/**
 * "Only this one": the answer for one meeting of a series that is in the
 * calendar. The series and its other meetings keep their answer.
 */
function respondForOneMeeting(
  db: Database.Database,
  row: InvitationRow,
  recurrenceId: string,
  opts: {
    partstat: RsvpPartstat
    comment: string | undefined
    silent: boolean
    /** "Answer as" changed the answering address: the answer goes out again */
    otherAddress: boolean
    path: RespondResult['path']
    mailAccountId: number
    ctx: EditContext
  }
): RespondResult {
  const { partstat, ctx } = opts
  const obj = findObjectByUid(db, row.uid)
  const mine = myAddresses(db)
  if (
    row.recurrence_id !== null ||
    row.rrule === null ||
    !obj ||
    !myPartstatIn(obj.ics, mine, null).hasMe
  )
    throw new UserError(
      'Antworte zuerst auf die Serie. Danach kannst du einzelne Termine anders beantworten.',
      'Answer the series first. After that you can answer single meetings differently.'
    )
  const myAddress = (row.my_address ?? '').toLowerCase()
  const organizer = row.organizer
  const byMail = opts.path !== 'server' && !opts.silent
  if (byMail && (!myAddress || !organizer))
    throw new UserError(
      'Die Einladung nennt keinen Organisator',
      'The invitation names no organizer'
    )
  // The same answer for this meeting again: nothing to do (no new comment or address)
  const resultPath = opts.path === 'server' ? 'server' : opts.silent ? 'local' : 'imip'
  const current = myPartstatIn(obj.ics, mine, recurrenceId).partstat?.toUpperCase() ?? null
  const same = current === partstat && !opts.comment && !opts.otherAddress
  if (
    same &&
    occurrenceOf(obj.ics, recurrenceId) &&
    organizerHas(db, row.uid, recurrenceId, partstat, {
      ...opts,
      replyFailed: replyFailure(db, row.uid) !== null
    })
  )
    return { path: resultPath, objectId: obj.id, mailQueued: false }
  const one = answerOneMeeting(obj.ics, mine, partstat, recurrenceId, ctx)
  const occ = one.occurrence

  if (partstat === 'DECLINED') {
    const cal = db.transaction(() => {
      recordDeclined(db, {
        uid: row.uid,
        recurrenceId,
        ics: one.meetingIcs,
        summary: row.summary,
        organizer: row.organizer,
        organizerName: row.organizer_name,
        startUtc: occ.startUtc,
        endUtc: occ.endUtc,
        allDay: occ.allDay,
        startDay: occ.startDay,
        endDay: occ.endDay,
        repeats: false,
        myAddress: row.my_address,
        mailAccountId: opts.mailAccountId,
        calendarId: obj.calendar_id
      })
      return excludeOccurrenceInTx(obj.id, recurrenceId, db, ctx)
    })()
    if (cal) notifyCalendarWrite(cal)
  } else {
    applyIcsToObject(obj.id, one.ics, db)
    forgetDeclined(db, row.uid, recurrenceId)
  }

  if (byMail && organizer) {
    sendReply(
      db,
      {
        uid: row.uid,
        ics: one.meetingIcs,
        summary: row.summary,
        startUtc: occ.startUtc,
        endUtc: occ.endUtc,
        allDay: occ.allDay,
        tzid: row.tzid,
        organizer,
        myAddress,
        myName: myNameFor(
          db,
          parseAttendeesJson(row.attendees_json),
          myAddress,
          opts.mailAccountId
        ),
        mailAccountId: opts.mailAccountId,
        recurrenceId
      },
      partstat,
      opts.comment,
      ctx
    )
  }
  recordOccurrenceReply(
    db,
    row.uid,
    recurrenceId,
    partstat,
    !byMail && opts.path !== 'server',
    ctx.now
  )
  return { path: resultPath, objectId: obj.id, mailQueued: byMail }
}
