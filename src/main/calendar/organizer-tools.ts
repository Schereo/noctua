import type Database from 'better-sqlite3-multiple-ciphers'
import { UserError } from '@shared/errors'
import type { GuestTracking } from '@shared/invitation-types'
import { getSetting } from '../db'
import { listDelivery } from './delivery'
import { mailAccountForAddress, myAddresses, ownAddressOf } from './identity'
import { parseCalendar, readAttendees, serializeCalendar, splitComponents } from './ics'
import { renderInviteMail, type MailLang } from './invite-mail'
import { eventForMail } from './invite-mail-model'
import { buildRequestIcs, mailto, organizerOf } from './itip'
import { buildPublishIcs } from './itip-tools'
import { sendItipMail } from './mailer'
import { organizerPerson } from './organizer'
import {
  getCalAccount,
  getCalendar,
  getObject,
  serverSchedules,
  type CalAccountRow,
  type CalObjectRow
} from './repo'

/**
 * What the organizer can do with an event that is out: see who answered and
 * whether the mail reached each guest, send the invitation again to one
 * guest, remind those who have not answered, and send the event to people
 * who are not guests.
 *
 * A reminder and a resend are the current REQUEST again (same SEQUENCE, new
 * DTSTAMP): no answer is reset. Both are Noctua's own mails, so they exist
 * only where Noctua sends the invitations. Where the calendar server sends
 * them, it alone decides when a guest hears from it.
 */

const MAX_MESSAGE = 2000
const MAX_INFO_RECIPIENTS = 50
const ADDRESS = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/

function lang(): MailLang {
  return getSetting('ui.language') === 'en' ? 'en' : 'de'
}

interface Owned {
  obj: CalObjectRow
  account: CalAccountRow
  organizer: string
}

/** The event, when the user is its organizer. */
function ownedEvent(db: Database.Database, objectId: number): Owned {
  const obj = getObject(db, objectId)
  if (!obj || obj.pending_op === 'delete' || obj.component !== 'VEVENT')
    throw new UserError('Termin nicht gefunden', 'Event not found')
  const cal = getCalendar(db, obj.calendar_id)
  const account = cal ? getCalAccount(db, cal.account_id) : undefined
  if (!account) throw new UserError('Kalender-Konto nicht gefunden', 'Calendar account not found')
  const organizer = organizerOf(obj.ics)
  if (!organizer || !myAddresses(db).has(organizer))
    throw new UserError(
      'Das geht nur bei Terminen, die du organisierst',
      'This is only possible for events you organize'
    )
  return { obj, account, organizer }
}

/** Why Noctua cannot send a mail about this event right now; null when it can. */
function sendBlock(db: Database.Database, e: Owned): GuestTracking['blocked'] {
  if (serverSchedules(e.account)) return 'server'
  const waiting =
    db
      .prepare('SELECT 1 FROM cal_itip_queue WHERE account_id = ? AND uid = ? LIMIT 1')
      .get(e.account.id, e.obj.uid) !== undefined ||
    db
      .prepare(
        `SELECT 1 FROM cal_pending_ops WHERE account_id = ? AND uid = ? AND status = 'pending' LIMIT 1`
      )
      .get(e.account.id, e.obj.uid) !== undefined
  return waiting ? 'waiting' : null
}

function requireSendable(db: Database.Database, e: Owned): void {
  const block = sendBlock(db, e)
  if (block === 'server')
    throw new UserError(
      'In diesem Konto versendet der Kalenderserver die Einladungen',
      'In this account the calendar server sends the invitations'
    )
  if (block === 'waiting')
    throw new UserError(
      'Die letzte Änderung ist noch nicht versendet. Bitte kurz warten.',
      'The last change has not been sent yet. Please wait a moment.'
    )
}

interface Answer {
  at: number | null
  comment: string | null
}

