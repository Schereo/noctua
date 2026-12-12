import type Database from 'better-sqlite3-multiple-ciphers'
import { UserError } from '@shared/errors'
import type { ProposeTimeInput } from '@shared/invitation-types'
import { getSetting } from '../db'
import { defaultEditContext, type EditContext } from './edit'
import { myAddresses, mailAccountForAddress } from './identity'
import { parseCalendar, readTime, vtimezonesOf, wallToIso } from './ics'
import { renderInviteMail, type MailLang } from './invite-mail'
import { mailWhen } from './invite-mail-model'
import { chosenAnswerAs, replySender } from './invite-identity'
import {
  canProposeFor,
  counterScopeOk,
  counterTrusted,
  revisionOf,
  eventTimeOf,
  type ProposalRow,
  type StoredProposal
} from './invite-proposals'
import {
  chooseRsvpPath,
  findObjectByUid,
  isOutdated,
  myNameFor,
  parseAttendeesJson,
  requireInvitation,
  respondToInvitation,
  type InvitationRow
} from './invitations'
import { buildCounterIcs, buildDeclineCounterIcs } from './itip-tools'
import { organizerOf, pickComponent } from './itip'
import { sendItipMail } from './mailer'
import { organizerPerson } from './organizer'
import { getCalAccount, getCalendar, type CalObjectRow } from './repo'
import { updateEvent, writableCalendar } from './service'
import { isValidIana, utcToWallIana } from './tz'

/**
 * Acting on proposals for another time. As a guest: propose a time to the
 * organizer (COUNTER). As the organizer: accept a guest's proposal (the event
 * moves and every guest gets the update) or keep the time (DECLINECOUNTER to
 * that guest only). The organizer's decision is held for the undo window
 * like an answer (invite-answers.ts); this module carries it out.
 */

const MAX_PROPOSAL_MS = 31 * 24 * 60 * 60 * 1000

function lang(): MailLang {
  return getSetting('ui.language') === 'en' ? 'en' : 'de'
}

function senderOf(db: Database.Database, messageId: number): string | null {
  const row = db.prepare('SELECT from_addr FROM messages WHERE id = ?').get(messageId) as
    { from_addr: string | null } | undefined
  return row?.from_addr ?? null
}

function receivingAccount(db: Database.Database, row: InvitationRow): number {
  const msg = db.prepare('SELECT account_id FROM messages WHERE id = ?').get(row.message_id) as
    { account_id: number } | undefined
  if (!msg) throw new UserError('Nachricht nicht gefunden', 'Message not found')
  return msg.account_id
}

// --- As a guest ------------------------------------------------------------------------

/**
 * Proposes another time to the organizer: the answer for the time as it
 * stands goes out first (when it is new), then the proposal. The event stays
 * where it is until the organizer moves it.
 */
