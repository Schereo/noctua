import ICAL from 'ical.js'
import type { CalendarAttendee } from '@shared/calendar-types'
import { makeTimeProp, updateIcs, defaultEditContext, type EditContext } from './edit'
import {
  cloneComp,
  eventTimes,
  mailtoAddress,
  parseCalendar,
  PRODID,
  readAttendees,
  readTime,
  recurrenceIdOf,
  removeExdate,
  serializeCalendar,
  splitComponents,
  utcTime,
  vtimezonesOf,
  wallToDateString
} from './ics'
import { UserError } from '@shared/errors'

export type ParsedIcs = string | ICAL.Component

function resolveRoot(ics: ParsedIcs): ICAL.Component {
  return typeof ics === 'string' ? parseCalendar(ics) : ics
}

/**
 * iTIP/iMIP (RFC 5546/6047): parse incoming invitations, create replies
 * (REPLY) and organizer messages (REQUEST/CANCEL), read
 * free/busy. Pure functions without DB/network. Incoming data is not
 * trusted: sizes are limited, text stays plain text.
 */

export const MAX_ICS_BYTES = 256 * 1024
const MAX_ATTENDEES = 500
const MAX_SUMMARY = 1000
const MAX_LOCATION = 1000
const MAX_DESCRIPTION = 5000

export type ItipMethod =
  'REQUEST' | 'CANCEL' | 'REPLY' | 'COUNTER' | 'DECLINECOUNTER' | 'ADD' | 'REFRESH' | 'PUBLISH'

const KNOWN_METHODS = new Set<string>([
  'REQUEST',
  'CANCEL',
  'REPLY',
  'COUNTER',
  'DECLINECOUNTER',
  'ADD',
  'REFRESH',
  'PUBLISH'
])

export type Partstat = 'ACCEPTED' | 'TENTATIVE' | 'DECLINED'

export interface ItipMessage {
  method: ItipMethod
  uid: string
  sequence: number
  /** DTSTAMP (UTC ms) */
  dtstamp: number | null
  organizer: { email: string; name: string | null } | null
  summary: string | null
  location: string | null
  /** Plain text, truncated */
  description: string | null
  startUtc: number | null
  endUtc: number | null
  allDay: boolean
  startDay: string | null
  endDay: string | null
  tzid: string | null
  rrule: string | null
  /** Canonical occurrence ID (see ics.ts), null = whole series / single event */
  recurrenceId: string | null
  status: string | null
  attendees: CalendarAttendee[]
  /** Raw ICS (limited) */
  ics: string
}

function str(comp: ICAL.Component, name: string, max: number): string | null {
  const v = comp.getFirstPropertyValue(name)
  if (typeof v !== 'string') return null
  const t = v.replaceAll(String.fromCharCode(0), '').trim()
  return t === '' ? null : t.slice(0, max)
}

/** For single edits use the matching exception. Before its first edit the master supplies the details. */
export function pickComponent(
  root: ICAL.Component,
  recurrenceId: string | null = null
): ICAL.Component | null {
  const { master, overrides } = splitComponents(root, 'vevent')
  if (recurrenceId) {
    const zones = vtimezonesOf(root)
    const match = overrides.find((ev) => ridKey(ev, zones) === recurrenceId)
    if (match) return match
  }
  return master ?? overrides[0] ?? null
}

function icsTimeMs(
  prop: ICAL.Property | null,
  vtz: ReturnType<typeof vtimezonesOf>
): number | null {
  const info = readTime(prop, vtz)
  return info ? info.utcMs : null
}

export type ItipSummaryFields = Omit<ItipMessage, 'ics'>