/** The last applied answer mail of each guest: when it came and what it said. */
function answersOf(db: Database.Database, uid: string): Map<string, Answer> {
  const rows = db
    .prepare(
      `SELECT i.attendees_json, i.ics, m.date FROM invitations i
         JOIN messages m ON m.id = i.message_id
        WHERE i.uid = ? AND i.method = 'REPLY' AND i.state = 'reply-applied'
          AND i.recurrence_id IS NULL
        ORDER BY m.date, i.id`
    )
    .all(uid) as Array<{ attendees_json: string; ics: string; date: number | null }>
  const out = new Map<string, Answer>()
  for (const row of rows) {
    let email: string | null
    try {
      const list = JSON.parse(row.attendees_json) as Array<{ email?: unknown }>
      email = typeof list[0]?.email === 'string' ? list[0].email.toLowerCase() : null
    } catch {
      email = null
    }
    if (!email) continue
    let comment: string | null
    try {
      const { master, overrides } = splitComponents(parseCalendar(row.ics), 'vevent')
      const value = (master ?? overrides[0])?.getFirstPropertyValue('comment')
      comment =
        typeof value === 'string' && value.trim() ? value.trim().slice(0, MAX_MESSAGE) : null
    } catch {
      comment = null
    }
    out.set(email, { at: row.date, comment })
  }
  return out
}

/** Who answered what, when, and whether the invitation reached them. */
export function guestTracking(db: Database.Database, objectId: number): GuestTracking {
  const e = ownedEvent(db, objectId)
  const { master, overrides } = splitComponents(parseCalendar(e.obj.ics), 'vevent')
  const comp = master ?? overrides[0]
  const attendees = comp
    ? readAttendees(comp).filter((a) => a.email.toLowerCase() !== e.organizer)
    : []
  const delivery = new Map(
    listDelivery(db, e.obj.uid)
      .filter((d) => d.method !== 'REPLY')
      .map((d) => [d.recipient, d])
  )
  const answers = answersOf(db, e.obj.uid)
  return {
    blocked: sendBlock(db, e),
    guests: attendees.map((a) => {
      const email = a.email.toLowerCase()
      const d = delivery.get(email)
      const answer = answers.get(email)
      const answered = a.partstat !== 'NEEDS-ACTION'
      return {
        email,
        name: a.name,
        partstat: a.partstat,
        sentAt: d && d.method === 'REQUEST' ? d.updated_at : null,
        remindedAt: d?.reminded_at ?? null,
        delivery: d ? { channel: d.channel, state: d.state, code: d.code, reason: d.detail } : null,
        // An answer mail from before the last new time no longer tells anything
        answeredAt: answered ? (answer?.at ?? null) : null,
        comment: answered ? (answer?.comment ?? null) : null
      }
    })
  }
}

function cleanMessage(message: string | null | undefined): string | null {
  const text = message?.trim()
  return text ? text.slice(0, MAX_MESSAGE) : null
}

/** The current invitation to `recipients`, as a first mail or as a reminder. */
function sendRequest(
  db: Database.Database,
  e: Owned,
  recipients: string[],
  variant: 'reminder' | undefined,
  message: string | null,
  now: number
): void {
  const mailAccount = mailAccountForAddress(db, e.organizer, e.account)
  if (!mailAccount)
    throw new UserError(
      'Für die Adresse des Organisators ist kein Mailkonto eingerichtet',
      'No mail account is set up for the organizer address'
    )
  const root = parseCalendar(e.obj.ics)
  const event = eventForMail(root, lang())
  if (!event) throw new UserError('Der Termin ist nicht lesbar', 'The event cannot be read')
  const rendered = renderInviteMail(
    {
      kind: 'invite',
      ...(variant ? { variant } : {}),
      event: event.event,
      organizer: organizerPerson(db, e.account, e.organizer),
      guests: event.guests,
      notes: event.notes,
      message
    },
    lang()
  )
  sendItipMail(db, mailAccount.id, {
    uid: e.obj.uid,
    to: recipients,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    method: 'REQUEST',
    ics: buildRequestIcs(root, now, message)
  })
}

function guestAddresses(e: Owned): Map<string, string> {
  const { master, overrides } = splitComponents(parseCalendar(e.obj.ics), 'vevent')
  const comp = master ?? overrides[0]
  const out = new Map<string, string>()
  if (!comp) return out
  for (const a of readAttendees(comp)) {
    const email = a.email.toLowerCase()
    if (email !== e.organizer) out.set(email, a.partstat)
  }
  return out
}

/**
 * Sends the invitation again to guests who have not answered, marked as a
 * reminder. `emails` narrows it to some of them. Returns who was reminded.
 */
