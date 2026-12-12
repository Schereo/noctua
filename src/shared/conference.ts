/**
 * Online-meeting links of calendar events: finding the join address in an
 * event, naming its provider, and the text forms Noctua writes when sending.
 * Pure, used by main and renderer.
 *
 * No single iCalendar field is read by every calendar program, so the address
 * can sit in CONFERENCE (RFC 7986), in vendor properties, or in LOCATION, URL
 * or DESCRIPTION. Invitations are untrusted: only https addresses count, a
 * Join button is offered only for known meeting services (or hosts the user
 * set up), and nothing here opens or fetches an address.
 */

export type ConferenceProvider =
  | 'teams'
  | 'zoom'
  | 'meet'
  | 'jitsi'
  | 'webex'
  | 'whereby'
  | 'goto'
  | 'skype'
  /** A host the user configured: their Jitsi server or a personal room */
  | 'own'

export type ConferenceSource = 'conference' | 'vendor' | 'location' | 'url' | 'description'

export interface ConferenceLink {
  url: string
  /** null: an https address marked as the meeting, but not on a known service (no Join button) */
  provider: ConferenceProvider | null
  source: ConferenceSource
}

/** The places an event can carry a meeting address, as plain values. */
export interface ConferenceFields {
  /** CONFERENCE property values (RFC 7986) */
  conference: string[]
  /** X-MICROSOFT-SKYPETEAMSMEETINGURL, X-MICROSOFT-ONLINEMEETINGEXTERNALLINK, X-GOOGLE-CONFERENCE */
  vendor: string[]
  location: string | null
  url: string | null
  description: string | null
}

export const VENDOR_CONFERENCE_PROPS = [
  'x-microsoft-skypeteamsmeetingurl',
  'x-microsoft-onlinemeetingexternallink',
  'x-google-conference'
] as const

/** Exact host or any subdomain of it. */
const HOSTS: Array<[string, ConferenceProvider]> = [
  ['teams.microsoft.com', 'teams'],
  ['teams.live.com', 'teams'],
  ['zoom.us', 'zoom'],
  ['zoom.com', 'zoom'],
  ['zoomgov.com', 'zoom'],
  ['meet.google.com', 'meet'],
  ['meet.jit.si', 'jitsi'],
  ['8x8.vc', 'jitsi'],
  ['webex.com', 'webex'],
  ['whereby.com', 'whereby'],
  ['gotomeeting.com', 'goto'],
  ['meet.goto.com', 'goto'],
  ['join.skype.com', 'skype']
]

export const PROVIDER_NAMES: Record<ConferenceProvider, string | null> = {
  teams: 'Teams',
  zoom: 'Zoom',
  meet: 'Google Meet',
  jitsi: 'Jitsi',
  webex: 'Webex',
  whereby: 'Whereby',
  goto: 'GoTo',
  skype: 'Skype',
  own: null
}

const MAX_URL_LENGTH = 2000

/** The address as a normalised https URL, or null for anything else. */
export function httpsAddress(value: string | null | undefined): string | null {
  const text = value?.trim()
  if (!text || text.length > MAX_URL_LENGTH || /\s/.test(text)) return null
  try {
    const url = new URL(text)
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null
    return url.toString()
  } catch {
    return null
  }
}

function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/\.$/, '')
}

const matchesHost = (host: string, known: string): boolean =>
  host === known || host.endsWith(`.${known}`)

/**
 * Meeting service behind an https address, or null. `ownHosts` are host names
 * from the user's settings (Jitsi server, personal rooms); they match exactly.
 */
export function conferenceProvider(
  url: string,
  ownHosts: readonly string[] = []
): ConferenceProvider | null {
  const address = httpsAddress(url)
  if (!address) return null
  const host = hostOf(address)
  for (const [known, provider] of HOSTS) if (matchesHost(host, known)) return provider
  return ownHosts.some((h) => h.toLowerCase() === host) ? 'own' : null
}

/** Host name of an https address from the settings, for `ownHosts`. */
export function hostOfAddress(value: string | null | undefined): string | null {
  const address = httpsAddress(value)
  return address ? hostOf(address) : null
}

