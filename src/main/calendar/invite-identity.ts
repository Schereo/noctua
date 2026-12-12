import type Database from 'better-sqlite3-multiple-ciphers'
import type { CalendarAttendee } from '@shared/calendar-types'
import { UserError } from '@shared/errors'
import { mailAccountForAddress, myAddresses } from './identity'

/**
 * Which of the user's addresses answers an invitation ("Answer as").
 *
 * An answer names one ATTENDEE (RFC 5546 §3.2.3). The choices are the user's
 * own addresses only: those the invitation lists, then the addresses of the
 * mail accounts. An address the invitation went to that is not the user's (a
 * list, a shared mailbox) is never offered: answering as it would speak for
 * everyone behind it.
 */

export interface AnswerAs {
  /** The address the answer goes out under; null when none is known */
  address: string | null
  /** That address is one of the invitation's guests */
  invited: boolean
  /** The guest address this mail was sent to, when no guest is the user (a list, an alias) */
  through: string | null
  /** The user's addresses that can answer, the invited ones first */
  choices: string[]
}

interface Source {
  message_id: number
  attendees_json: string
  my_address: string | null
}

function attendeesOf(json: string): CalendarAttendee[] {
  try {
    const value = JSON.parse(json) as unknown
    return Array.isArray(value) ? (value as CalendarAttendee[]) : []
  } catch {
    return []
  }
}

function recipientsOf(db: Database.Database, messageId: number): Set<string> {
  const row = db.prepare('SELECT to_json, cc_json FROM messages WHERE id = ?').get(messageId) as
    { to_json: string | null; cc_json: string | null } | undefined
  const out = new Set<string>()
  for (const json of [row?.to_json, row?.cc_json]) {
    try {
      const list = JSON.parse(json ?? '[]') as unknown
      if (!Array.isArray(list)) continue
      for (const entry of list as Array<{ address?: unknown }>) {
        if (typeof entry?.address === 'string') out.add(entry.address.toLowerCase())
      }
    } catch {
      // unreadable recipients: nothing to tell
    }
  }
  return out
}

export function answerAsOf(db: Database.Database, row: Source, mailAccountId: number): AnswerAs {
  const mine = myAddresses(db)
  const guests = attendeesOf(row.attendees_json).map((a) => a.email.toLowerCase())
  const listed = guests.filter((email) => mine.has(email))
  const accounts = db
    .prepare('SELECT lower(email) AS email FROM accounts ORDER BY id = ? DESC, id')
    .all(mailAccountId) as Array<{ email: string }>
  const choices = [...new Set([...listed, ...accounts.map((a) => a.email)])].filter((a) =>
    a.includes('@')
  )
  const address = row.my_address?.toLowerCase() ?? null
  let through: string | null = null
  if (listed.length === 0) {
    const sentTo = recipientsOf(db, row.message_id)
    const hits = [...new Set(guests.filter((email) => sentTo.has(email)))]
    if (hits.length === 1) through = hits[0]
  }
  return {
    address,
    invited: address !== null && guests.includes(address),
    through,
    choices: address !== null && !choices.includes(address) ? [address, ...choices] : choices
  }
}

/** The address chosen under "Answer as", checked against what may answer. */
export function chosenAnswerAs(
  db: Database.Database,
  row: Source,
  mailAccountId: number,
  wanted: string
): string {
  const address = wanted.trim().toLowerCase()
  if (!answerAsOf(db, row, mailAccountId).choices.includes(address))
    throw new UserError(
      'Mit dieser Adresse kannst du hier nicht antworten',
      'You cannot answer with this address here'
    )
  return address
}

/**
 * The mail account an answer goes out from: the one that owns the answering
 * address, otherwise the account that received the invitation. In that second
 * case the sender differs from the ATTENDEE, which SENT-BY states (RFC 5545
 * §3.2.18).
 */
export function replySender(
  db: Database.Database,
  myAddress: string,
  receivingAccountId: number
): { mailAccountId: number; sentBy: string | null } {
  const own = mailAccountForAddress(db, myAddress)
  if (own) return { mailAccountId: own.id, sentBy: null }
  const receiving = db
    .prepare('SELECT lower(email) AS email FROM accounts WHERE id = ?')
    .get(receivingAccountId) as { email: string } | undefined
  return {
    mailAccountId: receivingAccountId,
    sentBy: receiving && receiving.email !== myAddress.toLowerCase() ? receiving.email : null
  }
}
