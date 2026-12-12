import type Database from 'better-sqlite3-multiple-ciphers'
import { myAddresses } from './identity'
import { suggestCalendarId } from './invitations'

// "Schedule a meeting" from a mail thread: what the new-event editor starts with.
// Title = the thread's subject without reply/forward prefixes; guests = everyone who
// wrote or was addressed in the thread, except me, mailing lists and machine senders.
// Nothing is sent here: the editor only opens filled in.

export interface MeetingDraft {
  summary: string
  attendees: Array<{ email: string; name: string | null }>
  calendarId: number | null
}

const MAX_GUESTS = 50
const PREFIX = /^\s*((re|aw|fwd?|wg|antw)\s*(\[\d+\])?\s*:\s*)+/i
const MACHINE = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|bounces?)([+.-][^@]*)?@/i
const ADDRESS = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/

interface Row {
  account_id: number
  subject: string | null
  from_addr: string | null
  from_name: string | null
  to_json: string | null
  cc_json: string | null
  list_unsubscribe: number
}

/** The subject without leading "Re:", "AW:", "Fwd:", "WG:" (repeated too). */
export function meetingTitle(subject: string | null): string {
  return (subject ?? '').replace(PREFIX, '').trim()
}

function people(json: string | null): Array<{ address: string; name: string | null }> {
  try {
    const list = JSON.parse(json ?? '[]') as Array<{ name?: unknown; address?: unknown }>
    if (!Array.isArray(list)) return []
    return list.flatMap((p) =>
      typeof p?.address === 'string'
        ? [{ address: p.address, name: typeof p.name === 'string' && p.name ? p.name : null }]
        : []
    )
  } catch {
    return []
  }
}

export function meetingFromThread(db: Database.Database, threadKey: string): MeetingDraft | null {
  const rows = db
    .prepare(
      `SELECT account_id, subject, from_addr, from_name, to_json, cc_json, list_unsubscribe
         FROM messages WHERE thread_key = ? ORDER BY date ASC, id ASC`
    )
    .all(threadKey) as Row[]
  if (rows.length === 0) return null
  const mine = myAddresses(db)
  const seen = new Map<string, { email: string; name: string | null }>()
  const add = (address: string | null, name: string | null): void => {
    const email = (address ?? '').trim().toLowerCase()
    if (!ADDRESS.test(email) || mine.has(email) || MACHINE.test(email)) return
    const known = seen.get(email)
    if (known) {
      if (!known.name && name) known.name = name
      return
    }
    if (seen.size < MAX_GUESTS) seen.set(email, { email, name })
  }
  for (const row of rows) {
    // A list mail: its sender is a person, its To/Cc is the list
    add(row.from_addr, row.from_name?.trim() || null)
    if (row.list_unsubscribe) continue
    for (const p of [...people(row.to_json), ...people(row.cc_json)]) add(p.address, p.name)
  }
  const first = rows[0]
  const last = rows[rows.length - 1]
  const account = db.prepare('SELECT email FROM accounts WHERE id = ?').get(last.account_id) as
    { email: string } | undefined
  return {
    summary: meetingTitle(first.subject),
    attendees: [...seen.values()],
    calendarId: suggestCalendarId(db, last.account_id, account?.email ?? null)
  }
}
