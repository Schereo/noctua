import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3-multiple-ciphers'
import ICAL from 'ical.js'
import { parseMail } from '@main/mail/parser'
import { storeBody, upsertEnvelope } from '@main/mail/ingest'
import { getInvitationsForMessage, respondToInvitation } from '@main/calendar/invitations'
import { setItipMailer, type ItipMail } from '@main/calendar/mailer'
import { setCalendarChangedHandler } from '@main/calendar/service'
import { closeTestDb, createTestDb, makeEnvelope, seedAccount, seedFolder } from '../helpers/db'
import { nextcloudRequest, rawInviteMail } from './invite-fixtures'

// "Answer as": which of the user's addresses answers, and which account sends.

const BOB = 'bob@mail.example.com'
const WORK = 'bob@work.example.net'
const LIST = 'team@lists.example.org'

let db: Database.Database
let bobAccount: number
let workAccount: number
let folder: number
let sent: Array<{ account: number; mail: ItipMail }>
let uidSeq = 900

beforeEach(() => {
  db = createTestDb()
  bobAccount = seedAccount(db, { email: BOB })
  workAccount = seedAccount(db, { email: WORK })
  folder = seedFolder(db, bobAccount, '\\Inbox')
  const calAccount = Number(
    db
      .prepare(
        `INSERT INTO cal_accounts (name, server_url, home_url, username, mail_account_id, created_at)
         VALUES ('T', 'https://x.test/', 'https://x.test/cal/', ?, ?, 1)`
      )
      .run(BOB, bobAccount).lastInsertRowid
  )
  db.prepare(
    `INSERT INTO calendars (account_id, url, display_name, components)
     VALUES (?, 'https://x.test/cal/p/', 'Privat', 'VEVENT')`
  ).run(calAccount)
  sent = []
  setItipMailer((account, mail) => {
    sent.push({ account, mail })
  })
  setCalendarChangedHandler(() => {})
})
afterEach(() => {
  setItipMailer(null)
  closeTestDb(db)
})

async function ingest(ics: string, to: string): Promise<number> {
  uidSeq += 1
  const env = upsertEnvelope(
    db,
    bobAccount,
    folder,
    makeEnvelope({
      uid: uidSeq,
      messageId: `<a${uidSeq}@t>`,
      fromAddr: 'alice@cloud.example.org',
      to: [{ name: null, address: to }]
    })
  )!
  storeBody(db, env.messageId, await parseMail(Buffer.from(rawInviteMail(ics, 'REQUEST'))))
  return env.messageId
}

const view = (messageId: number): ReturnType<typeof getInvitationsForMessage>[number] =>
  getInvitationsForMessage(db, messageId)[0]

function replyAttendee(mail: ItipMail): ICAL.Property {
  const ev = new ICAL.Component(ICAL.parse(mail.ics)).getFirstSubcomponent('vevent')!
  const all = ev.getAllProperties('attendee')
  expect(all).toHaveLength(1)
  return all[0]
}

/** The same invitation, sent to a list: none of the guests is the user. */
const viaList = nextcloudRequest.replace(
  'ATTENDEE;CN=Bob Mensch;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;ROLE=REQ-PARTICIPANT;CUTYPE=INDIVIDUAL:mailto:bob@mail.example.com',
  `ATTENDEE;CN=Team;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CUTYPE=GROUP:mailto:${LIST}`
)

describe('answer as', () => {
  it('answers as the invited address and offers the other accounts', async () => {
    const inv = view(await ingest(nextcloudRequest, BOB))
    expect(inv.answerAs).toEqual({
      address: BOB,
      invited: true,
      through: null,
      choices: [BOB, WORK]
    })
  })

  it('tells which guest address the mail went to when the user is not a guest', async () => {
    const inv = view(await ingest(viaList, LIST))
    expect(inv.answerAs).toMatchObject({ address: BOB, invited: false, through: LIST })
    // The list itself is never a choice: an answer as it would speak for everyone on it
    expect(inv.answerAs!.choices).toEqual([BOB, WORK])
  })

  it('sends the answer under the chosen address, from the account that owns it', async () => {
    const messageId = await ingest(viaList, LIST)
    respondToInvitation(db, {
      invitationId: view(messageId).id,
      partstat: 'ACCEPTED',
      answerAs: WORK
    })
    expect(sent).toHaveLength(1)
    expect(sent[0].account).toBe(workAccount)
    const att = replyAttendee(sent[0].mail)
    expect(String(att.getFirstValue()).toLowerCase()).toBe(`mailto:${WORK}`)
    expect(att.getParameter('partstat')).toBe('ACCEPTED')
    expect(att.getParameter('sent-by')).toBeUndefined()
    // The card shows the chosen address from now on
    expect(view(messageId).answerAs!.address).toBe(WORK)
  })

  it('answers again when only the address changed', async () => {
    const messageId = await ingest(viaList, LIST)
    const id = view(messageId).id
    respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED' })
    respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED' })
    expect(sent).toHaveLength(1)
    respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED', answerAs: WORK })
    expect(sent).toHaveLength(2)
  })

  it('refuses an address that is not the user’s, the list included', async () => {
    const id = view(await ingest(viaList, LIST)).id
    for (const address of [LIST, 'carla@mail.example.com'])
      expect(() =>
        respondToInvitation(db, { invitationId: id, partstat: 'ACCEPTED', answerAs: address })
      ).toThrow(/Adresse/)
    expect(sent).toHaveLength(0)
  })

  it('names the sending account with SENT-BY when the invited address has no mail account', async () => {
    // A calendar address of the user that no mail account sends from
    db.prepare(`UPDATE cal_accounts SET user_addresses = ?`).run(
      JSON.stringify(['mailto:bob.cal@cloud.example.org'])
    )
    const ics = nextcloudRequest.replace(
      'mailto:bob@mail.example.com',
      'mailto:bob.cal@cloud.example.org'
    )
    const messageId = await ingest(ics, 'bob.cal@cloud.example.org')
    expect(view(messageId).answerAs).toMatchObject({
      address: 'bob.cal@cloud.example.org',
      invited: true
    })
    respondToInvitation(db, { invitationId: view(messageId).id, partstat: 'TENTATIVE' })
    expect(sent[0].account).toBe(bobAccount)
    const att = replyAttendee(sent[0].mail)
    expect(String(att.getFirstValue())).toBe('mailto:bob.cal@cloud.example.org')
    expect(String(att.getParameter('sent-by')).toLowerCase()).toBe(`mailto:${BOB}`)
  })
})
