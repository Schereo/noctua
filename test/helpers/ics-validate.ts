import ICAL from 'ical.js'
import { offsetAtIana, isValidIana } from '@main/calendar/tz'

/**
 * Standards check for the iCalendar text Noctua sends in invitation mails
 * (RFC 5545 syntax, RFC 5546 iTIP restrictions, RFC 6047 iMIP). Tests only.
 * Returns a list of problems; an empty list means the message is sound.
 *
 * It checks what a strict recipient relies on, not what one particular
 * client tolerates: line endings and folding, no empty values, the method's
 * required properties, and that every zone used is defined in the message
 * with observances that yield the right UTC offset on the event's dates.
 */

export type ItipSendMethod =
  'REQUEST' | 'CANCEL' | 'REPLY' | 'COUNTER' | 'DECLINECOUNTER' | 'PUBLISH'

export interface ItipExpectation {
  method: ItipSendMethod
  /**
   * Address the mail is sent from: the ORGANIZER (REQUEST, CANCEL, DECLINECOUNTER,
   * PUBLISH) or the ATTENDEE (REPLY, COUNTER)
   */
  from?: string
}

const MAX_LINE_OCTETS = 75
const TIME_PROPS = ['dtstart', 'dtend', 'recurrence-id', 'exdate', 'rdate'] as const

function address(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const m = /^mailto:(.+)$/i.exec(value.trim())
  return m ? m[1].toLowerCase() : null
}

