import { z } from 'zod'
import { calendarAttendeeSchema, dateString } from './calendar-types'

/**
 * Invitations (iMIP/iTIP, phase 2.3): card data for the mail view, RSVP
 * and free/busy. The content comes from mails (untrusted) —
 * the description is plain text and truncated.
 */

export const invitationMethodSchema = z.enum([
  'REQUEST',
  'CANCEL',
  'REPLY',
  'COUNTER',
  'DECLINECOUNTER',
  'ADD',
  'REFRESH',
  'PUBLISH'
])
export type InvitationMethod = z.infer<typeof invitationMethodSchema>

export const rsvpPartstatSchema = z.enum(['ACCEPTED', 'TENTATIVE', 'DECLINED'])
export type RsvpPartstat = z.infer<typeof rsvpPartstatSchema>

export const invitationStateSchema = z.enum([
  'new',
  'responded',
  'removed',
  'reply-applied',
  'reply-ignored',
  'ignored',
  // A guest's proposal (COUNTER) the user, as organizer, accepted or turned down
  'counter-accepted',
  'counter-kept'
])

/** A time for one event: UTC instants. Proposals are made for events of hours only. */
const proposedTimeSchema = z.object({ startUtc: z.number(), endUtc: z.number() })

/** The time an event or a meeting of a series has. */
const eventTimeSchema = z.object({
  startUtc: z.number(),
  endUtc: z.number(),
  allDay: z.boolean()
})

export const invitationChangeFieldSchema = z.enum([
  'time',
  'repeat',
  'summary',
  'location',
  'description',
  'conference'
])
export type InvitationChangeField = z.infer<typeof invitationChangeFieldSchema>