export function proposeTime(
  db: Database.Database,
  input: ProposeTimeInput,
  ctx: EditContext = defaultEditContext()
): void {
  const row = requireInvitation(db, input.invitationId)
  const obj = findObjectByUid(db, row.uid)
  const outdated = isOutdated(db, row, obj)
  if (outdated)
    throw new UserError('Diese Einladung ist nicht mehr aktuell', 'This invitation is out of date')
  const mine = myAddresses(db)
  const organizerIsMe = obj ? mine.has(organizerOf(obj.ics) ?? '') : false
  const byServer = chooseRsvpPath(db, row) === 'server'
  if (!canProposeFor(row, outdated, byServer, organizerIsMe))
    throw new UserError(
      'Für diese Einladung lässt sich keine neue Zeit vorschlagen',
      'A new time cannot be proposed for this invitation'
    )
  const { startUtc, endUtc } = input.proposed
  if (!(endUtc > startUtc) || endUtc - startUtc > MAX_PROPOSAL_MS)
    throw new UserError('Das Ende liegt nicht nach dem Beginn', 'The end is not after the start')

  const mailAccountId = receivingAccount(db, row)
  // The address and calendar chosen on the card, checked before anything goes out
  const answerAs = input.answerAs ? chosenAnswerAs(db, row, mailAccountId, input.answerAs) : null
  if (input.calendarId !== undefined && !obj) writableCalendar(db, input.calendarId)
  const myAddress = (answerAs ?? row.my_address ?? '').toLowerCase()
  const organizer = row.organizer
  if (!myAddress || !organizer)
    throw new UserError(
      'Die Einladung nennt keinen Organisator',
      'The invitation names no organizer'
    )
  // Everything the proposal needs is built before anything goes out: a proposal
  // that cannot be sent must not leave an answer behind on its own
  const comment = input.comment?.trim() || null
  const sender = replySender(db, myAddress, mailAccountId)
  const myName = myNameFor(db, parseAttendeesJson(row.attendees_json), myAddress, mailAccountId)
  const ics = buildCounterIcs(row.ics, {
    attendeeEmail: myAddress,
    attendeeName: myName,
    proposed: { allDay: false, startUtc, endUtc },
    comment,
    now: ctx.now,
    recurrenceId: row.recurrence_id,
    sentBy: sender.sentBy
  })
  const l = lang()
  const event = {
    title: row.summary,
    when: mailWhen(l, {
      startUtc: row.start_utc,
      endUtc: row.end_utc,
      allDay: false,
      tzid: row.tzid
    }),
    location: row.location,
    link: null,
    repeats: null
  }
  const proposed = mailWhen(l, { startUtc, endUtc, allDay: false, tzid: row.tzid })
  if (!proposed) throw new UserError('Die Zeit ist nicht lesbar', 'The time cannot be read')
  const rendered = renderInviteMail(
    { kind: 'proposal', event, attendee: { name: myName, email: myAddress }, proposed, comment },
    l
  )

  // The answer for now: only when it differs from the one the organizer has
  const newAddress = answerAs !== null && answerAs !== (row.my_address ?? '').toLowerCase()
  if (row.state !== 'responded' || row.responded_partstat !== input.partstat || newAddress) {
    respondToInvitation(
      db,
      {
        invitationId: row.id,
        partstat: input.partstat,
        ...(answerAs ? { answerAs } : {}),
        ...(input.calendarId !== undefined ? { calendarId: input.calendarId } : {})
      },
      ctx
    )
  }
  const stored: StoredProposal = { startUtc, endUtc, at: ctx.now, comment }
  db.transaction(() => {
    sendItipMail(db, sender.mailAccountId, {
      uid: row.uid,
      to: [organizer],
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      method: 'COUNTER',
      ics
    })
    db.prepare(
      `INSERT INTO cal_invite_state (invitation_id, proposal) VALUES (?, ?)
       ON CONFLICT(invitation_id) DO UPDATE SET proposal = excluded.proposal`
    ).run(row.id, JSON.stringify(stored))
  })()
}

// --- As the organizer ------------------------------------------------------------------

interface OpenCounter {
  row: InvitationRow
  obj: CalObjectRow
}

/** The COUNTER, when it can still be decided on; throws what the user needs to read. */
export function openCounter(db: Database.Database, invitationId: number): OpenCounter {
  const row = requireInvitation(db, invitationId)
  if (row.method !== 'COUNTER')
    throw new UserError('Das ist kein Vorschlag', 'This is not a proposal')
  const obj = findObjectByUid(db, row.uid)
  const proposal: ProposalRow = row
  if (!obj || !counterTrusted(proposal, obj, senderOf(db, row.message_id), myAddresses(db)))
    throw new UserError(
      'Diesem Vorschlag lässt sich nicht vertrauen',
      'This proposal cannot be trusted'
    )
  if (row.state === 'counter-accepted' || row.state === 'counter-kept')
    throw new UserError('Über diesen Vorschlag ist entschieden', 'This proposal is decided')
  if (
    revisionOf(obj, row.recurrence_id) !== row.sequence ||
    row.start_utc === null ||
    row.end_utc === null
  )
    throw new UserError(
      'Der Vorschlag gilt für eine ältere Fassung des Termins',
      'The proposal is for an older version of the event'
    )
  if (!counterScopeOk(obj, row.recurrence_id))
    throw new UserError(
      'Der Vorschlag nennt keinen einzelnen Termin der Serie',
      'The proposal names no single meeting of the series'
    )
  return { row, obj }
}

