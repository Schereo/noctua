import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import MailComposer from 'nodemailer/lib/mail-composer'
import type Mail from 'nodemailer/lib/mailer'
import type { CalendarEventInput } from '@shared/calendar-types'
import { accountSecretKey } from '@main/auth/providers'
import { setSecret } from '@main/auth/secrets'
import { setItipMailer, type ItipMail } from '@main/calendar/mailer'
import { flushItipQueue } from '@main/calendar/organizer'
import { createEvent, setCalendarChangedHandler } from '@main/calendar/service'
import { setSetting } from '@main/db'
import { sendMail } from '@main/smtp/sender'
import { closeTestDb, createTestDb, seedAccount } from '../helpers/db'
import { validateItip } from '../helpers/ics-validate'

/**
 * The invitation as it goes onto the wire (RFC 6047): the event service
 * queues it, the real SMTP sender builds the message, and the MIME tree is
 * read back from the raw bytes. Clients show answer buttons only when the
 * calendar part is an alternative of the body with a `method` parameter that
 * equals METHOD inside; an .ics that is only attached is treated as a file.
 */

const { transportSendMail } = vi.hoisted(() => ({ transportSendMail: vi.fn(async () => {}) }))

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({ sendMail: transportSendMail, close: vi.fn() }))
  }
}))

interface Part {
  type: string
  params: Record<string, string>
  headers: Record<string, string>
  body: Buffer
  children: Part[]
}

function parsePart(raw: string): Part {
  const split = raw.indexOf('\r\n\r\n')
  const head = raw.slice(0, split).replace(/\r\n[ \t]+/g, ' ')
  const text = raw.slice(split + 4)
  const headers: Record<string, string> = {}
  for (const line of head.split('\r\n')) {
    const i = line.indexOf(':')
    headers[line.slice(0, i).toLowerCase()] = line.slice(i + 1).trim()
  }
  const [type, ...rest] = (headers['content-type'] ?? 'text/plain').split(';').map((s) => s.trim())
  const params: Record<string, string> = {}
  for (const p of rest) {
    const i = p.indexOf('=')
    params[p.slice(0, i).toLowerCase()] = p.slice(i + 1).replace(/^"|"$/g, '')
  }
  const children: Part[] = []
  if (type.startsWith('multipart/')) {
    const pieces = text.split(`--${params.boundary}`)
    for (const piece of pieces.slice(1, -1))
      children.push(parsePart(piece.replace(/^\r\n/, '').replace(/\r\n$/, '')))
  }
  const encoding = (headers['content-transfer-encoding'] ?? '7bit').toLowerCase()
  const body =
    encoding === 'base64'
      ? Buffer.from(text.replace(/\s+/g, ''), 'base64')
      : encoding === 'quoted-printable'
        ? Buffer.from(
            text
              .replace(/=\r\n/g, '')
              .replace(/=([0-9A-F]{2})/g, (_m, hex: string) =>
                String.fromCharCode(parseInt(hex, 16))
              ),
            'latin1'
          )
        : Buffer.from(text, 'utf8')
  return { type: type.toLowerCase(), params, headers, body, children }
}

const shape = (p: Part): unknown =>
  p.children.length > 0 ? [p.type, p.children.map(shape)] : p.type

const ME = 'me@mail.example.com'
let db: Database.Database
let mailAccount: number
let calAccount: number
let calId: number
let queued: Array<{ account: number; mail: ItipMail }>

beforeEach(() => {
  db = createTestDb()
  mailAccount = seedAccount(db, { email: ME })
  setSecret(accountSecretKey(mailAccount), 'passwort')
  calAccount = Number(
    db
      .prepare(
        `INSERT INTO cal_accounts (name, server_url, home_url, username, mail_account_id, created_at)
         VALUES ('T', 'https://x.test/', 'https://x.test/cal/', 'me', ?, 1)`
      )
      .run(mailAccount).lastInsertRowid
  )
  calId = Number(
    db
      .prepare(
        `INSERT INTO calendars (account_id, url, display_name, components)
         VALUES (?, 'https://x.test/cal/p/', 'Privat', 'VEVENT')`
      )
      .run(calAccount).lastInsertRowid
  )
  queued = []
  setItipMailer((account, mail) => queued.push({ account, mail }))
  setCalendarChangedHandler(() => {})
})
afterEach(() => {
  setItipMailer(null)
  setCalendarChangedHandler(() => {})
  closeTestDb(db)
  transportSendMail.mockClear()
})

