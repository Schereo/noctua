import ICAL from 'ical.js'
import { UserError } from '@shared/errors'
import { makeTimeProp } from './edit'
import { parseCalendar, parseWallIso, serializeCalendar, utcTime, vtimezonesOf } from './ics'
import {
  mailto,
  newCalendar,
  pickComponent,
  portableTimeProp,
  sendRoot,
  stripForSending
} from './itip'

/**
 * The scheduling messages of the organizer tools (RFC 5546): a guest's
 * proposal for another time (COUNTER, §3.2.7), the organizer's refusal of it
 * (DECLINECOUNTER, §3.2.8) and an event sent for information (PUBLISH,
 * §3.2.1). A reminder is no method of its own: it is the REQUEST sent again
 * (itip.ts buildRequestIcs) with the same SEQUENCE and a new DTSTAMP.
 */

const MAX_COMMENT = 2000

/** The time a guest proposes: UTC instants, or whole days (end day exclusive). */
export type ProposedTime =
  | { allDay: false; startUtc: number; endUtc: number }
  | { allDay: true; startDay: string; endDay: string }

export interface CounterOptions {
  attendeeEmail: string
  attendeeName: string | null
  proposed: ProposedTime
  comment?: string | null
  now: number
  /** The proposal is for this one meeting of a series */
  recurrenceId?: string | null
  /** The address the mail goes out from, when it is not the ATTENDEE's (SENT-BY) */
  sentBy?: string | null
}

function utcProp(name: string, ms: number): ICAL.Property {
  const d = new Date(ms)
  return makeTimeProp(
    name,
    false,
    {
      y: d.getUTCFullYear(),
      m: d.getUTCMonth() + 1,
      d: d.getUTCDate(),
      h: d.getUTCHours(),
      mi: d.getUTCMinutes(),
      s: d.getUTCSeconds()
    },
    'UTC'
  )
}

function addComment(ev: ICAL.Component, comment: string | null | undefined): void {
  const text = comment?.trim()
  if (text) ev.addPropertyWithValue('comment', text.slice(0, MAX_COMMENT))
}

function copyOrganizer(from: ICAL.Component, to: ICAL.Component): void {
  const src = from.getFirstProperty('organizer')
  if (!src) return
  const org = new ICAL.Property('organizer')
  org.setValue(String(src.getFirstValue()))
  const cn = src.getParameter('cn')
  if (typeof cn === 'string' && cn) org.setParameter('cn', cn)
  to.addProperty(org)
}

function sequenceOf(comp: ICAL.Component): number {
  const seq = Number(comp.getFirstPropertyValue('sequence') ?? 0)
  return Number.isFinite(seq) && seq >= 0 ? Math.floor(seq) : 0
}

/**
 * METHOD:COUNTER from the invitation: the event as the guest would like it.
 * UID, SEQUENCE and ORGANIZER are the invitation's; DTSTART and DTEND are the
 * proposed time (UTC, so no VTIMEZONE is needed); the one ATTENDEE is the
 * guest. A series can only be countered one meeting at a time
 * (`recurrenceId`): a new time for every meeting would need a new rule, which
 * is the organizer's to write.
 */
