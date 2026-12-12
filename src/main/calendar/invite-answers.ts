import type Database from 'better-sqlite3-multiple-ciphers'
import { UserError } from '@shared/errors'
import type {
  DeclinedRestoreInput,
  InvitationRespondInput,
  RsvpPartstat
} from '@shared/invitation-types'
import { getSetting } from '../db'
import { deleteDeclined, getDeclined, heldRestore } from './declined'
import { defaultEditContext, type EditContext } from './edit'
import {
  findObjectByUid,
  isOutdated,
  markAnswered,
  myNameFor,
  placeInCalendar,
  requireInvitation,
  respondToInvitation,
  sendReply
} from './invitations'
import { parseItip } from './itip'
import { acceptCounter, keepTime, openCounter } from './invite-proposal-actions'

/**
 * Answers with an undo window, and Restore from the Declined list.
 *
 * An answer given on the card is held for ten seconds before anything
 * happens: the calendar is not changed and the organizer is not told. Undo
 * within that time therefore has nothing to take back, on the user's devices
 * or anywhere else. When the time is up (or the app starts again after it) the
 * answer is carried out as a whole.
 */

export const ANSWER_HOLD_MS = 10_000

/** Keyed by invitation id (answers) or `d<id>` (Restore from the Declined list). */
const timers = new Map<number | string, NodeJS.Timeout>()

function clearTimer(invitationId: number | string): void {
  const timer = timers.get(invitationId)
  if (timer) clearTimeout(timer)
  timers.delete(invitationId)
}

function schedule(db: Database.Database, invitationId: number, delay: number): void {
  clearTimer(invitationId)
  const timer = setTimeout(
    () => {
      timers.delete(invitationId)
      commitAnswer(db, invitationId)
    },
    Math.max(0, delay)
  )
  // A held answer must not keep the app from quitting; it is sent at the next start
  timer.unref()
  timers.set(invitationId, timer)
}

interface HeldOptions {
  comment?: string
  calendarId?: number
  silent?: boolean
  occurrence?: string
  answerAs?: string
}

/**
 * Holds an answer for the undo window. Returns when it will be carried out.
 *
 * On a guest's proposal (COUNTER) the answer is the organizer's decision:
 * ACCEPTED moves the event to the proposed time, DECLINED keeps the time.
 */
export function answerInvitation(
  db: Database.Database,
  input: InvitationRespondInput,
  now = Date.now()
): { sendsAt: number } {
  const row = requireInvitation(db, input.invitationId)
  if (row.method === 'COUNTER') {
    openCounter(db, row.id)
    if (input.partstat === 'TENTATIVE')
      throw new UserError(
        'Ein Vorschlag wird angenommen oder nicht',
        'A proposal is accepted or not'
      )
  } else if (row.method !== 'REQUEST') {
    throw new UserError(
      'Auf diese Nachricht kann nicht geantwortet werden',
      'This message cannot be answered'
    )
  } else if (isOutdated(db, row, findObjectByUid(db, row.uid))) {
    throw new UserError('Diese Einladung ist nicht mehr aktuell', 'This invitation is out of date')
  }
  const sendsAt = now + ANSWER_HOLD_MS
  const opts: HeldOptions = {
    ...(input.comment?.trim() ? { comment: input.comment.trim() } : {}),
    ...(input.calendarId !== undefined ? { calendarId: input.calendarId } : {}),
    ...(input.silent ? { silent: true } : {}),
    ...(input.occurrence ? { occurrence: input.occurrence } : {}),
    ...(input.answerAs ? { answerAs: input.answerAs } : {})
  }
  db.prepare(
    `INSERT INTO cal_invite_state (invitation_id, pending_partstat, pending_until, pending_opts)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(invitation_id) DO UPDATE SET
       pending_partstat = excluded.pending_partstat, pending_until = excluded.pending_until,
       pending_opts = excluded.pending_opts, error = NULL`
  ).run(row.id, input.partstat, sendsAt, JSON.stringify(opts))
  schedule(db, row.id, ANSWER_HOLD_MS)
  return { sendsAt }
}

function clearHeld(db: Database.Database, invitationId: number): void {
  db.prepare(
    `UPDATE cal_invite_state
        SET pending_partstat = NULL, pending_until = NULL, pending_opts = NULL
      WHERE invitation_id = ?`
  ).run(invitationId)
}

/** Takes a held answer back: nothing was changed or sent. */
export function undoAnswer(db: Database.Database, invitationId: number): void {
  clearTimer(invitationId)
  clearHeld(db, invitationId)
}

