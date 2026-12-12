import { describe, expect, it } from 'vitest'
import type { CalendarAttendee } from '@shared/calendar-types'
import type { GuestDelivery } from '@shared/invitation-types'
import {
  daysWithoutAnswer,
  hasRowActions,
  remindable,
  tallyOf,
  type Tracking
} from '@renderer/features/calendar/invite/tracking-text'

const guest = (email: string, partstat: string): CalendarAttendee => ({
  email,
  name: null,
  role: 'REQ-PARTICIPANT',
  partstat,
  rsvp: true,
  cutype: 'INDIVIDUAL'
})
const delivery = (email: string, state: GuestDelivery['state']): GuestDelivery => ({
  email,
  channel: 'mail',
  state,
  code: null,
  reason: null,
  at: 0,
  remindedAt: null
})

const guests = [
  guest('a@x.example', 'ACCEPTED'),
  guest('m@x.example', 'TENTATIVE'),
  guest('d@x.example', 'DECLINED'),
  guest('o@x.example', 'NEEDS-ACTION'),
  guest('f@x.example', 'NEEDS-ACTION'),
  guest('q@x.example', 'NEEDS-ACTION')
]
const byGuest = new Map(
  [
    delivery('o@x.example', 'sent'),
    delivery('f@x.example', 'rejected'),
    delivery('q@x.example', 'queued')
  ].map((d) => [d.email, d])
)

describe('who answered', () => {
  it('counts a guest the invitation did not reach as not delivered, not as open', () => {
    expect(tallyOf(guests, byGuest)).toEqual({
      accepted: 1,
      maybe: 1,
      declined: 1,
      open: 2,
      failed: 1
    })
  })

  it('reminds only guests without an answer whose invitation went out', () => {
    expect(remindable(guests, byGuest)).toEqual(['o@x.example'])
  })

  it('counts whole days without an answer, from one day on', () => {
    const day = 24 * 60 * 60 * 1000
    expect(daysWithoutAnswer(0, day - 1)).toBeNull()
    expect(daysWithoutAnswer(0, 3 * day + 5)).toBe(3)
  })

  it('offers row actions only when sending is possible and the guest has not answered or was not reached', () => {
    const tracking: Tracking = {
      objectId: 1,
      delivery: byGuest,
      answers: new Map(),
      proposals: new Map(),
      waiting: false,
      canSend: true,
      saveFirst: false
    }
    expect(hasRowActions(guests[3], tracking)).toBe(true)
    expect(hasRowActions(guests[4], tracking)).toBe(true)
    expect(hasRowActions(guests[0], tracking)).toBe(false)
    expect(hasRowActions(guests[3], { ...tracking, canSend: false })).toBe(false)
  })
})
