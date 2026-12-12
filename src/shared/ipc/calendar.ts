import { z } from 'zod'
import {
  calendarAccountSummarySchema,
  calendarEditScopeSchema,
  calendarEventDetailSchema,
  calendarEventInputSchema,
  calendarEventPatchSchema,
  calendarInstanceSchema,
  calendarSummarySchema,
  discoveredCalendarSchema
} from '../calendar-types'
import {
  freeBusyInputSchema,
  freeBusyResultSchema,
  freeBusySelfInputSchema,
  schedulingInfoInputSchema,
  schedulingInfoSchema,
  busyIntervalSchema,
  declinedEventSchema,
  declinedRestoreInputSchema,
  invitationAnswerOutputSchema,
  invitationRespondInputSchema,
  invitationRespondOutputSchema,
  invitationViewSchema,
  proposeTimeInputSchema,
  remindGuestsInputSchema,
  sendAsInformationInputSchema
} from '../invitation-types'
import { eventSuggestionViewSchema } from '../event-suggestion-types'

// --- Calendar (phase 2.1) ------------------------------------------------------------
const calendarCredentialsSchema = z.object({
  /** Server URL, domain or mail address (discovery per RFC 6764) */
  serverInput: z.string().trim().min(1).max(500),
  username: z.string().trim().min(1).max(320),
  /** Empty allowed if the mail account's password is reused */
  password: z.string().max(1000).optional(),
  mailAccountId: z.number().int().optional(),
  reuseMailPassword: z.boolean().optional()
})