const URL_IN_TEXT = /https:\/\/[^\s<>"'()[\]{}\\^`|]+/gi

/** https addresses in free text, without trailing punctuation. */
function urlsIn(text: string | null): string[] {
  if (!text) return []
  return (text.match(URL_IN_TEXT) ?? [])
    .map((u) => httpsAddress(u.replace(/[.,;:!?]+$/, '')))
    .filter((u): u is string => u !== null)
}

/**
 * The meeting address of an event. Fields that mark an address as the meeting
 * (CONFERENCE, vendor properties) win, even on an unknown host; in free text
 * only addresses of known services count, so an ordinary link in the notes
 * never becomes a meeting.
 */
export function detectConference(
  fields: ConferenceFields,
  ownHosts: readonly string[] = []
): ConferenceLink | null {
  const marked: Array<[ConferenceSource, string[]]> = [
    ['conference', fields.conference],
    ['vendor', fields.vendor]
  ]
  let unknown: ConferenceLink | null = null
  for (const [source, values] of marked) {
    for (const value of values) {
      const url = httpsAddress(value)
      if (!url) continue
      const provider = conferenceProvider(url, ownHosts)
      if (provider) return { url, provider, source }
      unknown ??= { url, provider: null, source }
    }
  }
  if (unknown) return unknown
  const free: Array<[ConferenceSource, string | null]> = [
    ['location', fields.location],
    ['url', fields.url],
    ['description', fields.description]
  ]
  for (const [source, text] of free) {
    for (const url of urlsIn(text)) {
      const provider = conferenceProvider(url, ownHosts)
      if (provider) return { url, provider, source }
    }
  }
  return null
}

// --- Writing ------------------------------------------------------------------------------

const DESCRIPTION_LABEL = 'Video call'

/**
 * LOCATION and DESCRIPTION as Noctua writes them for an event with a meeting
 * address: the room first, then the address; the address on its own last line
 * of the notes. Outlook, Google and Apple each read a different field, so the
 * address goes into both in addition to CONFERENCE.
 */
export function withConferenceText(
  location: string | null,
  description: string | null,
  url: string
): { location: string; description: string } {
  const room = location?.trim()
  const notes = description?.trim()
  const line = `${DESCRIPTION_LABEL}: ${url}`
  return {
    location: room ? `${room}, ${url}` : url,
    description: notes ? `${notes}\n\n${line}` : line
  }
}

/** Inverse of `withConferenceText`: the room and the notes as the user typed them. */
export function withoutConferenceText(
  location: string | null,
  description: string | null,
  url: string
): { location: string | null; description: string | null } {
  let room = location?.trim() ?? ''
  if (room === url) room = ''
  else if (room.endsWith(`, ${url}`)) room = room.slice(0, -url.length - 2).trimEnd()
  let notes = description?.trim() ?? ''
  const line = `${DESCRIPTION_LABEL}: ${url}`
  if (notes === line) notes = ''
  else if (notes.endsWith(`\n\n${line}`)) notes = notes.slice(0, -line.length - 2).trimEnd()
  return { location: room || null, description: notes || null }
}

// --- Jitsi room names ---------------------------------------------------------------------

const WORDS = [
  'Amber',
  'Birch',
  'Cedar',
  'Coral',
  'Dawn',
  'Ember',
  'Fern',
  'Frost',
  'Harbour',
  'Hazel',
  'Heron',
  'Iris',
  'Juniper',
  'Lark',
  'Linden',
  'Maple',
  'Meadow',
  'Mist',
  'Moss',
  'North',
  'Oak',
  'Owl',
  'Pebble',
  'Pine',
  'Quiet',
  'Rain',
  'Reed',
  'River',
  'Sage',
  'Stone',
  'Tide',
  'Willow'
] as const

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789' // 32 symbols, without look-alikes

/**
 * Room name for a new Jitsi meeting from 18 random bytes (144 bits): three
 * words for the eye and 26 characters that carry 130 of those bits, so the
 * name cannot be guessed. The caller supplies the bytes from a
 * cryptographic source.
 */
export function jitsiRoomName(random: Uint8Array): string {
  if (random.length < 18) throw new Error('jitsiRoomName needs 18 random bytes')
  const words = [0, 1, 2].map((i) => WORDS[random[i] % WORDS.length]).join('')
  let bits = 0n
  for (const byte of random.slice(0, 18)) bits = (bits << 8n) | BigInt(byte)
  let suffix = ''
  for (let i = 0; i < 26; i++) {
    suffix += ALPHABET[Number(bits & 31n)]
    bits >>= 5n
  }
  return `${words}-${suffix}`
}

/** Address of a new meeting on the user's Jitsi server; null if the server is not an https address. */
export function jitsiMeetingUrl(server: string, random: Uint8Array): string | null {
  const base = httpsAddress(server)
  if (!base) return null
  return new URL(jitsiRoomName(random), base.endsWith('/') ? base : `${base}/`).toString()
}

// --- Rooms from the settings ----------------------------------------------------------------

export interface MeetingRoom {
  name: string
  url: string
}

export const MAX_MEETING_ROOMS = 10
const MAX_ROOM_NAME = 80

/** The setting `meetings.rooms` as a list; null when the value is not a valid list. */
export function parseMeetingRooms(raw: string | null | undefined): MeetingRoom[] | null {
  if (raw === null || raw === undefined || raw === '') return []
  if (raw.length > 30_000) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!Array.isArray(parsed) || parsed.length > MAX_MEETING_ROOMS) return null
  const rooms: MeetingRoom[] = []
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null) return null
    const { name, url } = item as Record<string, unknown>
    if (typeof name !== 'string' || typeof url !== 'string') return null
    const clean = name.trim()
    if (clean === '' || clean.length > MAX_ROOM_NAME || httpsAddress(url) !== url) return null
    rooms.push({ name: clean, url })
  }
  return rooms
}

/** Host names the user set up themselves (Jitsi server, rooms): their links get a Join button. */
export function ownMeetingHosts(
  jitsiServer: string | null | undefined,
  rooms: string | null | undefined
): string[] {
  const hosts = new Set<string>()
  const jitsi = hostOfAddress(jitsiServer)
  if (jitsi) hosts.add(jitsi)
  for (const room of parseMeetingRooms(rooms) ?? []) {
    const host = hostOfAddress(room.url)
    if (host) hosts.add(host)
  }
  return [...hosts]
}
