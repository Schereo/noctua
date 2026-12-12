import type Database from 'better-sqlite3-multiple-ciphers'
import type ICAL from 'ical.js'
import { detectConference, ownMeetingHosts } from '@shared/conference'
import { getSetting } from '../db'
import { conferenceFieldsOf, parseCalendar, splitComponents, vtimezonesOf } from './ics'
import { ridKey } from './itip'
import { getObject } from './repo'

/**
 * The address "Join" opens for an event: its meeting link, when that is on a
 * known meeting service or one of the user's own rooms. An address that is
 * only marked as the meeting, on an unknown host, is shown as text elsewhere
 * and never opened from a button.
 */
export function joinLinkOf(comp: ICAL.Component): string | null {
  const link = detectConference(
    conferenceFieldsOf(comp),
    ownMeetingHosts(getSetting('meetings.jitsiServer'), getSetting('meetings.rooms'))
  )
  return link && link.provider !== null ? link.url : null
}

/** Join addresses for a handful of events (agenda), in the order asked. */
export function joinLinks(
  db: Database.Database,
  events: ReadonlyArray<{ objectId: number; recurrenceId: string | null }>
): Array<string | null> {
  return events.map(({ objectId, recurrenceId }) => {
    try {
      const obj = getObject(db, objectId)
      if (!obj || obj.pending_op === 'delete') return null
      const root = parseCalendar(obj.ics)
      const zones = vtimezonesOf(root)
      const { master, overrides } = splitComponents(root, 'vevent')
      const comp =
        (recurrenceId && overrides.find((o) => ridKey(o, zones) === recurrenceId)) ||
        master ||
        overrides[0]
      return comp ? joinLinkOf(comp) : null
    } catch {
      return null
    }
  })
}
