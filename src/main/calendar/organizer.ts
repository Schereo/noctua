import type Database from 'better-sqlite3-multiple-ciphers'
import type { CalendarEventFields, CalendarEventPatch } from '@shared/calendar-types'
import { getSetting } from '../db'
import { myAddresses, mailAccountForAddress, ownAddressOf } from './identity'
import { mailtoAddress, parseCalendar, serializeCalendar } from './ics'
import { renderInviteMail, type InviteMail, type MailLang, type MailPerson } from './invite-mail'
import { eventForMail, mailChanges, mailWhen } from './invite-mail-model'
import {
  attendeeAddresses,
  buildCancelIcs,
  buildOccurrenceCancelIcs,
  buildRequestIcs,
  extractItipFields,
  inviteRecipients,
  normalizeSequence,
  organizerOf
} from './itip'
import { sendItipMail } from './mailer'
import { serverSchedules, type CalAccountRow } from './repo'

/**
 * Organizer side (RFC 5546/6638): invitations, changes and cancellations.
 *
 * - Account with `calendar-auto-schedule`: only the normal PUT/DELETE — the server
 *   sends the invitations (iMIP/inbox) itself. We do NOT send in addition.
 * - Otherwise: iMIP messages only go out once the local change has reached the
 *   server (table cal_itip_queue; sent as soon as no pending
 *   cal_pending_op exists for the UID any more; if the op fails
 *   permanently, nothing is sent).
 */

export interface SchedulingOptions {
  /**
   * Whether guests are told. false: never. true: always. Left out: a new date
   * or time is always sent; a change to title, notes, place or link only when
   * the setting `calendar.guestUpdates` is 'auto' (with 'ask' the editor asks
   * and passes the answer).
   */
  notifyAttendees?: boolean
  /** Personal message for this one mail: shown above the details and sent as COMMENT */
  message?: string | null
}

function lang(): MailLang {
  return getSetting('ui.language') === 'en' ? 'en' : 'de'
}

/**
 * If the event has attendees but no organizer, the user
 * (primary address of the account) becomes organizer — otherwise it would not be a meeting.
 */
export function withDefaultOrganizer<T extends CalendarEventFields>(
  db: Database.Database,
  account: CalAccountRow,
  fields: T
): T {
  if (fields.attendees.length === 0 || fields.organizer) return fields
  const own = ownAddressOf(db, account)
  if (!own) return fields
  return { ...fields, organizer: { email: own, name: null } }
}

/**
 * Like `withDefaultOrganizer`, for changes: if attendees are added to an event without an
 * organizer, the user becomes organizer — otherwise no invitations would go out.
 */
export function withDefaultOrganizerPatch(
  db: Database.Database,
  account: CalAccountRow,
  oldIcs: string,
  patch: CalendarEventPatch
): CalendarEventPatch {
  if (!patch.attendees || patch.attendees.length === 0 || patch.organizer !== undefined)
    return patch
  if (organizerOf(oldIcs)) return patch
  const own = ownAddressOf(db, account)
  return own ? { ...patch, organizer: { email: own, name: null } } : patch
}

export function isOrganizerMe(db: Database.Database, ics: string): boolean {
  const org = organizerOf(ics)
  return org !== null && myAddresses(db).has(org)
}

type QueueKind = 'request' | 'cancel' | 'cancel-removed'

interface QueuedMessage {
  uid: string
  kind: QueueKind
  ics: string
  recipients: string[]
  organizer: string
  mail: InviteMail
}

/** The organizer as the mail names them: display name of the mail account that sends. */
function organizerPerson(
  db: Database.Database,
  account: CalAccountRow,
  organizer: string
): MailPerson {
  const mailAccount = mailAccountForAddress(db, organizer, account)
  return { name: mailAccount?.displayName?.trim() || null, email: organizer }
}

