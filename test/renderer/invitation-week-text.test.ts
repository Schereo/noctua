import { describe, expect, it } from 'vitest'
import type { InvitationView } from '@shared/invitation-types'
import { STRINGS, type StringKey } from '@renderer/i18n/strings'
import type { Translate } from '@renderer/features/paper/invitation/card-text'
import {
  cellKind,
  cellLabel,
  cellText,
  dayName,
  weekSummary
} from '@renderer/features/paper/invitation/week-text'

const t: Translate = (key: StringKey, vars = {}) =>
  STRINGS[key].en.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''))

type Week = NonNullable<InvitationView['week']>
const day = (
  date: string,
  inEvent: boolean,
  events: Week['days'][number]['events'] = [],
  count = events.length
): Week['days'][number] => ({ day: date, inEvent, count, events })

const dentist = { summary: 'Dentist', startUtc: Date.UTC(2027, 0, 5, 10), allDay: false }

describe('week strip words', () => {
  it('names a day and says what is on it', () => {
    expect(dayName('2027-01-05', 'en')).toBe('Tue 5')
    expect(cellText(day('2027-01-05', true), t)).toBe('free')
    expect(cellText(day('2027-01-05', true, [dentist]), t)).toBe('Dentist')
    expect(cellText(day('2027-01-05', true, [dentist], 4), t)).toBe('4 events')
  })

  it('marks the event’s days, and those that already hold something', () => {
    expect(cellKind(day('2027-01-07', false, [dentist]))).toBe('plain')
    expect(cellKind(day('2027-01-04', true))).toBe('this')
    expect(cellKind(day('2027-01-05', true, [dentist]))).toBe('clash')
    expect(cellLabel(day('2027-01-05', true, [dentist]), t, 'en')).toBe(
      'Tuesday 5 January, part of this event, Dentist'
    )
  })

  it('says in words what lies on the event’s days, with the day for several days', () => {
    const week: Week = {
      days: [
        day('2027-01-04', true),
        day('2027-01-05', true, [dentist]),
        day('2027-01-06', true),
        day('2027-01-07', false, [dentist])
      ],
      daysBeyond: 0
    }
    expect(weekSummary(week, t, 'en', 'UTC')).toEqual({
      busy: 1,
      text: '1 event of yours is on these days: Dentist 10:00 (Tue 5 Jan).'
    })
  })

  it('one day: times only, all-day events said as such, the rest counted', () => {
    const holiday = { summary: 'Holiday', startUtc: Date.UTC(2027, 0, 5), allDay: true }
    const week: Week = {
      days: [day('2027-01-05', true, [holiday, dentist, dentist], 5)],
      daysBeyond: 0
    }
    expect(weekSummary(week, t, 'en', 'UTC').text).toBe(
      '5 events of yours are on this day: Holiday (all day), Dentist 10:00, Dentist 10:00. And 2 more.'
    )
  })

  it('says so when the days are free', () => {
    expect(weekSummary({ days: [day('2027-01-05', true)], daysBeyond: 0 }, t, 'en')).toEqual({
      busy: 0,
      text: 'Nothing in your calendar on this day'
    })
    expect(
      weekSummary(
        { days: [day('2027-01-04', true), day('2027-01-05', false, [dentist])], daysBeyond: 0 },
        t,
        'en'
      ).text
    ).toBe('Nothing in your calendar on these days')
  })
})