function heldOptions(json: string | null): HeldOptions {
  try {
    const value = JSON.parse(json ?? '{}') as HeldOptions
    return {
      comment: typeof value.comment === 'string' ? value.comment : undefined,
      calendarId: typeof value.calendarId === 'number' ? value.calendarId : undefined,
      silent: value.silent === true,
      occurrence: typeof value.occurrence === 'string' ? value.occurrence : undefined,
      answerAs: typeof value.answerAs === 'string' ? value.answerAs : undefined
    }
  } catch {
    return {}
  }
}

/**
 * Carries out a held answer now (the window is over, or the user chose "Send
 * my answer now"). A failure is kept for the card instead of being thrown: by
 * now nobody is waiting for a result.
 */
export function commitAnswer(
  db: Database.Database,
  invitationId: number,
  ctx: EditContext = defaultEditContext()
): void {
  clearTimer(invitationId)
  const held = db
    .prepare(
      `SELECT pending_partstat, pending_opts FROM cal_invite_state
        WHERE invitation_id = ? AND pending_partstat IS NOT NULL`
    )
    .get(invitationId) as
    { pending_partstat: RsvpPartstat; pending_opts: string | null } | undefined
  if (!held) return
  // Cleared first: an answer that fails is not tried again by itself
  clearHeld(db, invitationId)
  const opts = heldOptions(held.pending_opts)
  try {
    const { method } = requireInvitation(db, invitationId)
    if (method === 'COUNTER') {
      const comment = opts.comment ?? null
      if (held.pending_partstat === 'ACCEPTED') acceptCounter(db, invitationId, comment, ctx)
      else keepTime(db, invitationId, comment, ctx)
    } else {
      respondToInvitation(db, { invitationId, partstat: held.pending_partstat, ...opts }, ctx)
    }
  } catch (error) {
    db.prepare('UPDATE cal_invite_state SET error = ? WHERE invitation_id = ?').run(
      failureText(
        error,
        'Die Antwort konnte nicht gespeichert werden',
        'The answer could not be saved'
      ),
      invitationId
    )
  }
}

function failureText(error: unknown, de: string, en: string): string {
  const lang = getSetting('ui.language') === 'en' ? 'en' : 'de'
  if (error instanceof UserError) return error.textFor(lang)
  console.warn('[invitations] held action failed', error)
  return lang === 'en' ? en : de
}

/** At start: carry out answers whose window passed while the app was closed. */
export function resumeHeldAnswers(db: Database.Database, now = Date.now()): void {
  const rows = db
    .prepare(
      'SELECT invitation_id, pending_until FROM cal_invite_state WHERE pending_until IS NOT NULL'
    )
    .all() as Array<{ invitation_id: number; pending_until: number }>
  for (const row of rows) schedule(db, row.invitation_id, row.pending_until - now)
  const restores = db
    .prepare('SELECT id, pending_until FROM cal_declined WHERE pending_until IS NOT NULL')
    .all() as Array<{ id: number; pending_until: number }>
  for (const row of restores) scheduleRestore(db, row.id, row.pending_until - now)
}

function scheduleRestore(db: Database.Database, id: number, delay: number): void {
  clearTimer(`d${id}`)
  const timer = setTimeout(
    () => {
      timers.delete(`d${id}`)
      commitRestore(db, id)
    },
    Math.max(0, delay)
  )
  timer.unref()
  timers.set(`d${id}`, timer)
}

/** What must hold before a declined event can come back; throws what the user needs to read. */
function checkRestorable(db: Database.Database, input: DeclinedRestoreInput): void {
  const declined = getDeclined(db, input.id)
  if (!declined) throw new UserError('Termin nicht gefunden', 'Event not found')
  const parsed = parseItip(declined.ics, 'REQUEST')
  if (!parsed || !declined.my_address || declined.mail_account_id === null)
    throw new UserError(
      'Dieser Termin kann nicht wiederhergestellt werden',
      'This event cannot be restored'
    )
  if (input.partstat && !declined.organizer)
    throw new UserError(
      'Die Einladung nennt keinen Organisator',
      'The invitation names no organizer'
    )
  const recurrenceId = declined.recurrence_id === '' ? null : declined.recurrence_id
  if (isOutdated(db, { ...parsed, recurrence_id: recurrenceId }, findObjectByUid(db, declined.uid)))
    throw new UserError(
      'Diese Einladung ist nicht mehr aktuell. Öffne die neueste Nachricht zum Termin.',
      'This invitation is out of date. Open the latest message about this event.'
    )
}