export const invitationViewSchema = z.object({
  id: z.number(),
  messageId: z.number(),
  method: invitationMethodSchema,
  uid: z.string(),
  sequence: z.number(),
  summary: z.string().nullable(),
  location: z.string().nullable(),
  /** Plain text, truncated */
  description: z.string().nullable(),
  organizer: z.object({ email: z.string(), name: z.string().nullable() }).nullable(),
  /** Mail sender is not the organizer (hint in the card) */
  senderMismatch: z.boolean(),
  startUtc: z.number().nullable(),
  endUtc: z.number().nullable(),
  allDay: z.boolean(),
  startDay: dateString.nullable(),
  endDay: dateString.nullable(),
  tzid: z.string().nullable(),
  /**
   * false: the invitation gives a time without a usable zone (no TZID and not
   * UTC, or a TZID that is neither known nor defined in the invitation), so
   * startUtc/endUtc assume this computer's zone
   */
  timeZoneKnown: z.boolean(),
  rrule: z.string().nullable(),
  recurrenceId: z.string().nullable(),
  attendeeCount: z.number(),
  /** The first attendees (max. 20) */
  attendees: z.array(calendarAttendeeSchema).max(20),
  myAddress: z.string().nullable(),
  /** Which of the user's addresses answers (REQUEST only); see invite-identity.ts */
  answerAs: z
    .object({
      address: z.string().nullable(),
      invited: z.boolean(),
      through: z.string().nullable(),
      choices: z.array(z.string())
    })
    .nullable(),
  myPartstat: z.string().nullable(),
  state: invitationStateSchema,
  respondedPartstat: z.string().nullable(),
  /** A newer invitation/cancellation for the same event exists, or calendar has higher SEQUENCE */
  outdated: z.boolean(),
  /** Event in the user's calendar (by UID) */
  localEvent: z
    .object({
      objectId: z.number(),
      calendarId: z.number(),
      calendarName: z.string(),
      myPartstat: z.string().nullable(),
      recurrenceId: z.string().nullable()
    })
    .nullable(),
  /** Suggested target calendar for "Accept" */
  suggestedCalendarId: z.number().nullable(),
  /** Server handles the reply itself (auto-schedule, event is already there) */
  serverHandlesReply: z.boolean(),
  /** REPLY: who replied and how */
  reply: z
    .object({ email: z.string(), name: z.string().nullable(), partstat: z.string() })
    .nullable(),
  /**
   * Online meeting of the event. `provider` is the service's name when the
   * address is on a known meeting service (only then is there a Join button);
   * `fromText` tells that it was found in the place or notes, not in a field
   * made for it.
   */
  conference: z
    .object({ url: z.string(), provider: z.string().nullable(), fromText: z.boolean() })
    .nullable(),
  /** What this version changed against the one before it */
  changes: z.array(invitationChangeFieldSchema),
  /** The earlier values of what changed, for the struck-through old value */
  previous: z
    .object({
      summary: z.string().nullable(),
      location: z.string().nullable(),
      startUtc: z.number().nullable(),
      endUtc: z.number().nullable(),
      allDay: z.boolean()
    })
    .nullable(),
  /** The time or the repetition changed after the user answered: the answer is asked again */
  needsNewAnswer: z.boolean(),
  /** This update from the verified organizer is already in the calendar */
  autoApplied: z.boolean(),
  /** The user's hours around the event, for the day strip (timed events only) */
  day: z
    .object({
      startUtc: z.number(),
      endUtc: z.number(),
      events: z.array(
        z.object({
          summary: z.string(),
          startUtc: z.number(),
          endUtc: z.number(),
          clash: z.boolean()
        })
      )
    })
    .nullable(),
  /**
   * The user's days around an event that takes whole days (all day, or 24 h
   * and longer): one day, or the week(s) it lies in. `inEvent` marks the days
   * the event covers; null for an event of hours (see `day`).
   */
  week: z
    .object({
      days: z.array(
        z.object({
          day: dateString,
          inEvent: z.boolean(),
          count: z.number(),
          events: z.array(
            z.object({ summary: z.string(), startUtc: z.number(), allDay: z.boolean() })
          )
        })
      ),
      daysBeyond: z.number()
    })
    .nullable(),
  /** An answer inside its undo window: nothing is in the calendar or sent yet */
  pending: z
    .object({
      partstat: rsvpPartstatSchema,
      sendsAt: z.number(),
      /** The answer is for this one meeting of the series only */
      occurrence: z.string().nullable()
    })
    .nullable(),
  /** The held answer could not be carried out */
  answerError: z.string().nullable(),
  /** The reply mail did not reach the organizer */
  replyError: z
    .object({
      /** The mail server refused the reply; false: it could not be sent at all */
      rejected: z.boolean(),
      code: z.string().nullable(),
      reason: z.string().nullable()
    })
    .nullable(),
  /** The reply mail is still waiting to be sent */
  replyQueued: z.boolean(),
  respondedAt: z.number().nullable(),
  /** The last answer was given without telling the organizer */
  respondedSilent: z.boolean(),
  /** One meeting of a series whose series is not in the calendar */
  seriesMissing: z.boolean(),
  /** suggestedCalendarId is the calendar this account's last answer went into */
  calendarRemembered: z.boolean(),
  /** Entry in the Declined list, when the event is there */
  declinedId: z.number().nullable(),
  /** The next meeting of a series that is in the calendar, for "Only this one" */
  nextOccurrence: z
    .object({
      recurrenceId: z.string(),
      startUtc: z.number(),
      endUtc: z.number(),
      allDay: z.boolean(),
      startDay: dateString.nullable()
    })
    .nullable(),
  /** Coming meetings of the series answered differently from the series */
  occurrenceAnswers: z.array(
    z.object({ recurrenceId: z.string(), startUtc: z.number(), partstat: rsvpPartstatSchema })
  ),
  /**
   * COUNTER for an event the user organizes: what a guest proposes and what
   * became of it. untrusted: the mail does not come from that guest, or the
   * event is not the user's. outdated: the event changed since the proposal.
   */
  counter: z
    .object({
      status: z.enum(['open', 'outdated', 'accepted', 'kept', 'untrusted', 'series']),
      proposer: z.object({ email: z.string(), name: z.string().nullable() }),
      comment: z.string().nullable(),
      /** The event's time as it stands now */
      current: eventTimeSchema.nullable(),
      /** Guests who get the update when the new time is accepted */
      guestCount: z.number(),
      decidedAt: z.number().nullable()
    })
    .nullable(),
  /** REQUEST: the time the user proposed to the organizer, while no answer to it came */
  myProposal: proposedTimeSchema
    .extend({ at: z.number(), comment: z.string().nullable() })
    .nullable(),
  /** REQUEST: the user can propose another time (see invite-proposals.ts) */
  canPropose: z.boolean(),
  /**
   * DECLINECOUNTER: the organizer keeps the time. `trusted`: the mail comes
   * from the organizer of the event in the calendar. `invitationId`: the
   * newest invitation for the event, which the answer buttons answer.
   */
  kept: z
    .object({
      trusted: z.boolean(),
      comment: z.string().nullable(),
      invitationId: z.number().nullable(),
      myPartstat: z.string().nullable()
    })
    .nullable(),
  /** Mail with the newest version, when this one is out of date */
  newer: z
    .object({ messageId: z.number(), receivedAt: z.number().nullable(), threadKey: z.string() })
    .nullable()
})
export type InvitationView = z.infer<typeof invitationViewSchema>

