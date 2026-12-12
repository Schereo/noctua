import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import { meetingFromThread, meetingTitle } from '@main/calendar/meeting-from-thread'
import { closeTestDb, createTestDb, seedAccount, seedFolder } from '../helpers/db'

let db: Database.Database
let account: number
let folder: number
let calId: number
let uid = 0

const p = (address: string, name = ''): { address: string; name: string } => ({ address, name })

function mail(m: {
  subject: string
  from: [string, string?]
  to?: Array<{ address: string; name: string }>
  cc?: Array<{ address: string; name: string }>
  list?: boolean
  date: number
}): void {
  uid += 1
  db.prepare(
    `INSERT INTO messages (account_id, folder_id, uid, thread_key, subject, from_addr, from_name,
       to_json, cc_json, list_unsubscribe, date)
     VALUES (?, ?, ?, 'thread-1', ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    account,
    folder,
    uid,
    m.subject,
    m.from[0],
    m.from[1] ?? null,
    JSON.stringify(m.to ?? []),
    JSON.stringify(m.cc ?? []),
    m.list ? 1 : 0,
    m.date
  )
}

beforeEach(() => {
  db = createTestDb()
  account = seedAccount(db, { email: 'me@mail.example.com' })
  folder = seedFolder(db, account, '\\Inbox')
  const cal = Number(
    db
      .prepare(
        `INSERT INTO cal_accounts (name, server_url, home_url, username, mail_account_id, created_at)
         VALUES ('T', 'https://x.test/', 'https://x.test/cal/', 'me', ?, 1)`
      )
      .run(account).lastInsertRowid
  )
  calId = Number(
    db
      .prepare(
        `INSERT INTO calendars (account_id, url, display_name, components)
         VALUES (?, 'https://x.test/cal/p/', 'Work', 'VEVENT')`
      )
      .run(cal).lastInsertRowid
  )
})
afterEach(() => closeTestDb(db))

describe('schedule a meeting from a thread', () => {
  it('strips reply and forward prefixes from the title', () => {
    expect(meetingTitle('Re: AW: Fwd: Harbour plan')).toBe('Harbour plan')
    expect(meetingTitle('WG: Re[2]: Budget')).toBe('Budget')
    expect(meetingTitle('Review of: the plan')).toBe('Review of: the plan')
    expect(meetingTitle(null)).toBe('')
  })

  it('takes everyone in the thread except me, lists and machine senders', () => {
    mail({
      subject: 'Harbour plan',
      from: ['ana@partner.example.net', 'Ana Berg'],
      to: [p('me@mail.example.com', 'Me'), p('sven@partner.example.net')],
      cc: [p('lea@partner.example.net', 'Lea')],
      date: 1
    })
    mail({
      subject: 'Re: Harbour plan',
      from: ['me@mail.example.com'],
      to: [p('ANA@partner.example.net'), p('sven@partner.example.net', 'Sven Ohm')],
      date: 2
    })
    mail({
      subject: 'Re: Harbour plan',
      from: ['tom@partner.example.net', 'Tom'],
      to: [p('harbour-list@lists.example.org')],
      list: true,
      date: 3
    })
    mail({ subject: 'Re: Harbour plan', from: ['no-reply@tool.example.org'], date: 4 })
    const draft = meetingFromThread(db, 'thread-1')
    expect(draft).toEqual({
      summary: 'Harbour plan',
      attendees: [
        { email: 'ana@partner.example.net', name: 'Ana Berg' },
        { email: 'sven@partner.example.net', name: 'Sven Ohm' },
        { email: 'lea@partner.example.net', name: 'Lea' },
        { email: 'tom@partner.example.net', name: 'Tom' }
      ],
      calendarId: calId
    })
  })

  it('ignores broken recipient data and unknown threads', () => {
    db.prepare(
      `INSERT INTO messages (account_id, folder_id, uid, thread_key, subject, from_addr, to_json, date)
       VALUES (?, ?, 99, 'thread-1', 'Hi', 'ana@partner.example.net', 'not json', 1)`
    ).run(account, folder)
    expect(meetingFromThread(db, 'thread-1')?.attendees).toEqual([
      { email: 'ana@partner.example.net', name: null }
    ])
    expect(meetingFromThread(db, 'nope')).toBeNull()
  })
})
