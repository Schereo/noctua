import type Database from 'better-sqlite3-multiple-ciphers'
import type { SendOutcome } from '../smtp/outbox'
import { mailtoAddress, parseCalendar } from './ics'

/**
 * Delivery of scheduling messages per recipient: for every event, what
 * happened to the last invitation, update, cancellation or reply sent to
 * each address. Two sources feed it. Mail Noctua sends itself (iMIP) reports
 * the SMTP result; a CalDAV server that delivers on its own (RFC 6638)
 * reports SCHEDULE-STATUS on the stored event.
 *
 * 'sent' means a server took the message for that recipient. It is no proof
 * that the message arrived or was read.
 */

export type DeliveryMethod = 'REQUEST' | 'CANCEL' | 'REPLY'
export type DeliveryState = 'queued' | 'sent' | 'delivered' | 'rejected' | 'failed' | 'unknown'

export interface DeliveryRow {
  uid: string
  recipient: string
  method: DeliveryMethod
  channel: 'mail' | 'server'
  state: DeliveryState
  /** SMTP reply code or SCHEDULE-STATUS code */
  code: string | null
  detail: string | null
  updated_at: number
  /** The last mail to this guest was a reminder, sent then */
  reminded_at: number | null
}

const MAX_DETAIL = 300

function upsert(
  db: Database.Database,
  row: Omit<DeliveryRow, 'updated_at' | 'reminded_at'> & { outboxId: number | null },
  now: number
): void {
  db.prepare(
    `INSERT INTO cal_itip_delivery (uid, recipient, method, channel, state, code, detail, outbox_id, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(uid, recipient) DO UPDATE SET
       method = excluded.method, channel = excluded.channel, state = excluded.state,
       code = excluded.code, detail = excluded.detail, outbox_id = excluded.outbox_id,
       updated_at = excluded.updated_at, reminded_at = NULL`
  ).run(
    row.uid,
    row.recipient.toLowerCase(),
    row.method,
    row.channel,
    row.state,
    row.code,
    row.detail?.slice(0, MAX_DETAIL) ?? null,
    row.outboxId,
    now
  )
}

/** A scheduling mail was handed to the outbox. `outboxId` links its SMTP result back. */
export function recordQueuedMail(
  db: Database.Database,
  mail: { uid: string; method: DeliveryMethod; to: string[] },
  outboxId: number | null,
  now = Date.now()
): void {
  db.transaction(() => {
    for (const recipient of mail.to) {
      upsert(
        db,
        {
          uid: mail.uid,
          recipient,
          method: mail.method,
          channel: 'mail',
          state: 'queued',
          code: null,
          detail: null,
          outboxId
        },
        now
      )
    }
  })()
}

/**
 * Result of a scheduling mail, from the outbox. Recipients the server refused
 * are marked on their own; the others follow the mail as a whole. Only rows
 * still linked to this mail change, so a newer message to the same guest is
 * never overwritten by an older result.
 */
export function recordMailOutcome(
  db: Database.Database,
  outboxId: number,
  outcome: SendOutcome,
  now = Date.now()
): void {
  const state: DeliveryState =
    outcome.state === 'sent' ? 'sent' : outcome.state === 'unknown' ? 'unknown' : 'failed'
  const detail = outcome.state === 'sent' ? null : outcome.message.slice(0, MAX_DETAIL)
  db.transaction(() => {
    db.prepare(
      `UPDATE cal_itip_delivery SET state = ?, code = NULL, detail = ?, updated_at = ?
        WHERE outbox_id = ? AND channel = 'mail'`
    ).run(state, detail, now, outboxId)
    const reject = db.prepare(
      `UPDATE cal_itip_delivery SET state = 'rejected', code = ?, detail = ?, updated_at = ?
        WHERE outbox_id = ? AND channel = 'mail' AND recipient = ?`
    )
    for (const r of outcome.rejected) {
      reject.run(
        r.code === null ? null : String(r.code),
        r.response.slice(0, MAX_DETAIL) || null,
        now,
        outboxId,
        r.address.toLowerCase()
      )
    }
  })()
}

/**
 * State for a SCHEDULE-STATUS value (RFC 6638 §3.2.9, codes from RFC 5546
 * §3.6). The value may list several codes; the most severe one decides.
 */
export function scheduleStatusState(value: string): { state: DeliveryState; code: string } | null {
  const codes = value
    .split(',')
    .map((c) => /^\s*(\d\.\d+(?:\.\d+)?)/.exec(c)?.[1])
    .filter((c): c is string => c !== undefined)
  if (codes.length === 0) return null
  const severity = (code: string): number => {
    if (code === '1.0') return 1 // pending
    if (code === '1.1') return 2 // sent
    if (code.startsWith('1.') || code.startsWith('2.')) return 0 // delivered
    return 3 // 3.x, 4.x, 5.x: not delivered
  }
  const code = codes.reduce((worst, c) => (severity(c) > severity(worst) ? c : worst))
  const state: DeliveryState = (['delivered', 'queued', 'sent', 'rejected'] as const)[
    severity(code)
  ]
  return { state, code }
}

/**
 * Takes over what a scheduling server reports on an event it stores: on each
 * ATTENDEE of an event we organize (the invitation), or on the ORGANIZER of
 * an event we were invited to (our reply). Called with the server's version
 * of the event after sync. Never throws; a broken event must not stop sync.
 */
export function recordScheduleStatus(db: Database.Database, ics: string, now = Date.now()): void {
  if (!/SCHEDULE-STATUS/i.test(ics)) return
  try {
    const root = parseCalendar(ics)
    const found = new Map<
      string,
      Omit<DeliveryRow, 'updated_at' | 'reminded_at'> & { outboxId: null }
    >()
    for (const ev of root.getAllSubcomponents('vevent')) {
      const uid = ev.getFirstPropertyValue('uid')
      if (typeof uid !== 'string') continue
      const cancelled = ev.getFirstPropertyValue('status') === 'CANCELLED'
      for (const name of ['attendee', 'organizer'] as const) {
        for (const prop of ev.getAllProperties(name)) {
          const status = prop.getParameter('schedule-status')
          const recipient = mailtoAddress(prop.getFirstValue())
          if (typeof status !== 'string' || !recipient) continue
          const mapped = scheduleStatusState(status)
          if (!mapped) continue
          const method: DeliveryMethod =
            name === 'organizer' ? 'REPLY' : cancelled ? 'CANCEL' : 'REQUEST'
          const key = `${uid}\n${recipient}`
          const before = found.get(key)
          // Series with exceptions: one row per guest, the least successful status wins
          if (before && before.state !== 'delivered' && mapped.state === 'delivered') continue
          found.set(key, {
            uid,
            recipient,
            method,
            channel: 'server',
            state: mapped.state,
            code: mapped.code,
            detail: null,
            outboxId: null
          })
        }
      }
    }
    if (found.size === 0) return
    db.transaction(() => {
      for (const row of found.values()) upsert(db, row, now)
    })()
  } catch (error) {
    console.warn(
      `[calendar] SCHEDULE-STATUS nicht übernommen: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}

/** Delivery per recipient for an event, ordered by address. */
export function listDelivery(db: Database.Database, uid: string): DeliveryRow[] {
  return db
    .prepare(
      `SELECT uid, recipient, method, channel, state, code, detail, updated_at, reminded_at
         FROM cal_itip_delivery WHERE uid = ? ORDER BY recipient`
    )
    .all(uid) as DeliveryRow[]
}