export function extractItipFields(
  ics: ParsedIcs,
  methodHint?: string | null,
  recurrenceId: string | null = null
): ItipSummaryFields | null {
  let root: ICAL.Component
  try {
    root = resolveRoot(ics)
  } catch {
    return null
  }
  try {
    const comp = pickComponent(root, recurrenceId)
    if (!comp) return null
    const uid = str(comp, 'uid', 500)
    if (!uid) return null
    const rawMethod = String(root.getFirstPropertyValue('method') ?? methodHint ?? '')
      .trim()
      .toUpperCase()
    if (!KNOWN_METHODS.has(rawMethod)) return null
    const vtz = vtimezonesOf(root)
    const times = eventTimes(comp, vtz)
    const dtstampProp = comp.getFirstProperty('dtstamp')
    const orgProp = comp.getFirstProperty('organizer')
    const orgEmail = orgProp ? mailtoAddress(orgProp.getFirstValue()) : null
    const cn = orgProp?.getParameter('cn')
    const seq = Number(comp.getFirstPropertyValue('sequence') ?? 0)
    const ridProp = comp.getFirstProperty('recurrence-id')
    const rid = ridProp ? readTime(ridProp, vtz) : null
    const rrule = comp.getFirstPropertyValue('rrule')
    return {
      method: rawMethod as ItipMethod,
      uid,
      sequence: Number.isFinite(seq) && seq >= 0 ? Math.floor(seq) : 0,
      dtstamp: icsTimeMs(dtstampProp, vtz),
      organizer: orgEmail
        ? { email: orgEmail, name: typeof cn === 'string' && cn !== '' ? cn.slice(0, 200) : null }
        : null,
      summary: str(comp, 'summary', MAX_SUMMARY),
      location: str(comp, 'location', MAX_LOCATION),
      description: str(comp, 'description', MAX_DESCRIPTION),
      startUtc: times?.start.utcMs ?? null,
      endUtc: times?.endUtc ?? null,
      allDay: times?.start.allDay ?? false,
      startDay: times?.start.allDay ? wallToDateString(times.start.wall) : null,
      endDay: times?.endDay ?? null,
      tzid: times?.start.tzid ?? null,
      rrule: rrule instanceof ICAL.Recur ? rrule.toString().slice(0, 500) : null,
      recurrenceId: rid ? recurrenceIdOf(rid) : null,
      status: str(comp, 'status', 30)?.toUpperCase() ?? null,
      attendees: readAttendees(comp).slice(0, MAX_ATTENDEES)
    }
  } catch {
    return null
  }
}

/**
 * Parses an iTIP object. `methodHint` = method parameter of the MIME part (only a
 * fallback if the ICS itself carries no METHOD). null if unusable
 * (no VEVENT, no UID, too large, broken).
 */
export function parseItip(text: string, methodHint?: string | null): ItipMessage | null {
  if (text.length > MAX_ICS_BYTES) return null
  const fields = extractItipFields(text, methodHint)
  return fields ? { ...fields, ics: text } : null
}

/** Positive if `a` is newer than `b` (higher SEQUENCE, on a tie the later DTSTAMP). */
export function compareRevision(
  a: { sequence: number; dtstamp: number | null },
  b: { sequence: number; dtstamp: number | null }
): number {
  if (a.sequence !== b.sequence) return a.sequence - b.sequence
  return (a.dtstamp ?? 0) - (b.dtstamp ?? 0)
}

/** The user's ATTENDEE object (first matching address), otherwise undefined. */
export function findMyAttendee(
  attendees: readonly CalendarAttendee[],
  myAddresses: ReadonlySet<string>
): CalendarAttendee | undefined {
  return attendees.find((a) => myAddresses.has(a.email.toLowerCase()))
}

// --- Small ICS building blocks -----------------------------------------------------------

export function newCalendar(method: string | null): ICAL.Component {
  const root = new ICAL.Component(['vcalendar', [], []])
  root.addPropertyWithValue('version', '2.0')
  root.addPropertyWithValue('prodid', PRODID)
  if (method) root.addPropertyWithValue('method', method)
  return root
}

export function mailto(email: string): string {
  return `mailto:${email}`
}