/** The zone the event's start is written in, when it is one the editor can write again. */
function zoneOf(obj: CalObjectRow, recurrenceId: string | null): string {
  try {
    const root = parseCalendar(obj.ics)
    const comp = pickComponent(root, recurrenceId)
    const start = comp ? readTime(comp.getFirstProperty('dtstart'), vtimezonesOf(root)) : null
    const tzid = start?.tzid ?? null
    return tzid && isValidIana(tzid) ? tzid : 'UTC'
  } catch {
    return 'UTC'
  }
}

function markDecided(db: Database.Database, id: number, accepted: boolean, now: number): void {
  db.prepare('UPDATE invitations SET state = ?, responded_at = ? WHERE id = ?').run(
    accepted ? 'counter-accepted' : 'counter-kept',
    now,
    id
  )
}

/**
 * Accepts the proposed time: the event (or the one meeting) moves and every
 * guest gets the update, which asks them to answer again.
 */
export function acceptCounter(
  db: Database.Database,
  invitationId: number,
  comment: string | null,
  ctx: EditContext = defaultEditContext()
): void {
  const { row, obj } = openCounter(db, invitationId)
  const rid = row.recurrence_id
  const tzid = zoneOf(obj, rid)
  const wall = (ms: number): string => wallToIso(utcToWallIana(ms, tzid))
  updateEvent(
    obj.id,
    rid ? 'this' : 'all',
    rid,
    { time: { allDay: false, start: wall(row.start_utc!), end: wall(row.end_utc!), tzid } },
    db,
    ctx,
    { notifyAttendees: true, message: comment }
  )
  markDecided(db, row.id, true, ctx.now)
}

/** Keeps the time: the proposing guest alone is told, with the organizer's message. */
export function keepTime(
  db: Database.Database,
  invitationId: number,
  comment: string | null,
  ctx: EditContext = defaultEditContext()
): void {
  const { row, obj } = openCounter(db, invitationId)
  const organizer = organizerOf(obj.ics)!
  const proposer = parseAttendeesJson(row.attendees_json)[0]
  const cal = getCalendar(db, obj.calendar_id)
  const account = cal ? getCalAccount(db, cal.account_id) : undefined
  const mailAccount = mailAccountForAddress(db, organizer, account)
  if (!account || !mailAccount)
    throw new UserError(
      'Für die Adresse des Organisators ist kein Mailkonto eingerichtet',
      'No mail account is set up for the organizer address'
    )
  const l = lang()
  const time = eventTimeOf(obj, row.recurrence_id)
  const rendered = renderInviteMail(
    {
      kind: 'keep',
      event: {
        title: row.summary,
        when: time ? mailWhen(l, { ...time, tzid: zoneOf(obj, row.recurrence_id) }) : null,
        location: row.location,
        link: null,
        repeats: null
      },
      organizer: organizerPerson(db, account, organizer),
      comment: comment?.trim() || null
    },
    l
  )
  db.transaction(() => {
    sendItipMail(db, mailAccount.id, {
      uid: row.uid,
      to: [proposer.email.toLowerCase()],
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      method: 'DECLINECOUNTER',
      ics: buildDeclineCounterIcs(row.ics, { now: ctx.now, comment })
    })
    markDecided(db, row.id, false, ctx.now)
  })()
}