export const calendarInvokeContract = {
  // --- Calendar (CalDAV, phase 2.1) -----------------------------------------------
  'calendar:accounts:list': {
    input: z.void(),
    output: z.object({ accounts: z.array(calendarAccountSummarySchema) })
  },
  // Prefill from a mail account (username = address, server from the domain)
  'calendar:accounts:suggest': {
    input: z.object({ mailAccountId: z.number().int() }),
    output: z.object({
      username: z.string(),
      serverInput: z.string(),
      canReusePassword: z.boolean()
    })
  },
  // Who sends invitations for a calendar account: its server or Noctua by mail
  'calendar:accounts:setInvitationSender': {
    input: z.object({ accountId: z.number().int(), sender: z.enum(['server', 'noctua']) }),
    output: z.object({ ok: z.literal(true) })
  },
  // Check the connection and list calendars without saving anything
  'calendar:accounts:discover': {
    input: calendarCredentialsSchema,
    output: z.object({
      serverUrl: z.string(),
      autoSchedule: z.boolean(),
      calendars: z.array(discoveredCalendarSchema)
    })
  },
  'calendar:accounts:add': {
    input: calendarCredentialsSchema.extend({ name: z.string().trim().max(60) }),
    output: z.object({
      accountId: z.number(),
      calendarCount: z.number(),
      autoSchedule: z.boolean()
    })
  },
  // New password for a calendar account (needs-reauth): check first, then save
  'calendar:accounts:updatePassword': {
    input: z.object({ accountId: z.number().int(), password: z.string().min(1).max(1000) }),
    output: z.object({ ok: z.literal(true) })
  },
  'calendar:accounts:remove': {
    input: z.object({ accountId: z.number().int() }),
    output: z.object({ ok: z.literal(true) })
  },
  'calendar:accounts:test': {
    input: z.object({ accountId: z.number().int() }),
    output: z.object({ calendarCount: z.number(), autoSchedule: z.boolean() })
  },
  'calendar:list': {
    input: z.object({ accountId: z.number().int().optional() }),
    output: z.object({ calendars: z.array(calendarSummarySchema) })
  },
  'calendar:setVisible': {
    input: z.object({ calendarId: z.number().int(), visible: z.boolean() }),
    output: z.object({ ok: z.literal(true) })
  },
  'calendar:setColor': {
    input: z.object({
      calendarId: z.number().int(),
      color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .nullable()
    }),
    output: z.object({ ok: z.literal(true) })
  },
  'calendar:events:list': {
    input: z.object({
      rangeStart: z.number(),
      rangeEnd: z.number(),
      calendarIds: z.array(z.number().int()).max(200).optional(),
      /** IANA zone for all-day entries (default: system zone) */
      tz: z.string().max(100).optional()
    }),
    output: z.object({ events: z.array(calendarInstanceSchema) })
  },
  'calendar:events:get': {
    input: z.object({
      objectId: z.number().int(),
      recurrenceId: z.string().max(40).nullable().default(null)
    }),
    output: z.object({ event: calendarEventDetailSchema })
  },
  'calendar:events:create': {
    input: z.object({
      event: calendarEventInputSchema,
      /** Notify attendees (default: yes, if there are attendees and the user is the organizer) */
      notifyAttendees: z.boolean().optional(),
      /** Personal message for the guests of this one mail (not stored in the event) */
      message: z.string().max(2000).nullable().optional()
    }),
    output: z.object({ objectId: z.number() })
  },
  'calendar:events:update': {
    input: z.object({
      objectId: z.number().int(),
      scope: calendarEditScopeSchema,
      recurrenceId: z.string().max(40).nullable(),
      patch: calendarEventPatchSchema,
      /**
       * true: tell the guests; false: never. Left out: a new time is always sent,
       * other changes by the setting `calendar.guestUpdates`.
       */
      notifyAttendees: z.boolean().optional(),
      /** Personal message for the guests of this one mail (not stored in the event) */
      message: z.string().max(2000).nullable().optional()
    }),
    output: z.object({ objectId: z.number(), createdObjectId: z.number().nullable() })
  },
  'calendar:events:delete': {
    input: z.object({
      objectId: z.number().int(),
      scope: calendarEditScopeSchema,
      recurrenceId: z.string().max(40).nullable(),
      notifyAttendees: z.boolean().optional(),
      /** Personal message for the guests of this one mail (not stored in the event) */
      message: z.string().max(2000).nullable().optional()
    }),
    output: z.object({ ok: z.literal(true) })
  },
  // Invitation cards (iMIP) of a mail
  'calendar:invitations:get': {
    input: z.object({ messageId: z.number().int() }),
    output: z.object({ invitations: z.array(invitationViewSchema) })
  },
  // Event suggestions from mails (AI, 2.4): never created automatically
  'calendar:eventSuggestions:get': {
    input: z.object({ messageId: z.number().int() }),
    output: z.object({ suggestions: z.array(eventSuggestionViewSchema) })
  },
  'calendar:eventSuggestions:accept': {
    input: z.object({ id: z.number().int() }),
    output: z.object({ objectId: z.number().int() })
  },
  'calendar:eventSuggestions:dismiss': {
    input: z.object({ id: z.number().int() }),
    output: z.object({ ok: z.literal(true) })
  },
  // Editor takes over the suggestion (Edit…): counts as done
  'calendar:eventSuggestions:edit': {
    input: z.object({ id: z.number().int() }),
    output: z.object({ ok: z.literal(true) })
  },
  // RSVP: server scheduling (PARTSTAT PUT only) or iMIP REPLY via outbox
  'calendar:invitations:respond': {
    input: invitationRespondInputSchema,
    output: invitationRespondOutputSchema
  },
  // Apply cancellation: remove the event from the calendar
  'calendar:invitations:removeCancelled': {
    input: z.object({ invitationId: z.number().int() }),
    output: z.object({ ok: z.literal(true) })
  },
  // Answer with an undo window: held for ten seconds, then carried out
  'calendar:invitations:answer': {
    input: invitationRespondInputSchema,
    output: invitationAnswerOutputSchema
  },
  // Take a held answer back (nothing was changed or sent)
  'calendar:invitations:undo': {
    input: z.object({ invitationId: z.number().int() }),
    output: z.object({ ok: z.literal(true) })
  },
  // Carry a held answer out without waiting
  'calendar:invitations:sendNow': {
    input: z.object({ invitationId: z.number().int() }),
    output: z.object({ ok: z.literal(true) })
  },
  // Propose another time to the organizer (COUNTER), sent at once with the answer for now
  'calendar:invitations:propose': {
    input: proposeTimeInputSchema,
    output: z.object({ ok: z.literal(true) })
  },
  // "Schedule a meeting" from a mail thread: title, guests and calendar for a new event
  'calendar:meetingFromThread': {
    input: z.object({ threadKey: z.string().min(1).max(1000) }),
    output: z
      .object({
        summary: z.string(),
        attendees: z.array(z.object({ email: z.string(), name: z.string().nullable() })),
        calendarId: z.number().int().nullable()
      })
      .nullable()
  },
  // Organizer: the invitation again, marked as a reminder, to guests who have not answered
  'calendar:guests:remind': {
    input: remindGuestsInputSchema,
    output: z.object({ reminded: z.array(z.string()) })
  },
  // Organizer: the invitation as it stands again to one guest
  'calendar:guests:resend': {
    input: z.object({ objectId: z.number().int(), email: z.string().max(320) }),
    output: z.object({ ok: z.literal(true) })
  },
  // The event as information (PUBLISH) to people who are not guests
  'calendar:events:publish': {
    input: sendAsInformationInputSchema,
    output: z.object({ sent: z.array(z.string()) })
  },
  // Declined events: kept locally until 30 days after they ended
  'calendar:declined:list': {
    input: z.object({}),
    output: z.object({ events: z.array(declinedEventSchema) })
  },
  // Declined events as grid entries ("Show declined"): drawn only, never busy
  'calendar:declined:instances': {
    input: z.object({
      rangeStart: z.number(),
      rangeEnd: z.number(),
      tz: z.string().max(100).optional()
    }),
    output: z.object({ events: z.array(calendarInstanceSchema) })
  },
  // Held for the undo window like an answer; undo and restoreNow end it
  'calendar:declined:restore': {
    input: declinedRestoreInputSchema,
    output: invitationAnswerOutputSchema
  },
  'calendar:declined:undo': {
    input: z.object({ id: z.number().int() }),
    output: z.object({ ok: z.literal(true) })
  },
  'calendar:declined:restoreNow': {
    input: z.object({ id: z.number().int() }),
    output: z.object({ ok: z.literal(true) })
  },
  'calendar:declined:delete': {
    input: z.object({ id: z.number().int() }),
    output: z.object({ ok: z.literal(true) })
  },
  'calendar:declined:empty': {
    input: z.object({}),
    output: z.object({ ok: z.literal(true) })
  },
  // Free/busy of other attendees (scheduling outbox), "me" from own calendars
  'calendar:freebusy': {
    input: freeBusyInputSchema,
    output: z.object({ results: z.array(freeBusyResultSchema) })
  },
  // Meeting addresses a Join button may open, for a few events (agenda)
  'calendar:joinLinks': {
    input: z.object({
      events: z
        .array(z.object({ objectId: z.number().int(), recurrenceId: z.string().nullable() }))
        .max(20)
    }),
    output: z.object({ links: z.array(z.string().nullable()) })
  },
  // Own busy times from the local DB (e.g. for AI drafts)
  'calendar:freebusy:self': {
    input: freeBusySelfInputSchema,
    output: z.object({ busy: z.array(busyIntervalSchema) })
  },
  // Scheduling context for the editor (organizer?, own addresses, invitation for the event)
  'calendar:scheduling:info': {
    input: schedulingInfoInputSchema,
    output: schedulingInfoSchema
  },
  // Immediate sync (one account or all); lifts needs-reauth waiting times
  'calendar:refresh': {
    input: z.object({ accountId: z.number().int().optional() }),
    output: z.object({ ok: z.literal(true) })
  }
} as const