/** A held answer (undo window). */
export const invitationAnswerOutputSchema = z.object({ sendsAt: z.number() })

/** An entry of the Declined list. */
export const declinedEventSchema = z.object({
  id: z.number(),
  uid: z.string(),
  recurrenceId: z.string().nullable(),
  summary: z.string().nullable(),
  organizer: z.object({ email: z.string(), name: z.string().nullable() }).nullable(),
  startUtc: z.number().nullable(),
  endUtc: z.number().nullable(),
  allDay: z.boolean(),
  startDay: dateString.nullable(),
  endDay: dateString.nullable(),
  repeats: z.boolean(),
  declinedAt: z.number(),
  /** When the entry is removed by itself; null for a series, which stays until deleted */
  removedAt: z.number().nullable(),
  /** A Restore inside its undo window: nothing has been put back or sent yet */
  pending: z
    .object({ partstat: z.enum(['ACCEPTED', 'TENTATIVE']).nullable(), sendsAt: z.number() })
    .nullable(),
  /** Why the last Restore could not be carried out */
  restoreError: z.string().nullable()
})
export type DeclinedEvent = z.infer<typeof declinedEventSchema>

export const declinedRestoreInputSchema = z.object({
  id: z.number().int(),
  /** The answer the organizer gets; null puts the event back without telling anyone */
  partstat: z.enum(['ACCEPTED', 'TENTATIVE']).nullable(),
  calendarId: z.number().int().optional()
})
export type DeclinedRestoreInput = z.infer<typeof declinedRestoreInputSchema>

export const invitationRespondInputSchema = z.object({
  invitationId: z.number().int(),
  partstat: rsvpPartstatSchema,
  comment: z.string().max(2000).optional(),
  /** Target calendar (only needed without an existing event) */
  calendarId: z.number().int().optional(),
  /** Answer without telling the organizer (not possible when the calendar server replies) */
  silent: z.boolean().optional(),
  /** Answer one meeting of a series only: its RECURRENCE-ID. The series must be in the calendar. */
  occurrence: z.string().max(40).optional(),
  /** "Answer as": one of the user's addresses the card offers (not when the server replies) */
  answerAs: z.string().max(320).optional()
})
export type InvitationRespondInput = z.infer<typeof invitationRespondInputSchema>

export const invitationRespondOutputSchema = z.object({
  /** server = only PARTSTAT updated on the server (server sends), imip = reply mail sent, local = local only */
  path: z.enum(['server', 'imip', 'local']),
  objectId: z.number().nullable(),
  mailQueued: z.boolean()
})

export const busyIntervalSchema = z.object({
  startUtc: z.number(),
  endUtc: z.number(),
  type: z.enum(['BUSY', 'BUSY-TENTATIVE', 'BUSY-UNAVAILABLE'])
})
export type BusyIntervalDto = z.infer<typeof busyIntervalSchema>

export const freeBusyInputSchema = z.object({
  accountId: z.number().int(),
  attendees: z.array(z.string().max(320)).min(1).max(50),
  rangeStart: z.number(),
  rangeEnd: z.number()
})