const input = (): CalendarEventInput => ({
  calendarId: calId,
  summary: 'Größenplanung „Q3“',
  location: 'Büro',
  description: null,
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
  attendees: ['bob@partner.example.net', 'carla@partner.example.net'].map((email) => ({
    email,
    name: null,
    role: 'REQ-PARTICIPANT' as const,
    partstat: 'NEEDS-ACTION' as const,
    rsvp: true,
    cutype: 'INDIVIDUAL' as const
  })),
  organizer: null
})

/** Creates the event, lets the queue hand the mail over, sends it as index.ts does. */
async function wire(): Promise<{ root: Part; headers: Record<string, string>; mail: ItipMail }> {
  createEvent(input(), db, { now: Date.UTC(2027, 0, 5, 9), newUid: () => 'mime@noctua' })
  db.prepare('DELETE FROM cal_pending_ops').run()
  flushItipQueue(db, calAccount)
  const { account, mail } = queued[0]
  await sendMail(db, {
    accountId: account,
    to: mail.to,
    cc: [],
    subject: mail.subject,
    textBody: mail.text,
    ...(mail.html ? { htmlDocument: mail.html } : {}),
    icalEvent: { method: mail.method, content: mail.ics }
  })
  const options = transportSendMail.mock.calls[0][0] as Mail.Options
  expect(options.raw).toBeUndefined() // not wrapped in PGP or S/MIME
  const raw = (await new MailComposer(options).compile().build()).toString('utf8')
  const root = parsePart(raw)
  return { root, headers: root.headers, mail }
}

describe('invitation mail on the wire', () => {
  it('carries the calendar part as an alternative of the body, plus an .ics attachment', async () => {
    const { root } = await wire()
    expect(shape(root)).toEqual([
      'multipart/mixed',
      [['multipart/alternative', ['text/plain', 'text/html', 'text/calendar']], 'application/ics']
    ])
    const attachment = root.children[1]
    expect(attachment.headers['content-disposition']).toMatch(
      /^attachment; filename="?invite\.ics"?$/
    )
  })

  it('declares the method and UTF-8, and transports the iCalendar text unchanged', async () => {
    const { root, mail } = await wire()
    const calendar = root.children[0].children[2]
    expect(calendar.params.method).toBe('REQUEST')
    expect(calendar.params.charset?.toLowerCase()).toBe('utf-8')
    const decoded = calendar.body.toString('utf8')
    // Mail transport may add a final line break; nothing else may differ
    expect(decoded.replace(/(\r\n)+$/, '\r\n')).toBe(mail.ics)
    expect(validateItip(mail.ics, { method: 'REQUEST', from: ME })).toEqual([])
    expect(root.children[1].body.toString('utf8').replace(/(\r\n)+$/, '\r\n')).toBe(mail.ics)
  })

  it('is sent from the organizer to every guest in one mail', async () => {
    const { headers } = await wire()
    expect(headers.from).toContain(ME)
    expect(headers.to).toContain('bob@partner.example.net')
    expect(headers.to).toContain('carla@partner.example.net')
    expect(transportSendMail).toHaveBeenCalledTimes(1)
  })

  it('sends the designed HTML as a complete document, with nothing loaded from outside', async () => {
    const { root, mail } = await wire()
    const html = root.children[0].children[1].body.toString('utf8')
    expect(html).toMatch(/^<!DOCTYPE html>/i)
    expect(html).toContain('Größenplanung „Q3“')
    expect(html).not.toMatch(/<script|<img|<link|src=|url\(/i)
    expect(mail.text).toContain('Größenplanung „Q3“')
  })

  it('keeps the mail as designed when the account has a signature', async () => {
    setSetting(
      `sig.${mailAccount}`,
      JSON.stringify({ blocks: ['name'], values: { name: 'Lena' }, img: false })
    )
    const { root } = await wire()
    expect(shape(root)).toEqual([
      'multipart/mixed',
      [['multipart/alternative', ['text/plain', 'text/html', 'text/calendar']], 'application/ics']
    ])
    // The invitation names the organizer itself; the signature is for letters
    const [text, html] = root.children[0].children
    expect(text.body.toString('utf8')).not.toContain('Lena')
    expect(html.body.toString('utf8')).not.toContain('Lena')
  })
})
