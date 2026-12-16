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
  mail: Extract<InviteMail, { kind: 'invite' | 'cancel' | 'update' }>
  /** The recipients have not had an invitation to this event before */
  first?: boolean
  /** An update: the event as the recipients last knew it, and the occurrence it is about */
  base?: { ics: string; recurrenceId: string | null }
}

/** The organizer as the mail names them: display name of the mail account that sends. */
export function organizerPerson(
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
    `INSERT INTO cal_itip_queue (account_id, uid, kind, ics, recipients_json, subject, body, html, from_address, created_at, first_invite, message, base_ics, scope_rid, needs_answer)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
    now,
    p.first ? 1 : 0,
    p.kind === 'request' ? p.mail.message : null,
    p.base?.ics ?? null,
    p.base?.recurrenceId ?? null,
    p.mail.kind === 'update' && p.mail.needsAnswer ? 1 : 0
  )
}

/** A whole-event cancellation supersedes all pending invitations. */
function dropQueuedRequests(db: Database.Database, accountId: number, uid: string): void {
  db.prepare(
    `DELETE FROM cal_itip_queue WHERE account_id = ? AND uid = ? AND kind = 'request'`
  ).run(accountId, uid)
}

/**
 * Guests whose first invitation to this event is still waiting to be sent,
 * with the personal message it carries. They have heard nothing yet.
 */
function waitingInvitees(
  db: Database.Database,
  accountId: number,
  uid: string
): Map<string, string | null> {
  const rows = db
    .prepare(
      `SELECT recipients_json, message FROM cal_itip_queue
     WHERE account_id = ? AND uid = ? AND kind = 'request' AND first_invite = 1 ORDER BY id`
    )
    .all(accountId, uid) as { recipients_json: string; message: string | null }[]
  const out = new Map<string, string | null>()
  for (const row of rows)
    for (const address of JSON.parse(row.recipients_json) as string[]) out.set(address, row.message)
  return out
}

interface QueuedUpdate {
  base: string
  recurrenceId: string | null
  message: string | null
  needsAnswer: boolean
}

/**
 * Guests with an update that is still waiting to be sent, and what they
 * knew before it. The oldest waiting update of a guest holds what they last heard.
 */
function waitingUpdates(
  db: Database.Database,
  accountId: number,
  uid: string
): Map<string, QueuedUpdate> {
  const rows = db
    .prepare(
      `SELECT recipients_json, message, base_ics, scope_rid, needs_answer FROM cal_itip_queue
     WHERE account_id = ? AND uid = ? AND kind = 'request' AND first_invite = 0
       AND base_ics IS NOT NULL ORDER BY id`
    )
    .all(accountId, uid) as {
    recipients_json: string
    message: string | null
    base_ics: string
    scope_rid: string | null
    needs_answer: number
  }[]
  const out = new Map<string, QueuedUpdate>()
  for (const row of rows)
    for (const address of JSON.parse(row.recipients_json) as string[]) {
      const earlier = out.get(address)
      out.set(address, {
        base: earlier?.base ?? row.base_ics,
        recurrenceId: earlier && earlier.recurrenceId !== row.scope_rid ? null : row.scope_rid,
        message: row.message ?? earlier?.message ?? null,
        needsAnswer: row.needs_answer === 1 || earlier?.needsAnswer === true
      })
    }
  return out
}

/** A partial update only supersedes pending mail to the same guests.
 * Keep the original message and details for everyone else. */
function supersedeRequests(
  db: Database.Database,
  accountId: number,
  uid: string,
  recipients: Set<string>
): void {
  if (!recipients.size) return
  const pending = db
    .prepare(
      `SELECT id, recipients_json FROM cal_itip_queue
     WHERE account_id = ? AND uid = ? AND kind = 'request'`
    )
    .all(accountId, uid) as Pick<QueueRow, 'id' | 'recipients_json'>[]
  for (const row of pending) {
    const queued = JSON.parse(row.recipients_json) as string[]
    const keep = queued.filter((address) => !recipients.has(address))
    if (keep.length === queued.length) continue
    if (!keep.length) db.prepare('DELETE FROM cal_itip_queue WHERE id = ?').run(row.id)
    else
      db.prepare('UPDATE cal_itip_queue SET recipients_json = ? WHERE id = ?').run(
        JSON.stringify(keep),
        row.id
      )
  }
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
 * Keep the stored ATTENDEE instructions in sync with the sender setting
 * (RFC 6638 §7.1). An explicit NONE always suppresses scheduling.
 */
function storedForAccount(account: CalAccountRow, ics: string, organizer: string): string {
  if (account.auto_schedule !== 1) return ics
  const server = serverSchedules(account)
  const root = parseCalendar(ics)
  for (const ev of root.getAllSubcomponents('vevent')) {
    for (const p of ev.getAllProperties('attendee')) {
      if (mailtoAddress(p.getFirstValue()) === organizer) continue
      const agent = String(p.getParameter('schedule-agent') ?? '').toUpperCase()
      if (agent === 'NONE') continue
      if (!server) p.setParameter('schedule-agent', 'CLIENT')
      else if (agent === 'CLIENT') p.removeParameter('schedule-agent')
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
      first: true,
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
  now = Date.now(),
  recurrenceId: string | null = null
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
  if (serverSchedules(account)) {
    // The next PUT now covers any unsent client invitations as well.
    dropQueuedRequests(db, account.id, uid)
    return plan
  }
  const notify = opts.notifyAttendees !== false
  const waiting = waitingInvitees(db, account.id, uid)
  const unsent = waitingUpdates(db, account.id, uid)
  if (!notify && waiting.size === 0 && unsent.size === 0) return plan

  const l = lang()
  const sentRoot = parseCalendar(normalized.ics)
  const was = eventForMail(oldRoot, l, recurrenceId)
  const now_ = eventForMail(sentRoot, l, recurrenceId)
  // A guest's first invitation describes the whole event, also after an edit of one occurrence
  const whole = recurrenceId === null ? now_ : eventForMail(sentRoot, l)
  if (!was || !now_ || !whole) return plan
  const changes = mailChanges(was, now_)
  const detailsChanged = normalized.significant || Object.keys(changes).length > 0
  const tellEveryone =
    notify &&
    (normalized.rescheduled ||
      (detailsChanged && (opts.notifyAttendees ?? getSetting('calendar.guestUpdates') === 'auto')))

  const all = inviteRecipients(sentRoot, organizer)
  // Still waiting for their first invitation: it goes out with the event as it is now
  const stillWaiting = all.filter((a) => waiting.has(a))
  const added = notify
    ? all.filter((a) => !before.has(a) && a !== organizer && !waiting.has(a))
    : []
  // An update that has not gone out yet is renewed whatever this save says: it must
  // carry the event as it is now
  const updated = all.filter(
    (a) => before.has(a) && !waiting.has(a) && (tellEveryone || unsent.has(a))
  )
  const gone = [...before].filter((a) => !after.has(a) && a !== organizer)
  // Who never got the invitation needs no cancellation
  const removed = notify ? gone.filter((a) => !waiting.has(a)) : []
  const person = organizerPerson(db, account, organizer)
  const message = messageOf(opts)
  const requestIcs = buildRequestIcs(sentRoot, now, message)

  supersedeRequests(
    db,
    account.id,
    uid,
    new Set([...waiting.keys(), ...added, ...updated, ...gone])
  )
  // One invitation per personal message: a new message replaces the one that was waiting
  const byMessage = new Map<string | null, { recipients: string[]; whole: boolean }>()
  const invite = (address: string, text: string | null, wholeEvent: boolean): void => {
    const group = byMessage.get(text) ?? { recipients: [], whole: false }
    group.recipients.push(address)
    group.whole ||= wholeEvent
    byMessage.set(text, group)
  }
  for (const a of stillWaiting) invite(a, message ?? waiting.get(a) ?? null, true)
  for (const a of added) invite(a, message, false)
  for (const [text, group] of byMessage) {
    const shown = group.whole ? whole : now_
    enqueueItip(
      db,
      account,
      {
        uid,
        kind: 'request',
        ics: text === message ? requestIcs : buildRequestIcs(sentRoot, now, text),
        recipients: group.recipients,
        organizer,
        first: true,
        mail: {
          kind: 'invite',
          event: shown.event,
          organizer: person,
          guests: shown.guests,
          notes: shown.notes,
          message: text
        }
      },
      now
    )
  }
  // One update per "what these guests last knew": the mail names every change since then
  const updates = new Map<string, { recipients: string[]; from: QueuedUpdate | null }>()
  for (const a of updated) {
    const from = unsent.get(a) ?? null
    const key = from
      ? JSON.stringify([
          from.base,
          from.recurrenceId === recurrenceId ? recurrenceId : null,
          message ?? from.message
        ])
      : ''
    const group = updates.get(key) ?? { recipients: [], from }
    group.recipients.push(a)
    group.from =
      group.from && from
        ? { ...from, needsAnswer: group.from.needsAnswer || from.needsAnswer }
        : from
    updates.set(key, group)
  }
  for (const { recipients, from } of updates.values()) {
    const rid = from ? (from.recurrenceId === recurrenceId ? recurrenceId : null) : recurrenceId
    const base = from?.base ?? oldIcs
    const known = (from && eventForMail(base, l, rid)) || was
    const shown = (from && eventForMail(sentRoot, l, rid)) || now_
    const text = message ?? from?.message ?? null
    enqueueItip(
      db,
      account,
      {
        uid,
        kind: 'request',
        ics: text === message ? requestIcs : buildRequestIcs(sentRoot, now, text),
        recipients,
        organizer,
        base: { ics: base, recurrenceId: rid },
        mail: {
          kind: 'update',
          event: shown.event,
          organizer: person,
          guests: shown.guests,
          notes: shown.notes,
          message: text,
          changes: from ? mailChanges(known, shown) : changes,
          needsAnswer: normalized.rescheduled || from?.needsAnswer === true
        }
      },
      now
    )
  }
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

/** A RECURRENCE-ID as stored or passed around (date or UTC date-time) in ms; NaN if unreadable. */
function ridTime(rid: string): number {
  return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(rid) ? `${rid}T00:00:00Z` : rid)
}

/**
 * Meetings were deleted from a series (one, or this and all following). Mail that
 * is still waiting must not bring them back, whether or not guests are told of the
 * deletion: every waiting invitation and update is rebuilt from the series as it is
 * now. An update about one of the deleted meetings is dropped: the cancellation
 * tells those guests, or, when they are not to be told, nothing does.
 */
export function renewQueuedRequests(
  db: Database.Database,
  account: CalAccountRow,
  uid: string,
  newIcs: string,
  deleted: { range: 'this' | 'following'; recurrenceId: string },
  now = Date.now()
): void {
  const rows = db
    .prepare(
      `SELECT id, first_invite, message, base_ics, scope_rid, needs_answer, from_address
       FROM cal_itip_queue WHERE account_id = ? AND uid = ? AND kind = 'request' ORDER BY id`
    )
    .all(account.id, uid) as {
    id: number
    first_invite: number
    message: string | null
    base_ics: string | null
    scope_rid: string | null
    needs_answer: number
    from_address: string
  }[]
  if (!rows.length) return
  const cut = ridTime(deleted.recurrenceId)
  const isDeleted = (rid: string): boolean =>
    rid === deleted.recurrenceId ||
    (Number.isFinite(cut) &&
      (deleted.range === 'following' ? ridTime(rid) >= cut : ridTime(rid) === cut))
  const l = lang()
  const root = parseCalendar(newIcs)
  const whole = eventForMail(root, l)
  for (const row of rows) {
    if (row.scope_rid !== null && isDeleted(row.scope_rid)) {
      db.prepare('DELETE FROM cal_itip_queue WHERE id = ?').run(row.id)
      continue
    }
    if (!whole) continue
    const person = organizerPerson(db, account, row.from_address)
    let mail: QueuedMessage['mail']
    if (row.first_invite === 1 || row.base_ics === null) {
      mail = {
        kind: 'invite',
        event: whole.event,
        organizer: person,
        guests: whole.guests,
        notes: whole.notes,
        message: row.message
      }
    } else {
      const shown = eventForMail(root, l, row.scope_rid) || whole
      const known = eventForMail(row.base_ics, l, row.scope_rid)
      mail = {
        kind: 'update',
        event: shown.event,
        organizer: person,
        guests: shown.guests,
        notes: shown.notes,
        message: row.message,
        changes: known ? mailChanges(known, shown) : {},
        needsAnswer: row.needs_answer === 1
      }
    }
    const rendered = renderInviteMail(mail, l)
    db.prepare(
      'UPDATE cal_itip_queue SET ics = ?, subject = ?, body = ?, html = ? WHERE id = ?'
    ).run(
      buildRequestIcs(root, now, row.message),
      rendered.subject,
      rendered.text,
      rendered.html,
      row.id
    )
  }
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
  // Who never got the invitation needs no cancellation: an invitation to a deleted
  // event must not go out at all, and one to a series goes out without the deleted
  // meetings (renewQueuedRequests).
  const waiting = waitingInvitees(db, account.id, uid)
  if (scope.range === 'all') dropQueuedRequests(db, account.id, uid)
  if (opts.notifyAttendees === false || serverSchedules(account)) return
  const root = parseCalendar(oldIcs)
  const organizer = organizerOf(root)
  if (!organizer || !myAddresses(db).has(organizer)) return
  const recipients = inviteRecipients(root, organizer).filter((a) => !waiting.has(a))
  const event = eventForMail(root, lang())
  if (recipients.length === 0 || !event) return
  const message = messageOf(opts)
  let mailEvent = event.event
  let ics: string
  if (scope.range === 'all') {
    ics = buildCancelIcs(root, now, waiting.size ? new Set(recipients) : undefined, message)
  } else {
    ics = buildOccurrenceCancelIcs(root, scope.recurrenceId, scope.range, now, message)
    // The mail names the cancelled occurrence, not the start of the series
    const occurrence = extractItipFields(ics, 'CANCEL')
    const length =
      event.fields.startUtc !== null && event.fields.endUtc !== null
        ? event.fields.endUtc - event.fields.startUtc
        : null
    const start = occurrence?.recurrenceId ? ridTime(occurrence.recurrenceId) : NaN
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
