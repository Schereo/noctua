import { describe, expect, it } from 'vitest'
import ICAL from 'ical.js'
import type { CalendarEventFields } from '@shared/calendar-types'
import { createEventIcs, updateIcs } from '@main/calendar/edit'
import { parseCalendar, readFields, vtimezonesOf } from '@main/calendar/ics'
import { validateIcsText } from '../helpers/ics-validate'

const ctx = { now: Date.UTC(2027, 0, 5, 9), newUid: () => 'conf@noctua' }
const fields = (over: Partial<CalendarEventFields> = {}): CalendarEventFields => ({
  summary: 'Planung',
  location: 'Büro',
  description: 'Agenda',
  time: {
    allDay: false,
    start: '2027-06-25T10:00:00',
    end: '2027-06-25T11:00:00',
    tzid: 'Europe/Berlin'
  },
  rrule: null,
  status: null,
  transparency: null,
  alarms: [],
  attendees: [],
  organizer: null,
  ...over
})
const URL = 'https://meet.example.org/QuietOwlHarbour-7f3k9x2m4qv8'
const read = (ics: string): CalendarEventFields => {
  const root = parseCalendar(ics)
  return readFields(root.getFirstSubcomponent('vevent')!, vtimezonesOf(root))
}
const vevent = (ics: string): ICAL.Component =>
  new ICAL.Component(ICAL.parse(ics)).getFirstSubcomponent('vevent')!

describe('video call address of an event', () => {
  it('is stored as CONFERENCE and repeated in place and notes', () => {
    const { ics } = createEventIcs(fields({ conference: URL }), ctx)
    expect(ics.replace(/\r\n /g, '')).toContain(`CONFERENCE;FEATURE=VIDEO;VALUE=URI:${URL}`)
    const ev = vevent(ics)
    expect(ev.getFirstPropertyValue('location')).toBe(`Büro, ${URL}`)
    expect(ev.getFirstPropertyValue('description')).toBe(`Agenda\n\nVideo call: ${URL}`)
    expect(validateIcsText(ics)).toEqual([])
  })

  it('reads back as the user typed it', () => {
    const { ics } = createEventIcs(fields({ conference: URL }), ctx)
    expect(read(ics)).toMatchObject({ location: 'Büro', description: 'Agenda', conference: URL })
    expect(read(createEventIcs(fields(), ctx).ics).conference).toBeNull()
  })

  it('keeps the address when only the place changes, and takes it out everywhere when removed', () => {
    const { ics } = createEventIcs(fields({ conference: URL }), ctx)
    const moved = updateIcs(
      ics,
      { scope: 'all', recurrenceId: null, patch: { location: 'Café' } },
      ctx
    )
    expect(read(moved.ics)).toMatchObject({
      location: 'Café',
      description: 'Agenda',
      conference: URL
    })
    const removed = updateIcs(
      moved.ics,
      { scope: 'all', recurrenceId: null, patch: { conference: null } },
      ctx
    )
    expect(removed.ics).not.toContain('meet.example.org')
    expect(read(removed.ics)).toMatchObject({
      location: 'Café',
      description: 'Agenda',
      conference: null
    })
  })

  it('replaces the address and refuses anything but https', () => {
    const { ics } = createEventIcs(
      fields({ conference: URL, location: null, description: null }),
      ctx
    )
    const next = 'https://zoom.us/j/123456'
    const changed = updateIcs(
      ics,
      { scope: 'all', recurrenceId: null, patch: { conference: next } },
      ctx
    )
    expect(changed.ics).not.toContain('meet.example.org')
    expect(read(changed.ics)).toMatchObject({ location: null, description: null, conference: next })
    for (const bad of ['http://zoom.us/j/1', 'javascript:alert(1)', 'zoom.us'])
      expect(() => createEventIcs(fields({ conference: bad }), ctx)).toThrow()
  })

  it('leaves a foreign event without CONFERENCE as it is', () => {
    const { ics } = createEventIcs(fields({ location: `Büro, ${URL}` }), ctx)
    expect(read(ics)).toMatchObject({ location: `Büro, ${URL}`, conference: null })
  })
})