function enqueueItip(
  db: Database.Database,
  account: CalAccountRow,
  p: QueuedMessage,
  now: number
): void {
  if (p.recipients.length === 0) return
  if (!mailAccountForAddress(db, p.organizer, account)) {
    console.warn(
      `[calendar] Keine Mail-Adresse für Organisator ${p.organizer} — Einladung wird nicht versendet`
    )
    return
  }
  const rendered = renderInviteMail(p.mail, lang())
  db.prepare(
    `INSERT INTO cal_itip_queue (account_id, uid, kind, ics, recipients_json, subject, body, html, from_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    account.id,
    p.uid,
    p.kind,
    p.ics,
    JSON.stringify(p.recipients),
    rendered.subject,
    rendered.text,
    rendered.html,
    p.organizer,
    now
  )
}

/** A newer invitation or a cancellation makes invitations still waiting for the upload moot. */
function dropQueuedRequests(db: Database.Database, accountId: number, uid: string): void {
  db.prepare(
    `DELETE FROM cal_itip_queue WHERE account_id = ? AND uid = ? AND kind = 'request'`
  ).run(accountId, uid)
}

const messageOf = (opts: SchedulingOptions): string | null => opts.message?.trim() || null

/** Discards pending invitations of a UID (e.g. event deleted before it was ever uploaded). */
export function dropQueuedItip(db: Database.Database, accountId: number, uid: string): void {
  db.prepare('DELETE FROM cal_itip_queue WHERE account_id = ? AND uid = ?').run(accountId, uid)
}

export interface SchedulingPlan {
  /** Final ICS (SEQUENCE/PARTSTAT adjusted on a significant change) */
  ics: string
  significant: boolean
}

/**
 * The event as stored for an account where Noctua sends although the server
 * could: SCHEDULE-AGENT=CLIENT on every guest tells the server not to deliver
 * as well (RFC 6638 §7.1). Unchanged for every other account.
 */
function storedForAccount(account: CalAccountRow, ics: string, organizer: string): string {
  if (account.auto_schedule !== 1 || serverSchedules(account)) return ics
  const root = parseCalendar(ics)
  for (const ev of root.getAllSubcomponents('vevent')) {
    for (const p of ev.getAllProperties('attendee')) {
      if (mailtoAddress(p.getFirstValue()) !== organizer) p.setParameter('schedule-agent', 'CLIENT')
    }
  }
  return serializeCalendar(root)
}

/**
 * New event: queue an invitation to all guests (only when Noctua sends).
 * Returns the ICS to store.
 */
export function planCreate(
  db: Database.Database,
  account: CalAccountRow,
  uid: string,
  ics: string,
  opts: SchedulingOptions = {},
  now = Date.now()
): string {
  const root = parseCalendar(ics)
  const organizer = organizerOf(root)
  if (!organizer || !myAddresses(db).has(organizer)) return ics
  const stored = storedForAccount(account, ics, organizer)
  if (opts.notifyAttendees === false || serverSchedules(account)) return stored
  const recipients = inviteRecipients(root, organizer)
  const event = eventForMail(root, lang())
  if (recipients.length === 0 || !event) return stored
  enqueueItip(
    db,
    account,
    {
      uid,
      kind: 'request',
      ics: buildRequestIcs(root, now, messageOf(opts)),
      recipients,
      organizer,
      mail: {
        kind: 'invite',
        event: event.event,
        organizer: organizerPerson(db, account, organizer),
        guests: event.guests,
        notes: event.notes,
        message: messageOf(opts)
      }
    },
    now
  )
  return stored
}

/**
 * Change: keep SEQUENCE correct (also with server scheduling — the server
 * expects a correct SEQUENCE) and queue the mails when Noctua sends:
 *
 * - new date, time or recurrence: update to every guest, answers reset;
 * - any other change guests can see (title, notes, place, link, status):
 *   update to every guest with their answers kept, if `notifyAttendees`
 *   or the setting says so;
 * - added guests get an invitation, removed guests a cancellation, whatever
 *   else changed.
 */
export function planUpdate(
  db: Database.Database,
  account: CalAccountRow,
  uid: string,
  oldIcs: string,
  newIcs: string,
  opts: SchedulingOptions = {},
  now = Date.now()
): SchedulingPlan {
  const newRoot = parseCalendar(newIcs)
  const organizer = organizerOf(newRoot)
  const mine = myAddresses(db)
  const oldRoot = parseCalendar(oldIcs)
  const before = attendeeAddresses(oldRoot)
  const after = attendeeAddresses(newRoot)
  if (!organizer || !mine.has(organizer) || (before.size === 0 && after.size === 0)) {
    return { ics: newIcs, significant: false }
  }
  const normalized = normalizeSequence(oldRoot, newRoot, organizer)
  const plan = {
    ics: storedForAccount(account, normalized.ics, organizer),
    significant: normalized.significant
  }
  if (opts.notifyAttendees === false || serverSchedules(account)) return plan

  const l = lang()
  const sentRoot = parseCalendar(normalized.ics)
  const was = eventForMail(oldRoot, l)
  const now_ = eventForMail(sentRoot, l)
  if (!was || !now_) return plan
  const changes = mailChanges(was, now_)
  const detailsChanged = normalized.significant || Object.keys(changes).length > 0
  const tellEveryone =
    normalized.rescheduled ||
    (detailsChanged && (opts.notifyAttendees ?? getSetting('calendar.guestUpdates') === 'auto'))

  const added = [...after].filter((a) => !before.has(a) && a !== organizer)
  const removed = [...before].filter((a) => !after.has(a) && a !== organizer)
  const all = inviteRecipients(sentRoot, organizer)
  const invited = all.filter((a) => added.includes(a))
  const updated = tellEveryone ? all.filter((a) => !added.includes(a)) : []
  const person = organizerPerson(db, account, organizer)
  const message = messageOf(opts)
  const requestIcs = buildRequestIcs(sentRoot, now, message)

  if (invited.length > 0 || updated.length > 0) dropQueuedRequests(db, account.id, uid)
  enqueueItip(
    db,
    account,
    {
      uid,
      kind: 'request',
      ics: requestIcs,
      recipients: invited,
      organizer,
      mail: {
        kind: 'invite',
        event: now_.event,
        organizer: person,
        guests: now_.guests,
        notes: now_.notes,
        message
      }
    },
    now
  )
  enqueueItip(
    db,
    account,
    {
      uid,
      kind: 'request',
      ics: requestIcs,
      recipients: updated,
      organizer,
      mail: {
        kind: 'update',
        event: now_.event,
        organizer: person,
        guests: now_.guests,
        notes: now_.notes,
        message,
        changes,
        needsAnswer: normalized.rescheduled
      }
    },
    now
  )
  enqueueItip(
    db,
    account,
    {
      uid,
      kind: 'cancel-removed',
      ics: buildCancelIcs(oldRoot, now, new Set(removed)),
      recipients: removed,
      organizer,
      mail: {
        kind: 'cancel',
        event: was.event,
        organizer: person,
        guests: [],
        notes: null,
        message: null
      }
    },
    now
  )
  return plan
}

/** Delete: CANCEL to all guests (whole resource or single occurrence / this and following). */
export function queueForDelete(
  db: Database.Database,
  account: CalAccountRow,
  uid: string,
  oldIcs: string,
  scope: { range: 'all' } | { range: 'this' | 'following'; recurrenceId: string },
  opts: SchedulingOptions = {},
  now = Date.now()
): void {
  if (opts.notifyAttendees === false || serverSchedules(account)) return
  const root = parseCalendar(oldIcs)
  const organizer = organizerOf(root)
  if (!organizer || !myAddresses(db).has(organizer)) return
  const recipients = inviteRecipients(root, organizer)
  const event = eventForMail(root, lang())
  if (recipients.length === 0 || !event) return
  const message = messageOf(opts)
  let mailEvent = event.event
  let ics: string
  if (scope.range === 'all') {
    ics = buildCancelIcs(root, now, undefined, message)
    // Cancelling the whole resource makes pending invitations moot
    dropQueuedRequests(db, account.id, uid)
  } else {
    ics = buildOccurrenceCancelIcs(root, scope.recurrenceId, scope.range, now, message)
    // The mail names the cancelled occurrence, not the start of the series
    const occurrence = extractItipFields(ics, 'CANCEL')
    const length =
      event.fields.startUtc !== null && event.fields.endUtc !== null
        ? event.fields.endUtc - event.fields.startUtc
        : null
    const start = occurrence?.recurrenceId
      ? Date.parse(
          /^\d{4}-\d{2}-\d{2}$/.test(occurrence.recurrenceId)
            ? `${occurrence.recurrenceId}T00:00:00Z`
            : occurrence.recurrenceId
        )
      : NaN
    if (Number.isFinite(start))
      mailEvent = {
        ...event.event,
        repeats: scope.range === 'following' ? event.event.repeats : null,
        when: mailWhen(lang(), {
          ...event.fields,
          startUtc: start,
          endUtc: length === null ? null : start + length
        })
      }
  }
  enqueueItip(
    db,
    account,
    {
      uid,
      kind: 'cancel',
      ics,
      recipients,
      organizer,
      mail: {
        kind: 'cancel',
        event: mailEvent,
        organizer: organizerPerson(db, account, organizer),
        guests: event.guests,
        notes: null,
        message
      }
    },
    now
  )
}

interface QueueRow {
  id: number
  account_id: number
  uid: string
  kind: QueueKind
  ics: string
  recipients_json: string
  subject: string
  body: string
  html: string | null
  from_address: string
  created_at: number
}

/**
 * Sends queued messages whose change has reached the server.
 * Called by the sync after each push pass. Returns the number of
 * messages sent.
 */
export function flushItipQueue(db: Database.Database, accountId: number): number {
  const rows = db
    .prepare('SELECT * FROM cal_itip_queue WHERE account_id = ? ORDER BY id')
    .all(accountId) as QueueRow[]
  let sent = 0
  for (const row of rows) {
    const pending = db
      .prepare(
        `SELECT 1 FROM cal_pending_ops WHERE account_id = ? AND uid = ? AND status = 'pending' LIMIT 1`
      )
      .get(accountId, row.uid)
    if (pending) continue
    const dead = db
      .prepare(
        `SELECT 1 FROM cal_pending_ops WHERE account_id = ? AND uid = ? AND status = 'dead'
           AND created_at >= ? LIMIT 1`
      )
      .get(accountId, row.uid, row.created_at - 5000)
    if (dead) {
      // Change was discarded: don't announce something that didn't happen
      db.prepare('DELETE FROM cal_itip_queue WHERE id = ?').run(row.id)
      continue
    }
    const account = db.prepare('SELECT * FROM cal_accounts WHERE id = ?').get(accountId) as
      CalAccountRow | undefined
    const mailAccount = mailAccountForAddress(db, row.from_address, account)
    if (!mailAccount) {
      db.prepare('DELETE FROM cal_itip_queue WHERE id = ?').run(row.id)
      continue
    }
    try {
      sendItipMail(db, mailAccount.id, {
        uid: row.uid,
        to: JSON.parse(row.recipients_json) as string[],
        subject: row.subject,
        text: row.body,
        html: row.html,
        method: row.kind === 'request' ? 'REQUEST' : 'CANCEL',
        ics: row.ics
      })
    } catch (error) {
      // Sending not possible (yet): the row stays for the next pass
      console.warn(
        `[calendar] Einladung nicht versendet: ${error instanceof Error ? error.message : String(error)}`
      )
      continue
    }
    db.prepare('DELETE FROM cal_itip_queue WHERE id = ?').run(row.id)
    sent += 1
  }
  return sent
}