export function remindGuests(
  db: Database.Database,
  input: { objectId: number; emails?: string[]; message?: string | null },
  now = Date.now()
): { reminded: string[] } {
  const e = ownedEvent(db, input.objectId)
  requireSendable(db, e)
  const guests = guestAddresses(e)
  const wanted = input.emails ? new Set(input.emails.map((a) => a.trim().toLowerCase())) : null
  const open = [...guests]
    .filter(([email, partstat]) => partstat === 'NEEDS-ACTION' && (!wanted || wanted.has(email)))
    .map(([email]) => email)
  if (open.length === 0)
    throw new UserError(
      'Alle diese Gäste haben schon geantwortet',
      'All of these guests have answered already'
    )
  db.transaction(() => {
    sendRequest(db, e, open, 'reminder', cleanMessage(input.message), now)
    const mark = db.prepare(
      'UPDATE cal_itip_delivery SET reminded_at = ? WHERE uid = ? AND recipient = ?'
    )
    for (const email of open) mark.run(now, e.obj.uid, email)
  })()
  return { reminded: open }
}

/** Sends the invitation as it stands to one guest again (the mail did not arrive, or was lost). */
export function resendInvitation(
  db: Database.Database,
  input: { objectId: number; email: string },
  now = Date.now()
): void {
  const e = ownedEvent(db, input.objectId)
  requireSendable(db, e)
  const email = input.email.trim().toLowerCase()
  if (!guestAddresses(e).has(email))
    throw new UserError(
      'Diese Adresse ist kein Gast des Termins',
      'This address is not a guest of the event'
    )
  sendRequest(db, e, [email], undefined, null, now)
}

/**
 * Sends the event as information (METHOD:PUBLISH) to people who are not
 * guests: they can add it to their calendar, are not asked to answer and get
 * no updates. Possible for an event the user organizes, and for one of their
 * own without guests (the user is then named as its organizer in the copy
 * that is sent; the stored event stays as it is).
 */
export function sendAsInformation(
  db: Database.Database,
  input: { objectId: number; to: string[]; message?: string | null },
  now = Date.now()
): { sent: string[] } {
  const obj = getObject(db, input.objectId)
  if (!obj || obj.pending_op === 'delete' || obj.component !== 'VEVENT')
    throw new UserError('Termin nicht gefunden', 'Event not found')
  const cal = getCalendar(db, obj.calendar_id)
  const account = cal ? getCalAccount(db, cal.account_id) : undefined
  if (!account) throw new UserError('Kalender-Konto nicht gefunden', 'Calendar account not found')
  const stored = organizerOf(obj.ics)
  if (stored && !myAddresses(db).has(stored))
    throw new UserError(
      'Nur eigene Termine lassen sich als Information senden',
      'Only your own events can be sent as information'
    )
  const organizer = stored ?? ownAddressOf(db, account)
  const mailAccount = organizer ? mailAccountForAddress(db, organizer, account) : null
  if (!organizer || !mailAccount)
    throw new UserError(
      'Für diesen Kalender ist kein Mailkonto eingerichtet',
      'No mail account is set up for this calendar'
    )
  const to = [...new Set(input.to.map((a) => a.trim().toLowerCase()))].filter(Boolean)
  const bad = to.find((a) => !ADDRESS.test(a))
  if (bad) throw new UserError(`Keine gültige Adresse: ${bad}`, `Not a valid address: ${bad}`)
  if (to.length === 0)
    throw new UserError('Bitte mindestens eine Adresse angeben', 'Please give at least one address')
  if (to.length > MAX_INFO_RECIPIENTS)
    throw new UserError(
      `Höchstens ${MAX_INFO_RECIPIENTS} Adressen auf einmal`,
      `At most ${MAX_INFO_RECIPIENTS} addresses at once`
    )

  // PUBLISH needs an ORGANIZER (RFC 5546 §3.2.1): an event without one gets the sender
  const root = parseCalendar(obj.ics)
  if (!stored) {
    for (const ev of root.getAllSubcomponents('vevent')) {
      ev.addPropertyWithValue('organizer', mailto(organizer))
    }
  }
  const source = serializeCalendar(root)
  const event = eventForMail(root, lang())
  if (!event) throw new UserError('Der Termin ist nicht lesbar', 'The event cannot be read')
  const message = cleanMessage(input.message)
  const rendered = renderInviteMail(
    {
      kind: 'invite',
      variant: 'info',
      event: event.event,
      organizer: organizerPerson(db, account, organizer),
      // The guest list does not travel with a published event
      guests: [],
      notes: event.notes,
      message
    },
    lang()
  )
  sendItipMail(db, mailAccount.id, {
    uid: obj.uid,
    to,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    method: 'PUBLISH',
    ics: buildPublishIcs(source, now, message)
  })
  return { sent: to }
}