/** Time value of a source component as a UTC/date property (no VTIMEZONE needed). */
export function portableTimeProp(
  name: string,
  src: ICAL.Property | null,
  vtz: ReturnType<typeof vtimezonesOf>
): ICAL.Property | null {
  const info = readTime(src, vtz)
  if (!info) return null
  if (info.allDay) return makeTimeProp(name, true, info.wall, null)
  const d = new Date(info.utcMs)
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

// --- REPLY (attendee → organizer) ---------------------------------------------------------------

export interface ReplyOptions {
  attendeeEmail: string
  attendeeName: string | null
  partstat: Partstat
  comment?: string | null
  now: number
  /** Answer for this one meeting: the source's exception with this RECURRENCE-ID is used */
  recurrenceId?: string | null
  /** The address the mail goes out from, when it is not the ATTENDEE's (SENT-BY) */
  sentBy?: string | null
}

/**
 * METHOD:REPLY per RFC 5546 §3.2.3: exactly ONE ATTENDEE (the user) with the
 * new PARTSTAT, ORGANIZER, UID, DTSTAMP, SEQUENCE of the invitation and — for
 * a single invitation to one occurrence — RECURRENCE-ID. Times go out in
 * UTC so that no VTIMEZONE has to be sent along.
 */
export function buildReplyIcs(sourceIcs: string, opts: ReplyOptions): string {
  const src = parseCalendar(sourceIcs)
  const vtz = vtimezonesOf(src)
  const comp = pickComponent(src, opts.recurrenceId ?? null)
  if (!comp) throw new UserError('Kein VEVENT in der Einladung', 'The invitation contains no event')
  const root = newCalendar('REPLY')
  const ev = new ICAL.Component('vevent')
  ev.addPropertyWithValue('uid', String(comp.getFirstPropertyValue('uid')))
  ev.addPropertyWithValue('dtstamp', utcTime(opts.now))
  const seq = Number(comp.getFirstPropertyValue('sequence') ?? 0)
  ev.addPropertyWithValue('sequence', Number.isFinite(seq) ? seq : 0)
  const srcOrg = comp.getFirstProperty('organizer')
  if (srcOrg) {
    const org = new ICAL.Property('organizer')
    org.setValue(String(srcOrg.getFirstValue()))
    const cn = srcOrg.getParameter('cn')
    if (typeof cn === 'string' && cn) org.setParameter('cn', cn)
    ev.addProperty(org)
  }
  const att = new ICAL.Property('attendee')
  att.setValue(mailto(opts.attendeeEmail))
  if (opts.attendeeName) att.setParameter('cn', opts.attendeeName)
  att.setParameter('partstat', opts.partstat)
  if (opts.sentBy && opts.sentBy.toLowerCase() !== opts.attendeeEmail.toLowerCase())
    att.setParameter('sent-by', mailto(opts.sentBy))
  ev.addProperty(att)
  const summary = comp.getFirstPropertyValue('summary')
  if (typeof summary === 'string' && summary) ev.addPropertyWithValue('summary', summary)
  for (const name of ['dtstart', 'dtend', 'recurrence-id'] as const) {
    const prop = portableTimeProp(name, comp.getFirstProperty(name), vtz)
    if (prop) ev.addProperty(prop)
  }
  const comment = opts.comment?.trim()
  if (comment) ev.addPropertyWithValue('comment', comment.slice(0, 2000))
  root.addSubcomponent(ev)
  return serializeCalendar(root)
}

// --- Copy for the own calendar -------------------------------------------------------------------------------

export interface StoredCopyOptions {
  myAddresses: ReadonlySet<string>
  /**
   * If set: the user's PARTSTAT (otherwise unchanged). NEEDS-ACTION marks an
   * event whose time the organizer changed: the earlier answer no longer holds.
   */
  partstat?: Partstat | 'NEEDS-ACTION'
  /**
   * SCHEDULE-AGENT=CLIENT on the ORGANIZER (RFC 6638 §7.1): the client sends the
   * reply itself, the server must not send it as well (double sending).
   */
  scheduleAgentClient: boolean
}

function organizerParamsClient(comp: ICAL.Component): void {
  const org = comp.getFirstProperty('organizer')
  if (org) org.setParameter('schedule-agent', 'CLIENT')
}

function setMyPartstat(
  comp: ICAL.Component,
  addresses: ReadonlySet<string>,
  partstat: Partstat | 'NEEDS-ACTION'
): boolean {
  let changed = false
  for (const prop of comp.getAllProperties('attendee')) {
    const email = mailtoAddress(prop.getFirstValue())
    if (!email || !addresses.has(email)) continue
    const cur = String(prop.getParameter('partstat') ?? '').toUpperCase()
    if (cur !== partstat) changed = true
    prop.setParameter('partstat', partstat)
    // Reply has been given: no further RSVP request
    if (partstat !== 'NEEDS-ACTION') prop.removeParameter('rsvp')
    if (prop.getParameter('schedule-status')) prop.removeParameter('schedule-status')
  }
  return changed
}

/**
 * Converts a received invitation ICS into a calendar resource:
 * METHOD, VALARM and ATTACH are dropped (untrusted), only VEVENT/VTIMEZONE remain.
 */
export function buildStoredCopy(sourceIcs: string, opts: StoredCopyOptions): string {
  const root = parseCalendar(sourceIcs)
  root.removeAllProperties('method')
  for (const sub of root.getAllSubcomponents()) {
    if (sub.name !== 'vevent' && sub.name !== 'vtimezone') root.removeSubcomponent(sub)
  }
  if (root.getAllSubcomponents('vevent').length === 0) throw new Error('Kein VEVENT')
  for (const ev of root.getAllSubcomponents('vevent')) {
    for (const alarm of ev.getAllSubcomponents('valarm')) ev.removeSubcomponent(alarm)
    ev.removeAllProperties('attach')
    if (opts.scheduleAgentClient) organizerParamsClient(ev)
    if (opts.partstat) setMyPartstat(ev, opts.myAddresses, opts.partstat)
  }
  if (!root.getFirstPropertyValue('prodid')) root.addPropertyWithValue('prodid', PRODID)
  return serializeCalendar(root)
}

export function ridKey(comp: ICAL.Component, vtz: ReturnType<typeof vtimezonesOf>): string {
  const rid = readTime(comp.getFirstProperty('recurrence-id'), vtz)
  return rid ? recurrenceIdOf(rid) : ''
}

/**
 * Merges an (already sanitized) invitation with an existing resource:
 * if it contains the master, it replaces the resource; if it contains only
 * exceptions (invitation to individual occurrences), these are inserted.
 */
export function mergeInvitation(existingIcs: string | null, incomingIcs: string): string {
  if (!existingIcs) return incomingIcs
  const incoming = parseCalendar(incomingIcs)
  const { master } = splitComponents(incoming, 'vevent')
  const target = parseCalendar(existingIcs)
  const tVtz = vtimezonesOf(target)
  const iVtz = vtimezonesOf(incoming)
  // buildStoredCopy strips untrusted alarms. Keep the user's own reminders
  // on the corresponding master or exception, including after a new RSVP.
  const alarms = new Map(
    target
      .getAllSubcomponents('vevent')
      .map((ev) => [ridKey(ev, tVtz), ev.getAllSubcomponents('valarm')])
  )
  for (const ev of incoming.getAllSubcomponents('vevent')) {
    for (const alarm of alarms.get(ridKey(ev, iVtz)) ?? []) ev.addSubcomponent(cloneComp(alarm))
  }
  if (master) return serializeCalendar(incoming)
  for (const [tzid, vtz] of iVtz) {
    if (!tVtz.has(tzid)) target.addSubcomponent(cloneComp(vtz))
  }
  for (const ov of incoming.getAllSubcomponents('vevent')) {
    const key = ridKey(ov, iVtz)
    for (const old of target.getAllSubcomponents('vevent')) {
      if (ridKey(old, vtimezonesOf(target)) === key) target.removeSubcomponent(old)
    }
    target.addSubcomponent(cloneComp(ov))
    // The occurrence takes place (again): it may have been removed by a decline
    const targetMaster = splitComponents(target, 'vevent').master
    if (targetMaster && key) removeExdate(targetMaster, vtimezonesOf(target), key)
  }
  return serializeCalendar(target)
}

// --- Change PARTSTAT in an existing resource ----------------------------------------------------------

export interface PartstatResult {
  ics: string
  /** ATTENDEE occurs in the resource (or the occurrence) */
  matched: boolean
  /** Value actually changed */
  changed: boolean
}

/**
 * Sets the PARTSTAT of the ATTENDEE entries with one of the addresses. Without
 * `recurrenceId` for all components (master + exceptions), with `recurrenceId`
 * only for this occurrence (the exception is created if needed). Other
 * parameters of the ATTENDEE line are preserved.
 */
export function setAttendeePartstat(
  ics: string,
  addresses: ReadonlySet<string>,
  partstat: string,
  recurrenceId: string | null,
  ctx: EditContext = defaultEditContext()
): PartstatResult {
  const root = parseCalendar(ics)
  const vtz = vtimezonesOf(root)
  const events = root.getAllSubcomponents('vevent')
  const has = (c: ICAL.Component): boolean =>
    c
      .getAllProperties('attendee')
      .some((p) => addresses.has(mailtoAddress(p.getFirstValue()) ?? ''))
  const apply = (c: ICAL.Component): boolean => {
    let changed = false
    for (const prop of c.getAllProperties('attendee')) {
      const email = mailtoAddress(prop.getFirstValue())
      if (!email || !addresses.has(email)) continue
      if (String(prop.getParameter('partstat') ?? '').toUpperCase() !== partstat) changed = true
      prop.setParameter('partstat', partstat)
      prop.removeParameter('rsvp')
    }
    return changed
  }

  if (recurrenceId === null) {
    const targets = events.filter(has)
    if (targets.length === 0) return { ics, matched: false, changed: false }
    let changed = false
    for (const c of targets) changed = apply(c) || changed
    return changed
      ? { ics: serializeCalendar(root), matched: true, changed }
      : { ics, matched: true, changed: false }
  }

  const override = events.find(
    (c) => c.hasProperty('recurrence-id') && ridKey(c, vtz) === recurrenceId
  )
  if (override) {
    if (!has(override)) return { ics, matched: false, changed: false }
    const changed = apply(override)
    return changed
      ? { ics: serializeCalendar(root), matched: true, changed }
      : { ics, matched: true, changed: false }
  }
  const { master } = splitComponents(root, 'vevent')
  if (!master || !has(master)) return { ics, matched: false, changed: false }
  // No exception yet: create it via the standard editor (this scope)
  const attendees = readAttendees(master).map((a) =>
    addresses.has(a.email.toLowerCase()) ? { ...a, partstat, rsvp: false } : a
  )
  const result = updateIcs(ics, { scope: 'this', recurrenceId, patch: { attendees } }, ctx)
  // A guest's answer is not a new revision: the new exception carries the organizer's
  // SEQUENCE, so the reply built from it counts with the organizer (RFC 5546 §2.1.4)
  const out = parseCalendar(result.ics)
  const outZones = vtimezonesOf(out)
  const created = out
    .getAllSubcomponents('vevent')
    .find((c) => c.hasProperty('recurrence-id') && ridKey(c, outZones) === recurrenceId)
  if (created) {
    const seq = Number(master.getFirstPropertyValue('sequence') ?? 0)
    created.updatePropertyWithValue('sequence', Number.isFinite(seq) ? seq : 0)
  }
  return { ics: serializeCalendar(out), matched: true, changed: true }
}

// --- Organizer: REQUEST / CANCEL ------------------------------------------------------------------------------

/** Parameters that are instructions to the organizer's own server (RFC 6638 §7), not for guests. */
const SERVER_ONLY_PARAMS = ['schedule-agent', 'schedule-status', 'schedule-force-send']

export function stripForSending(ev: ICAL.Component, comment?: string | null): void {
  for (const alarm of ev.getAllSubcomponents('valarm')) ev.removeSubcomponent(alarm)
  for (const name of ['attendee', 'organizer']) {
    for (const p of ev.getAllProperties(name)) {
      for (const param of SERVER_ONLY_PARAMS) p.removeParameter(param)
    }
  }
  // The organizer's words for this one message (RFC 5546 §3.2.2: COMMENT is allowed on a REQUEST)
  ev.removeAllProperties('comment')
  const text = comment?.trim()
  if (text) ev.addPropertyWithValue('comment', text.slice(0, MAX_DESCRIPTION))
}

export function sendRoot(storedIcs: ParsedIcs, method: string): ICAL.Component {
  const root =
    typeof storedIcs === 'string'
      ? parseCalendar(storedIcs)
      : new ICAL.Component(storedIcs.toJSON())
  root.removeAllProperties('method')
  root.addPropertyWithValue('method', method)
  for (const sub of root.getAllSubcomponents()) {
    if (sub.name !== 'vevent' && sub.name !== 'vtimezone') root.removeSubcomponent(sub)
  }
  return root
}

/** METHOD:REQUEST from the stored resource (the organizer's alarms stay private). */
export function buildRequestIcs(
  storedIcs: ParsedIcs,
  now: number,
  comment?: string | null
): string {
  const root = sendRoot(storedIcs, 'REQUEST')
  for (const ev of root.getAllSubcomponents('vevent')) {
    stripForSending(ev, comment)
    ev.updatePropertyWithValue('dtstamp', utcTime(now))
  }
  return serializeCalendar(root)
}

/**
 * METHOD:CANCEL for the whole resource. `only` restricts the ATTENDEE list
 * (removed attendees). SEQUENCE is incremented relative to the last state
 * (RFC 5546 §3.2.5).
 */
export function buildCancelIcs(
  storedIcs: ParsedIcs,
  now: number,
  only?: ReadonlySet<string>,
  comment?: string | null
): string {
  const root = sendRoot(storedIcs, 'CANCEL')
  for (const ev of root.getAllSubcomponents('vevent')) {
    stripForSending(ev, comment)
    ev.updatePropertyWithValue('status', 'CANCELLED')
    ev.updatePropertyWithValue('dtstamp', utcTime(now))
    const seq = Number(ev.getFirstPropertyValue('sequence') ?? 0)
    ev.updatePropertyWithValue('sequence', (Number.isFinite(seq) ? seq : 0) + 1)
    if (only) {
      for (const p of ev.getAllProperties('attendee')) {
        if (!only.has(mailtoAddress(p.getFirstValue()) ?? '')) ev.removeProperty(p)
      }
    }
  }
  return serializeCalendar(root)
}

/** CANCEL for a single occurrence (or this and all following). */
export function buildOccurrenceCancelIcs(
  storedIcs: ParsedIcs,
  recurrenceId: string,
  range: 'this' | 'following',
  now: number,
  comment?: string | null
): string {
  const src = resolveRoot(storedIcs)
  const vtz = vtimezonesOf(src)
  const { master } = splitComponents(src, 'vevent')
  const base = master ?? pickComponent(src)
  if (!base) throw new Error('Kein VEVENT')
  const root = newCalendar('CANCEL')
  const ev = new ICAL.Component('vevent')
  ev.addPropertyWithValue('uid', String(base.getFirstPropertyValue('uid')))
  ev.addPropertyWithValue('dtstamp', utcTime(now))
  const seq = Number(base.getFirstPropertyValue('sequence') ?? 0)
  ev.addPropertyWithValue('sequence', (Number.isFinite(seq) ? seq : 0) + 1)
  ev.addPropertyWithValue('status', 'CANCELLED')
  const summary = base.getFirstPropertyValue('summary')
  if (typeof summary === 'string') ev.addPropertyWithValue('summary', summary)
  for (const name of ['organizer', 'attendee'] as const) {
    for (const p of base.getAllProperties(name)) ev.addProperty(new ICAL.Property(p.toJSON()))
  }
  stripForSending(ev, comment)
  const allDay = /^\d{4}-\d{2}-\d{2}$/.test(recurrenceId)
  const ridProp = allDay
    ? makeTimeProp(
        'recurrence-id',
        true,
        {
          y: Number(recurrenceId.slice(0, 4)),
          m: Number(recurrenceId.slice(5, 7)),
          d: Number(recurrenceId.slice(8, 10)),
          h: 0,
          mi: 0,
          s: 0
        },
        null
      )
    : (() => {
        const d = new Date(recurrenceId)
        return makeTimeProp(
          'recurrence-id',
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
      })()
  if (range === 'following') ridProp.setParameter('range', 'THISANDFUTURE')
  ev.addProperty(ridProp)
  void vtz
  root.addSubcomponent(ev)
  return serializeCalendar(root)
}

// --- SEQUENCE after editing (organizer) ---------------------------------------------------------------------

function canonicalPropValues(c: ICAL.Component, name: string): string {
  return c
    .getAllProperties(name)
    .map((p) => p.toICALString())
    .sort()
    .join('|')
}

/** Schedule fields: a change reschedules the event (attendees must reply again). */
function scheduleHash(c: ICAL.Component): string {
  return ['dtstart', 'dtend', 'duration', 'due', 'rrule', 'rdate', 'exdate']
    .map((n) => canonicalPropValues(c, n))
    .join('\n')
}

/** "Significant" change per RFC 5546 §2.1.4: schedule, status, location. */
function significantHash(c: ICAL.Component): string {
  return `${scheduleHash(c)}\n${canonicalPropValues(c, 'status')}\n${canonicalPropValues(c, 'location')}`
}

/** Guests have to answer again: their replies go back to NEEDS-ACTION (RFC 5546 §2.1.4). */
function askAgain(c: ICAL.Component, organizer: string | null): void {
  for (const p of c.getAllProperties('attendee')) {
    const email = mailtoAddress(p.getFirstValue())
    if (!email || email === organizer) continue
    p.setParameter('partstat', 'NEEDS-ACTION')
    p.setParameter('rsvp', 'TRUE')
  }
}

/** A new exception that starts at another time than its occurrence, or lasts longer or shorter. */
function exceptionMovesOccurrence(
  c: ICAL.Component,
  vtz: ReturnType<typeof vtimezonesOf>,
  oldRoot: ICAL.Component,
  oldVtz: ReturnType<typeof vtimezonesOf>
): boolean {
  const rid = readTime(c.getFirstProperty('recurrence-id'), vtz)
  const times = eventTimes(c, vtz)
  if (!rid || !times) return false
  if (rid.utcMs !== times.start.utcMs) return true
  const master = oldRoot.getAllSubcomponents('vevent').find((e) => !e.hasProperty('recurrence-id'))
  const was = master ? eventTimes(master, oldVtz) : null
  return was ? was.durationMs !== times.durationMs : false
}

export interface SequenceResult {
  ics: string
  /** At least one component changed significantly (→ REQUEST with higher SEQUENCE) */
  significant: boolean
  /** Schedule changed (the attendees' PARTSTAT was reset) */
  rescheduled: boolean
}

/**
 * Fixes up the SEQUENCE of an edited resource with attendees:
 * unchanged components keep their SEQUENCE, significantly changed ones are
 * guaranteed to be higher than before. When an event is rescheduled, the attendees'
 * replies revert to NEEDS-ACTION (RFC 5546 §2.1.4). The organizer
 * (`organizer`) is left untouched.
 */
export function normalizeSequence(
  oldIcs: ParsedIcs,
  newIcs: ParsedIcs,
  organizer: string | null
): SequenceResult {
  const oldRoot = resolveRoot(oldIcs)
  const newRoot = resolveRoot(newIcs)
  const oldVtz = vtimezonesOf(oldRoot)
  const newVtz = vtimezonesOf(newRoot)
  const oldByKey = new Map<string, ICAL.Component>()
  for (const c of oldRoot.getAllSubcomponents('vevent')) oldByKey.set(ridKey(c, oldVtz), c)
  let significant = false
  let rescheduled = false
  for (const c of newRoot.getAllSubcomponents('vevent')) {
    const old = oldByKey.get(ridKey(c, newVtz))
    if (!old) {
      // A new exception: it reschedules when the occurrence moved or changed length
      significant = true
      if (exceptionMovesOccurrence(c, newVtz, oldRoot, oldVtz)) {
        rescheduled = true
        askAgain(c, organizer)
      }
      continue
    }
    const oldSeq = Number(old.getFirstPropertyValue('sequence') ?? 0) || 0
    const curSeq = Number(c.getFirstPropertyValue('sequence') ?? 0) || 0
    if (significantHash(old) === significantHash(c)) {
      c.updatePropertyWithValue('sequence', oldSeq)
      continue
    }
    significant = true
    c.updatePropertyWithValue('sequence', Math.max(curSeq, oldSeq + 1))
    if (scheduleHash(old) !== scheduleHash(c)) {
      rescheduled = true
      askAgain(c, organizer)
    }
  }
  return { ics: serializeCalendar(newRoot), significant, rescheduled }
}

// --- Attendees for sending -----------------------------------------------------------------------------------------

/**
 * Recipients of an organizer message: all ATTENDEEs except the organizer;
 * rooms/resources and entries with SCHEDULE-AGENT≠SERVER (the client sends
 * nothing there / deliberately suppressed) are left out. All components
 * (master + exceptions) count.
 */
export function inviteRecipients(ics: ParsedIcs, organizer: string | null): string[] {
  const root = resolveRoot(ics)
  const out = new Set<string>()
  for (const ev of root.getAllSubcomponents('vevent')) {
    for (const p of ev.getAllProperties('attendee')) {
      const email = mailtoAddress(p.getFirstValue())
      if (!email || email === organizer) continue
      const cutype = String(p.getParameter('cutype') ?? 'INDIVIDUAL').toUpperCase()
      if (cutype === 'ROOM' || cutype === 'RESOURCE') continue
      const agent = String(p.getParameter('schedule-agent') ?? 'SERVER').toUpperCase()
      if (agent === 'NONE') continue
      out.add(email)
    }
  }
  return [...out]
}

/** Organizer of the resource (lowercase) or null. */
export function organizerOf(ics: ParsedIcs): string | null {
  try {
    const comp = pickComponent(resolveRoot(ics))
    return comp ? mailtoAddress(comp.getFirstProperty('organizer')?.getFirstValue()) : null
  } catch {
    return null
  }
}

/** All ATTENDEE addresses (lowercase) across all components. */
export function attendeeAddresses(ics: ParsedIcs): Set<string> {
  const out = new Set<string>()
  try {
    for (const ev of resolveRoot(ics).getAllSubcomponents('vevent')) {
      for (const p of ev.getAllProperties('attendee')) {
        const e = mailtoAddress(p.getFirstValue())
        if (e) out.add(e)
      }
    }
  } catch {
    // unreadable → empty
  }
  return out
}

// --- Free/Busy -----------------------------------------------------------------------------------------------------------

export interface BusyInterval {
  startUtc: number
  endUtc: number
  type: 'BUSY' | 'BUSY-TENTATIVE' | 'BUSY-UNAVAILABLE'
}

/** Sorts and merges overlapping intervals of the same type. */
export function mergeBusy(list: BusyInterval[]): BusyInterval[] {
  const sorted = [...list]
    .filter((b) => b.endUtc > b.startUtc)
    .sort((a, b) => a.startUtc - b.startUtc || a.endUtc - b.endUtc)
  const out: BusyInterval[] = []
  for (const b of sorted) {
    const last = out[out.length - 1]
    if (last && last.type === b.type && b.startUtc <= last.endUtc) {
      last.endUtc = Math.max(last.endUtc, b.endUtc)
    } else out.push({ ...b })
  }
  return out
}

/** FREEBUSY periods of a VFREEBUSY (FREE is ignored). */
export function parseFreeBusy(text: string): BusyInterval[] {
  const out: BusyInterval[] = []
  let root: ICAL.Component
  try {
    root = parseCalendar(text)
  } catch {
    return out
  }
  for (const fb of root.getAllSubcomponents('vfreebusy')) {
    for (const prop of fb.getAllProperties('freebusy')) {
      const fbtype = String(prop.getParameter('fbtype') ?? 'BUSY').toUpperCase()
      if (fbtype === 'FREE') continue
      const type: BusyInterval['type'] =
        fbtype === 'BUSY-TENTATIVE' || fbtype === 'BUSY-UNAVAILABLE' ? fbtype : 'BUSY'
      for (const value of prop.getValues()) {
        if (!(value instanceof ICAL.Period)) continue
        try {
          const start = value.start.toJSDate().getTime()
          const end = value.getEnd().toJSDate().getTime()
          if (Number.isFinite(start) && Number.isFinite(end)) {
            out.push({ startUtc: start, endUtc: end, type })
          }
        } catch {
          // skip broken period
        }
      }
    }
  }
  return mergeBusy(out)
}

/** VFREEBUSY request (METHOD:REQUEST) for the scheduling outbox (RFC 6638 §5.1). */
export function buildFreeBusyRequest(opts: {
  organizer: string
  attendees: string[]
  rangeStart: number
  rangeEnd: number
  uid: string
  now: number
}): string {
  const root = newCalendar('REQUEST')
  const fb = new ICAL.Component('vfreebusy')
  fb.addPropertyWithValue('uid', opts.uid)
  fb.addPropertyWithValue('dtstamp', utcTime(opts.now))
  fb.addPropertyWithValue('dtstart', utcTime(opts.rangeStart))
  fb.addPropertyWithValue('dtend', utcTime(opts.rangeEnd))
  const org = new ICAL.Property('organizer')
  org.setValue(mailto(opts.organizer))
  fb.addProperty(org)
  for (const a of opts.attendees) {
    const p = new ICAL.Property('attendee')
    p.setValue(mailto(a))
    fb.addProperty(p)
  }
  root.addSubcomponent(fb)
  return serializeCalendar(root)
}

/** The user's PARTSTAT in a stored event (for the occurrence, otherwise the master). */
export function myPartstatIn(
  ics: string,
  mine: ReadonlySet<string>,
  recurrenceId: string | null
): { partstat: string | null; hasMe: boolean } {
  try {
    const root = parseCalendar(ics)
    const vtz = vtimezonesOf(root)
    const { master, overrides } = splitComponents(root, 'vevent')
    const comp =
      (recurrenceId && overrides.find((o) => ridKey(o, vtz) === recurrenceId)) ||
      master ||
      overrides[0]
    if (!comp) return { partstat: null, hasMe: false }
    const me = findMyAttendee(readAttendees(comp), mine)
    return { partstat: me?.partstat ?? null, hasMe: me !== undefined }
  } catch {
    return { partstat: null, hasMe: false }
  }
}

/**
 * The stored event tells the server not to send scheduling messages for it
 * (SCHEDULE-AGENT=CLIENT or NONE on the ORGANIZER, RFC 6638 §7.1): answers to
 * it go out by mail from here, also in an account whose server schedules.
 */
export function clientSchedules(ics: string): boolean {
  try {
    const { master, overrides } = splitComponents(parseCalendar(ics), 'vevent')
    const agent = (master ?? overrides[0])
      ?.getFirstProperty('organizer')
      ?.getParameter('schedule-agent')
    return typeof agent === 'string' && agent.toUpperCase() !== 'SERVER'
  } catch {
    return false
  }
}