/** Syntax of the raw text: CRLF only, folded at 75 octets, never inside a UTF-8 character. */
export function validateIcsText(ics: string): string[] {
  const problems: string[] = []
  if (!ics.endsWith('\r\n')) problems.push('text does not end with CRLF')
  if (/(^|[^\r])\n/.test(ics)) problems.push('bare LF line ending')
  if (/\r(?!\n)/.test(ics)) problems.push('bare CR line ending')
  const strict = new TextDecoder('utf-8', { fatal: true })
  const physical = ics.split('\r\n')
  physical.pop() // text after the final CRLF
  physical.forEach((line, i) => {
    const bytes = Buffer.from(line, 'utf8')
    if (bytes.length > MAX_LINE_OCTETS)
      problems.push(`line ${i + 1} is ${bytes.length} octets (max ${MAX_LINE_OCTETS})`)
    if (line.length === 0) problems.push(`line ${i + 1} is empty`)
    // A fold in the middle of a character leaves a lone surrogate, which encodes to U+FFFD
    if (
      line.includes('�') ||
      /[\uD800-\uDFFF]/.test(line.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ''))
    )
      problems.push(`line ${i + 1} is folded inside a character`)
    try {
      strict.decode(bytes)
    } catch {
      problems.push(`line ${i + 1} is not valid UTF-8`)
    }
  })
  const logical = ics.replace(/\r\n[ \t]/g, '').split('\r\n')
  for (const line of logical) {
    if (line === '') continue
    const m = /^([A-Za-z0-9-]+)((?:;[^:"]*(?:"[^"]*"[^:"]*)*)?):(.*)$/.exec(line)
    if (!m) {
      problems.push(`not a content line: ${line.slice(0, 40)}`)
      continue
    }
    if (m[3] === '' && !/^(BEGIN|END)$/i.test(m[1])) problems.push(`empty value: ${m[1]}`)
  }
  return problems
}

function zoneProblems(root: ICAL.Component, ev: ICAL.Component, label: string): string[] {
  const problems: string[] = []
  const defined = new Map<string, ICAL.Component>()
  for (const vtz of root.getAllSubcomponents('vtimezone')) {
    defined.set(String(vtz.getFirstPropertyValue('tzid')), vtz)
  }
  for (const name of TIME_PROPS) {
    for (const prop of ev.getAllProperties(name)) {
      const tzid = prop.getParameter('tzid')
      const values = prop.getValues() as ICAL.Time[]
      for (const time of values) {
        if (!(time instanceof ICAL.Time)) continue
        if (time.isDate) continue
        if (typeof tzid !== 'string') {
          if (time.zone !== ICAL.Timezone.utcTimezone)
            problems.push(`${label} ${name} is a floating time (no TZID, no Z)`)
          continue
        }
        const vtz = defined.get(tzid)
        if (!vtz) {
          problems.push(`${label} ${name} uses TZID ${tzid} without a VTIMEZONE`)
          continue
        }
        const zone = new ICAL.Timezone({ component: vtz, tzid })
        const local = new ICAL.Time(
          {
            year: time.year,
            month: time.month,
            day: time.day,
            hour: time.hour,
            minute: time.minute,
            second: time.second,
            isDate: false
          },
          zone
        )
        // An observance only applies from its own DTSTART onwards
        const earliest = [
          ...vtz.getAllSubcomponents('standard'),
          ...vtz.getAllSubcomponents('daylight')
        ]
          .map((o) => o.getFirstPropertyValue('dtstart') as ICAL.Time)
          .filter((t) => t instanceof ICAL.Time)
          .sort((a, b) => a.compare(b))[0]
        if (!earliest || earliest.compare(local) > 0)
          problems.push(`${label} ${name}: no ${tzid} observance starts on or before the event`)
        if (!isValidIana(tzid)) continue
        const utcMs = local.toUnixTime() * 1000
        const fromVtimezone = zone.utcOffset(local)
        const fromIana = offsetAtIana(utcMs, tzid) / 1000
        if (fromVtimezone !== fromIana)
          problems.push(
            `${label} ${name}: VTIMEZONE ${tzid} gives UTC offset ${fromVtimezone}s, the zone has ${fromIana}s`
          )
      }
    }
  }
  return problems
}

/** Full check of one outgoing iTIP message. */
export function validateItip(ics: string, expect: ItipExpectation): string[] {
  const problems = validateIcsText(ics)
  let root: ICAL.Component
  try {
    root = new ICAL.Component(ICAL.parse(ics))
  } catch (error) {
    return [
      ...problems,
      `does not parse: ${error instanceof Error ? error.message : String(error)}`
    ]
  }
  if (root.name !== 'vcalendar') return [...problems, 'top component is not VCALENDAR']
  if (root.getFirstPropertyValue('version') !== '2.0') problems.push('VERSION is not 2.0')
  if (!root.getFirstPropertyValue('prodid')) problems.push('PRODID missing')
  const methods = root.getAllProperties('method').map((p) => String(p.getFirstValue()))
  if (methods.length !== 1 || methods[0] !== expect.method)
    problems.push(`METHOD is ${methods.join(',') || 'missing'}, expected ${expect.method}`)

  const events = root.getAllSubcomponents('vevent')
  if (events.length === 0) problems.push('no VEVENT')
  const uids = new Set(events.map((e) => String(e.getFirstPropertyValue('uid'))))
  if (uids.size > 1) problems.push('VEVENTs with different UIDs in one message')
  const from = expect.from?.toLowerCase()

  events.forEach((ev, i) => {
    const label = `VEVENT ${i + 1}`
    for (const name of ['uid', 'dtstamp']) {
      if (ev.getAllProperties(name).length !== 1)
        problems.push(`${label}: ${name} must appear once`)
    }
    const stamp = ev.getFirstPropertyValue('dtstamp')
    if (stamp instanceof ICAL.Time && stamp.zone !== ICAL.Timezone.utcTimezone)
      problems.push(`${label}: DTSTAMP is not in UTC`)
    if (ev.getAllProperties('sequence').length > 1) problems.push(`${label}: SEQUENCE repeated`)
    const organizers = ev.getAllProperties('organizer')
    if (organizers.length !== 1) problems.push(`${label}: ORGANIZER must appear once`)
    const organizer = address(organizers[0]?.getFirstValue())
    if (organizers.length === 1 && !organizer) problems.push(`${label}: ORGANIZER is not a mailto`)
    const attendees = ev.getAllProperties('attendee')
    for (const a of attendees) {
      if (!address(a.getFirstValue())) problems.push(`${label}: ATTENDEE is not a mailto`)
    }
    const isCancelOfOccurrence = expect.method === 'CANCEL' && ev.hasProperty('recurrence-id')
    // DECLINECOUNTER names the proposal by UID, SEQUENCE and RECURRENCE-ID alone (RFC 5546 §3.2.8)
    if (!ev.hasProperty('dtstart') && !isCancelOfOccurrence && expect.method !== 'DECLINECOUNTER')
      problems.push(`${label}: DTSTART missing`)
    if (ev.hasProperty('dtend') && ev.hasProperty('duration'))
      problems.push(`${label}: both DTEND and DURATION`)
    if (ev.getAllSubcomponents('valarm').length > 0 && expect.method !== 'REQUEST')
      problems.push(`${label}: VALARM not allowed in ${expect.method}`)

    if (expect.method === 'REQUEST') {
      if (attendees.length === 0) problems.push(`${label}: REQUEST without ATTENDEE`)
      if (!ev.hasProperty('sequence')) problems.push(`${label}: SEQUENCE missing`)
      if (!ev.hasProperty('summary')) problems.push(`${label}: SUMMARY missing`)
      if (from && organizer && organizer !== from)
        problems.push(`${label}: ORGANIZER ${organizer} is not the sender ${from}`)
      for (const a of attendees) {
        const who = address(a.getFirstValue())
        if (who === organizer) continue
        if (!a.getParameter('partstat')) problems.push(`${label}: ATTENDEE ${who} without PARTSTAT`)
        if (!a.getParameter('role')) problems.push(`${label}: ATTENDEE ${who} without ROLE`)
        if (a.getParameter('partstat') === 'NEEDS-ACTION' && a.getParameter('rsvp') !== 'TRUE')
          problems.push(`${label}: ATTENDEE ${who} awaits an answer but has no RSVP=TRUE`)
      }
    }
    if (expect.method === 'CANCEL') {
      if (!ev.hasProperty('sequence')) problems.push(`${label}: SEQUENCE missing`)
      if (ev.getFirstPropertyValue('status') !== 'CANCELLED')
        problems.push(`${label}: STATUS is not CANCELLED`)
      if (from && organizer && organizer !== from)
        problems.push(`${label}: ORGANIZER ${organizer} is not the sender ${from}`)
    }
    if (expect.method === 'REPLY') {
      if (attendees.length !== 1) problems.push(`${label}: REPLY must carry exactly one ATTENDEE`)
      const a = attendees[0]
      if (a && !a.getParameter('partstat'))
        problems.push(`${label}: REPLY ATTENDEE without PARTSTAT`)
      if (from && a && address(a.getFirstValue()) !== from)
        problems.push(`${label}: ATTENDEE is not the sender ${from}`)
    }
    if (expect.method === 'COUNTER') {
      if (!ev.hasProperty('sequence')) problems.push(`${label}: SEQUENCE missing`)
      if (attendees.length !== 1)
        problems.push(`${label}: COUNTER must carry the proposing ATTENDEE`)
      if (from && attendees[0] && address(attendees[0].getFirstValue()) !== from)
        problems.push(`${label}: ATTENDEE is not the sender ${from}`)
    }
    if (expect.method === 'DECLINECOUNTER') {
      if (!ev.hasProperty('sequence')) problems.push(`${label}: SEQUENCE missing`)
      if (attendees.length === 0) problems.push(`${label}: DECLINECOUNTER without ATTENDEE`)
      if (from && organizer && organizer !== from)
        problems.push(`${label}: ORGANIZER ${organizer} is not the sender ${from}`)
    }
    if (expect.method === 'PUBLISH') {
      if (attendees.length > 0) problems.push(`${label}: PUBLISH must not carry ATTENDEE`)
      if (!ev.hasProperty('summary')) problems.push(`${label}: SUMMARY missing`)
      if (from && organizer && organizer !== from)
        problems.push(`${label}: ORGANIZER ${organizer} is not the sender ${from}`)
    }
    problems.push(...zoneProblems(root, ev, label))
  })
  return problems
}