export const freeBusyResultSchema = z.object({
  email: z.string(),
  /** server = via scheduling outbox, local = own calendars, unavailable = no information */
  source: z.enum(['server', 'local', 'unavailable']),
  busy: z.array(busyIntervalSchema),
  error: z.string().nullable()
})
export type FreeBusyResult = z.infer<typeof freeBusyResultSchema>

export const freeBusySelfInputSchema = z.object({
  rangeStart: z.number(),
  rangeEnd: z.number(),
  calendarIds: z.array(z.number().int()).max(200).optional(),
  /** Event that doesn't count as busy (the one being edited) */
  excludeObjectId: z.number().int().optional()
})

/** How one guest of an event was reached (table cal_itip_delivery). */
export const guestDeliverySchema = z.object({
  email: z.string(),
  channel: z.enum(['mail', 'server']),
  state: z.enum(['queued', 'sent', 'delivered', 'rejected', 'failed', 'unknown']),
  /** SMTP code or SCHEDULE-STATUS, when the guest could not be reached */
  code: z.string().nullable(),
  reason: z.string().nullable(),
  at: z.number(),
  /** The last mail to this guest was the invitation sent again as a reminder, then */
  remindedAt: z.number().nullable()
})
export type GuestDelivery = z.infer<typeof guestDeliverySchema>

/** Scheduling context of the event editor: who am I, am I the organizer, is there an invitation. */
export const schedulingInfoInputSchema = z.object({
  calendarId: z.number().int(),
  objectId: z.number().int().optional()
})

export const schedulingInfoSchema = z.object({
  accountId: z.number().int(),
  /** The calendar server sends invitations for this account, not Noctua */
  autoSchedule: z.boolean(),
  /** Host name of the calendar server, for "your calendar server {host} sends" */
  serverHost: z.string(),
  /** How each guest was reached, for an event that was sent already */
  delivery: z.array(guestDeliverySchema),
  /** Invitations wait for the calendar to sync before they go out */
  sendWaiting: z.boolean(),
  /** What each guest answered with, from their last answer mail for the current version */
  answers: z.array(
    z.object({ email: z.string(), at: z.number().nullable(), comment: z.string().nullable() })
  ),
  /** Open proposals of guests for another time (COUNTER), one per guest */
  proposals: z.array(
    proposedTimeSchema.extend({
      email: z.string(),
      comment: z.string().nullable(),
      messageId: z.number(),
      threadKey: z.string()
    })
  ),
  /** Primary address of the calendar account (organizer of new events) */
  ownAddress: z.string().nullable(),
  /** All own addresses (lowercase) */
  myAddresses: z.array(z.string()),
  /** New event, no organizer, or organizer = me */
  organizerIsMe: z.boolean(),
  /** Invitation (iMIP) the event came from — for the RSVP buttons */
  invitation: z.object({ id: z.number().int(), myPartstat: z.string().nullable() }).nullable()
})
export type SchedulingInfo = z.infer<typeof schedulingInfoSchema>

/** Remind guests who have not answered (the invitation again, marked as a reminder). */
export const remindGuestsInputSchema = z.object({
  objectId: z.number().int(),
  /** Only these guests; left out: everyone who has not answered */
  emails: z.array(z.string().max(320)).max(200).optional(),
  message: z.string().max(2000).nullable().optional()
})

/** Send the event as information (METHOD:PUBLISH) to people who are not guests. */
export const sendAsInformationInputSchema = z.object({
  objectId: z.number().int(),
  to: z.array(z.string().max(320)).min(1).max(50),
  message: z.string().max(2000).nullable().optional()
})

/** Propose another time to the organizer (METHOD:COUNTER), with the answer for now. */
export const proposeTimeInputSchema = z.object({
  invitationId: z.number().int(),
  proposed: proposedTimeSchema,
  comment: z.string().max(2000).optional(),
  /** The answer for the time as it stands, until the organizer decides */
  partstat: rsvpPartstatSchema,
  /** "Answer as" chosen on the card: answer and proposal go out with this address */
  answerAs: z.string().max(320).optional(),
  /** Calendar chosen on the card (only needed without an existing event) */
  calendarId: z.number().int().optional()
})
export type ProposeTimeInput = z.infer<typeof proposeTimeInputSchema>