export function buildCounterIcs(sourceIcs: string, opts: CounterOptions): string {
  const src = parseCalendar(sourceIcs)
  const vtz = vtimezonesOf(src)
  const comp = pickComponent(src, opts.recurrenceId ?? null)
  if (!comp) throw new UserError('Kein VEVENT in der Einladung', 'The invitation contains no event')
  const repeats = comp.hasProperty('rrule') || comp.hasProperty('rdate')
  if (repeats && !opts.recurrenceId)
    throw new UserError(
      'Für eine Serie lässt sich nur ein einzelner Termin neu vorschlagen',
      'For a series, a new time can only be proposed for one meeting'
    )
  const p = opts.proposed
  if (p.allDay ? !(p.endDay > p.startDay) : !(p.endUtc > p.startUtc))
    throw new UserError('Das Ende liegt nicht nach dem Beginn', 'The end is not after the start')

  const root = newCalendar('COUNTER')
  const ev = new ICAL.Component('vevent')
  ev.addPropertyWithValue('uid', String(comp.getFirstPropertyValue('uid')))
  ev.addPropertyWithValue('dtstamp', utcTime(opts.now))
  ev.addPropertyWithValue('sequence', sequenceOf(comp))
  copyOrganizer(comp, ev)
  const att = new ICAL.Property('attendee')
  att.setValue(mailto(opts.attendeeEmail))
  if (opts.attendeeName) att.setParameter('cn', opts.attendeeName)
  if (opts.sentBy && opts.sentBy.toLowerCase() !== opts.attendeeEmail.toLowerCase())
    att.setParameter('sent-by', mailto(opts.sentBy))
  ev.addProperty(att)
  for (const name of ['summary', 'location'] as const) {
    const value = comp.getFirstPropertyValue(name)
    if (typeof value === 'string' && value) ev.addPropertyWithValue(name, value)
  }
  if (p.allDay) {
    ev.addProperty(makeTimeProp('dtstart', true, parseWallIso(p.startDay), null))
    ev.addProperty(makeTimeProp('dtend', true, parseWallIso(p.endDay), null))
  } else {
    ev.addProperty(utcProp('dtstart', p.startUtc))
    ev.addProperty(utcProp('dtend', p.endUtc))
  }
  // The meeting of a series the proposal is about: the source's own RECURRENCE-ID,
  // or the occurrence's original start when the series has no exception for it yet
  if (opts.recurrenceId) {
    const own = portableTimeProp('recurrence-id', comp.getFirstProperty('recurrence-id'), vtz)
    if (own) ev.addProperty(own)
    else if (/^\d{4}-\d{2}-\d{2}$/.test(opts.recurrenceId))
      ev.addProperty(makeTimeProp('recurrence-id', true, parseWallIso(opts.recurrenceId), null))
    else ev.addProperty(utcProp('recurrence-id', Date.parse(opts.recurrenceId)))
  }
  addComment(ev, opts.comment)
  root.addSubcomponent(ev)
  return serializeCalendar(root)
}

/**
 * METHOD:DECLINECOUNTER for a received COUNTER: UID, SEQUENCE, ORGANIZER,
 * RECURRENCE-ID and the proposing ATTENDEE are the counter's own, so the
 * guest's program can match it to the proposal.
 */
export function buildDeclineCounterIcs(
  counterIcs: string,
  opts: { now: number; comment?: string | null }
): string {
  const src = parseCalendar(counterIcs)
  const vtz = vtimezonesOf(src)
  const comp = pickComponent(src, null)
  if (!comp) throw new UserError('Kein VEVENT im Vorschlag', 'The proposal contains no event')
  const root = newCalendar('DECLINECOUNTER')
  const ev = new ICAL.Component('vevent')
  ev.addPropertyWithValue('uid', String(comp.getFirstPropertyValue('uid')))
  ev.addPropertyWithValue('dtstamp', utcTime(opts.now))
  ev.addPropertyWithValue('sequence', sequenceOf(comp))
  copyOrganizer(comp, ev)
  for (const src of comp.getAllProperties('attendee')) {
    const att = new ICAL.Property('attendee')
    att.setValue(String(src.getFirstValue()))
    const cn = src.getParameter('cn')
    if (typeof cn === 'string' && cn) att.setParameter('cn', cn)
    ev.addProperty(att)
  }
  const rid = portableTimeProp('recurrence-id', comp.getFirstProperty('recurrence-id'), vtz)
  if (rid) ev.addProperty(rid)
  const summary = comp.getFirstPropertyValue('summary')
  if (typeof summary === 'string' && summary) ev.addPropertyWithValue('summary', summary)
  addComment(ev, opts.comment)
  root.addSubcomponent(ev)
  return serializeCalendar(root)
}

/**
 * METHOD:PUBLISH from the stored event: the event as it is, for people who
 * are not guests. A published event names no ATTENDEE (RFC 5546 §3.2.1), so
 * the guest list does not travel with it; alarms and server instructions are
 * dropped as for any message.
 */
export function buildPublishIcs(storedIcs: string, now: number, comment?: string | null): string {
  const root = sendRoot(storedIcs, 'PUBLISH')
  for (const ev of root.getAllSubcomponents('vevent')) {
    stripForSending(ev, comment)
    ev.removeAllProperties('attendee')
    ev.updatePropertyWithValue('dtstamp', utcTime(now))
  }
  return serializeCalendar(root)
}
