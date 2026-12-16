import { describe, expect, it } from 'vitest'
import {
  classifyChanges,
  guestsBesidesOrganizer,
  notifyOption,
  saveAction,
  sendPreview,
  type SendPreviewInput
} from '@shared/send-preview'

const base: SendPreviewInput = {
  existing: true,
  organizerIsMe: true,
  serverSends: false,
  mode: 'ask',
  silent: false,
  guests: ['ana@example.org', 'bob@example.org'],
  added: [],
  removed: [],
  scheduleChanged: false,
  detailFields: [],
  privateChanged: false
}
const preview = (over: Partial<SendPreviewInput>): ReturnType<typeof sendPreview> =>
  sendPreview({ ...base, ...over })

describe('send preview', () => {
  it('says nothing without guests or for an event someone else organizes', () => {
    expect(preview({ guests: [] })).toEqual({ kind: 'none' })
    expect(preview({ organizerIsMe: false, scheduleChanged: true })).toEqual({ kind: 'none' })
  })

  it('a new event invites every guest', () => {
    const p = preview({ existing: false, added: base.guests })
    expect(p).toEqual({ kind: 'invite', to: base.guests })
    expect(saveAction(p)).toBe('send')
    expect(notifyOption(p)).toBeUndefined()
  })

  it('a new time goes to every guest who had the event, whatever the mode', () => {
    for (const mode of ['ask', 'auto'] as const) {
      const p = preview({ mode, scheduleChanged: true, detailFields: ['title'] })
      expect(p.kind).toBe('reschedule')
      expect(saveAction(p)).toBe('send-update')
      expect(notifyOption(p)).toBeUndefined()
    }
  })

  it('title, notes, place or link: sent in auto mode, asked in ask mode', () => {
    const auto = preview({ mode: 'auto', detailFields: ['title', 'link'] })
    expect(auto).toMatchObject({ kind: 'details', to: base.guests, fields: ['title', 'link'] })
    expect(saveAction(auto)).toBe('send-update')
    expect(notifyOption(auto)).toBe(true)
    const ask = preview({ detailFields: ['notes'] })
    expect(ask.kind).toBe('ask')
    expect(saveAction(ask)).toBe('save')
    expect(notifyOption(ask, true)).toBe(true)
    expect(notifyOption(ask, false)).toBe(false)
  })

  it('only added or removed guests: the others are not notified', () => {
    const p = preview({
      guests: [...base.guests, 'cy@example.org'],
      added: ['cy@example.org'],
      removed: ['dee@example.org']
    })
    expect(p).toEqual({
      kind: 'guests-only',
      added: ['cy@example.org'],
      removed: ['dee@example.org'],
      others: 2
    })
    expect(saveAction(p)).toBe('send')
  })

  it('a detail change with only new guests needs no question', () => {
    const p = preview({
      guests: ['cy@example.org'],
      added: ['cy@example.org'],
      detailFields: ['title']
    })
    expect(p.kind).toBe('guests-only')
  })

  it('the server sends, and "without notifying" is honoured', () => {
    expect(preview({ serverSends: true, scheduleChanged: true })).toEqual({
      kind: 'server',
      to: base.guests
    })
    const silent = preview({ silent: true, scheduleChanged: true })
    expect(silent).toEqual({ kind: 'silent' })
    expect(saveAction(silent)).toBe('silent')
    expect(notifyOption(silent)).toBe(false)
  })

  it('nothing guests can see changed', () => {
    const p = preview({ privateChanged: true })
    expect(p).toEqual({ kind: 'unchanged', privateChanged: true })
    expect(saveAction(p)).toBe('save')
  })

  it('removing the last guest still cancels for them', () => {
    const p = preview({ guests: [], removed: ['ana@example.org'] })
    expect(p).toEqual({ kind: 'guests-only', added: [], removed: ['ana@example.org'], others: 0 })
  })

  it('sorts patch keys into schedule, details and private changes', () => {
    expect(classifyChanges(['time', 'summary', 'alarms'])).toEqual({
      scheduleChanged: true,
      detailFields: ['title'],
      privateChanged: true
    })
    expect(classifyChanges(['conference', 'location', 'description'])).toEqual({
      scheduleChanged: false,
      detailFields: ['notes', 'place', 'link'],
      privateChanged: false
    })
    expect(classifyChanges(['attendees'])).toEqual({
      scheduleChanged: false,
      detailFields: [],
      privateChanged: false
    })
  })
})

describe('guestsBesidesOrganizer', () => {
  it('leaves out only the organizer; the user’s other own addresses are guests', () => {
    expect(
      guestsBesidesOrganizer(
        ['me@home.example', 'Me2@work.example', 'ana@example.org'],
        'ME@home.example'
      )
    ).toEqual(['Me2@work.example', 'ana@example.org'])
    expect(guestsBesidesOrganizer(['ana@example.org'], null)).toEqual(['ana@example.org'])
  })

  it('a note change to an own second address asks to send the update', () => {
    const guests = guestsBesidesOrganizer(
      ['me@home.example', 'me2@work.example'],
      'me@home.example'
    )
    expect(sendPreview({ ...base, guests, detailFields: ['notes'] }).kind).toBe('ask')
  })
})