/**
 * Holds a Restore for the undo window: the event is not in the calendar yet
 * and the organizer is not told. Returns when it will be carried out.
 */
export function holdRestore(
  db: Database.Database,
  input: DeclinedRestoreInput,
  now = Date.now()
): { sendsAt: number } {
  checkRestorable(db, input)
  const sendsAt = now + ANSWER_HOLD_MS
  db.prepare(
    'UPDATE cal_declined SET pending_restore = ?, pending_until = ?, restore_error = NULL WHERE id = ?'
  ).run(
    JSON.stringify({
      partstat: input.partstat,
      ...(input.calendarId !== undefined ? { calendarId: input.calendarId } : {})
    }),
    sendsAt,
    input.id
  )
  scheduleRestore(db, input.id, ANSWER_HOLD_MS)
  return { sendsAt }
}

/** Takes a held Restore back: the event stays declined, nothing was sent. */
export function undoRestore(db: Database.Database, id: number): void {
  clearTimer(`d${id}`)
  db.prepare(
    'UPDATE cal_declined SET pending_restore = NULL, pending_until = NULL WHERE id = ?'
  ).run(id)
}

/** Carries out a held Restore now. A failure is kept for the list instead of thrown. */
export function commitRestore(
  db: Database.Database,
  id: number,
  ctx: EditContext = defaultEditContext()
): void {
  clearTimer(`d${id}`)
  const row = getDeclined(db, id)
  const held = row ? heldRestore(row) : null
  if (!row || !held) return
  // Cleared first: a Restore that fails is not tried again by itself
  undoRestore(db, id)
  try {
    restoreDeclined(db, { id, ...held }, ctx)
  } catch (error) {
    db.prepare('UPDATE cal_declined SET restore_error = ? WHERE id = ?').run(
      failureText(
        error,
        'Der Termin konnte nicht wiederhergestellt werden',
        'The event could not be restored'
      ),
      id
    )
  }
}

/**
 * Puts a declined event back into the calendar. With an answer the organizer
 * is told (Accept or Maybe); without one the event comes back as not answered
 * and nobody hears of it.
 */
export function restoreDeclined(
  db: Database.Database,
  input: DeclinedRestoreInput,
  ctx: EditContext = defaultEditContext()
): { objectId: number } {
  const declined = getDeclined(db, input.id)
  if (!declined) throw new UserError('Termin nicht gefunden', 'Event not found')
  const parsed = parseItip(declined.ics, 'REQUEST')
  const myAddress = declined.my_address?.toLowerCase()
  if (!parsed || !myAddress || declined.mail_account_id === null)
    throw new UserError(
      'Dieser Termin kann nicht wiederhergestellt werden',
      'This event cannot be restored'
    )
  if (input.partstat && !declined.organizer)
    throw new UserError(
      'Die Einladung nennt keinen Organisator',
      'The invitation names no organizer'
    )
  const mailAccountId = declined.mail_account_id
  const recurrenceId = declined.recurrence_id === '' ? null : declined.recurrence_id
  // The original mail may have been deleted. Check the revision saved in
  // Declined before writing anything or marking later invitations answered.
  const obj = findObjectByUid(db, declined.uid)
  if (isOutdated(db, { ...parsed, recurrence_id: recurrenceId }, obj))
    throw new UserError(
      'Diese Einladung ist nicht mehr aktuell. Öffne die neueste Nachricht zum Termin.',
      'This invitation is out of date. Open the latest message about this event.'
    )
  const objectId = placeInCalendar(
    db,
    { uid: declined.uid, ics: declined.ics, mailAccountId, myAddress },
    input.partstat ?? 'NEEDS-ACTION',
    input.calendarId
  )
  if (input.partstat && declined.organizer) {
    sendReply(
      db,
      {
        uid: declined.uid,
        ics: declined.ics,
        summary: declined.summary,
        startUtc: declined.start_utc,
        endUtc: declined.end_utc,
        allDay: declined.all_day === 1,
        tzid: parsed.tzid,
        organizer: declined.organizer,
        myAddress,
        myName: myNameFor(db, parsed.attendees, myAddress, mailAccountId),
        mailAccountId
      },
      input.partstat,
      undefined,
      ctx
    )
  }
  markAnswered(db, declined.uid, recurrenceId, input.partstat, false)
  deleteDeclined(db, declined.id)
  return { objectId }
}
