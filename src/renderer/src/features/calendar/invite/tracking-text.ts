import type { CalendarAttendee } from '@shared/calendar-types'
import type { GuestDelivery, SchedulingInfo } from '@shared/invitation-types'

// Pure helpers for "who answered" in the event editor's Guests section.

const DAY_MS = 24 * 60 * 60 * 1000

export const deliveryFailed = (d: GuestDelivery | undefined): boolean =>
  d?.state === 'rejected' || d?.state === 'failed'

export interface Tally {
  accepted: number
  maybe: number
  declined: number
  open: number
  failed: number
}

/** Guests by where they stand; a guest the invitation did not reach counts as not delivered. */
export function tallyOf(
  guests: readonly CalendarAttendee[],
  delivery: ReadonlyMap<string, GuestDelivery>
): Tally {
  const out: Tally = { accepted: 0, maybe: 0, declined: 0, open: 0, failed: 0 }
  for (const g of guests) {
    const p = g.partstat.toUpperCase()
    if (p === 'ACCEPTED') out.accepted++
    else if (p === 'TENTATIVE') out.maybe++
    else if (p === 'DECLINED') out.declined++
    else if (deliveryFailed(delivery.get(g.email.toLowerCase()))) out.failed++
    else out.open++
  }
  return out
}

/** Guests who can be reminded: invited, reached (or not known to have failed), not answered. */
export function remindable(
  guests: readonly CalendarAttendee[],
  delivery: ReadonlyMap<string, GuestDelivery>
): string[] {
  return guests
    .filter((g) => g.partstat.toUpperCase() === 'NEEDS-ACTION')
    .map((g) => g.email.toLowerCase())
    .filter((email) => {
      const d = delivery.get(email)
      return d !== undefined && !deliveryFailed(d) && d.state !== 'queued'
    })
}

/** Whole days since the invitation went out without an answer; null below one day. */
export function daysWithoutAnswer(sentAt: number, now: number): number | null {
  const days = Math.floor((now - sentAt) / DAY_MS)
  return days >= 1 ? days : null
}

/** "11 Dec, 10:42" / "11. Dez., 10:42" */
export function shortWhen(ms: number, lang: 'de' | 'en'): string {
  return new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(ms)
}

/** "Thu 17 Dec, 14:00 – 15:00" in the user's zone. */
export function proposedWhen(startUtc: number, endUtc: number, lang: 'de' | 'en'): string {
  const locale = lang === 'de' ? 'de-DE' : 'en-GB'
  const day = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  }).format(startUtc)
  const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })
  return `${day}, ${clock.format(startUtc)} – ${clock.format(endUtc)}`
}

export type Answer = SchedulingInfo['answers'][number]
export type Proposal = SchedulingInfo['proposals'][number]

/** What the Guests section knows about an event that was sent. */
export interface Tracking {
  objectId: number
  delivery: ReadonlyMap<string, GuestDelivery>
  answers: ReadonlyMap<string, Answer>
  proposals: ReadonlyMap<string, Proposal>
  /** Invitations still wait for the calendar to sync */
  waiting: boolean
  /** Reminders and resends are possible now (Noctua sends, nothing unsaved, nothing waiting) */
  canSend: boolean
  /** Why they are not: unsaved changes in the editor */
  saveFirst: boolean
}

/** A row has actions when the invitation can be sent again to this guest. */
export function hasRowActions(guest: CalendarAttendee, tracking: Tracking | null): boolean {
  if (!tracking?.canSend) return false
  const d = tracking.delivery.get(guest.email.toLowerCase())
  return d !== undefined && (deliveryFailed(d) || guest.partstat.toUpperCase() === 'NEEDS-ACTION')
}
