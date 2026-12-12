import { describe, expect, it } from 'vitest'
import {
  conferenceProvider,
  detectConference,
  httpsAddress,
  jitsiMeetingUrl,
  jitsiRoomName,
  withConferenceText,
  withoutConferenceText,
  type ConferenceFields
} from '@shared/conference'

const fields = (over: Partial<ConferenceFields>): ConferenceFields => ({
  conference: [],
  vendor: [],
  location: null,
  url: null,
  description: null,
  ...over
})

describe('meeting addresses', () => {
  it('accepts only https addresses', () => {
    expect(httpsAddress(' https://zoom.us/j/123 ')).toBe('https://zoom.us/j/123')
    for (const bad of [
      'http://zoom.us/j/123',
      'javascript:alert(1)',
      'zoom.us/j/123',
      'https://',
      'https://user:pw@zoom.us/j/1',
      '',
      null
    ])
      expect(httpsAddress(bad)).toBeNull()
  })

  it('names the provider by host, never by a look-alike', () => {
    expect(conferenceProvider('https://us02web.zoom.us/j/1', [])).toBe('zoom')
    expect(conferenceProvider('https://teams.microsoft.com/l/meetup-join/x', [])).toBe('teams')
    expect(conferenceProvider('https://meet.google.com/abc-defg-hij', [])).toBe('meet')
    expect(conferenceProvider('https://zoom.us.evil.example/j/1', [])).toBeNull()
    expect(conferenceProvider('https://notzoom.us/j/1', [])).toBeNull()
    expect(conferenceProvider('https://meet.example.org/Room', ['meet.example.org'])).toBe('own')
  })

  it('prefers CONFERENCE, then vendor properties, then known hosts in the text', () => {
    expect(
      detectConference(
        fields({
          conference: ['https://meet.example.org/a'],
          location: 'https://zoom.us/j/1'
        })
      )
    ).toEqual({ url: 'https://meet.example.org/a', provider: null, source: 'conference' })
    expect(
      detectConference(fields({ description: 'Agenda\nhttps://zoom.us/j/55?pwd=x\nBis dann' }))
    ).toEqual({ url: 'https://zoom.us/j/55?pwd=x', provider: 'zoom', source: 'description' })
    // An unknown host in free text is not a meeting
    expect(detectConference(fields({ description: 'Siehe https://example.org/agenda' }))).toBeNull()
    expect(detectConference(fields({ conference: ['http://meet.example.org/a'] }))).toBeNull()
  })

  it('writes the address into place and notes and takes it out again', () => {
    const url = 'https://meet.example.org/Room'
    const text = withConferenceText('Büro', 'Agenda', url)
    expect(text).toEqual({ location: `Büro, ${url}`, description: `Agenda\n\nVideo call: ${url}` })
    expect(withoutConferenceText(text.location, text.description, url)).toEqual({
      location: 'Büro',
      description: 'Agenda'
    })
    const bare = withConferenceText(null, null, url)
    expect(withoutConferenceText(bare.location, bare.description, url)).toEqual({
      location: null,
      description: null
    })
  })

  it('makes Jitsi room names from at least 128 random bits', () => {
    const random = new Uint8Array(18).map((_, i) => (i * 37 + 11) & 0xff)
    const name = jitsiRoomName(random)
    expect(name).toMatch(/^[A-Z][A-Za-z]+-[a-z2-9]{26,}$/)
    expect(jitsiRoomName(random)).toBe(name)
    expect(jitsiRoomName(new Uint8Array(18).fill(1))).not.toBe(name)
    expect(() => jitsiRoomName(new Uint8Array(8))).toThrow()
    expect(jitsiMeetingUrl('https://meet.example.org/', random)).toBe(
      `https://meet.example.org/${name}`
    )
    expect(jitsiMeetingUrl('http://meet.example.org', random)).toBeNull()
  })
})
