import type Database from 'better-sqlite3-multiple-ciphers'
import { UserError } from '@shared/errors'
import { recordQueuedMail } from './delivery'

/**
 * Sending iMIP messages (RFC 6047) via the outbox. The outbox is plugged in by the
 * main bootstrap (`setItipMailer`) — this keeps the calendar module
 * testable without SMTP/Electron. Every message is multipart/alternative
 * (text, HTML and text/calendar; method=…) plus an .ics attachment (nodemailer `icalEvent`).
 */

export interface ItipMail {
  /** UID of the event the message is about */
  uid: string
  to: string[]
  subject: string
  text: string
  /** Complete HTML document of the mail (see invite-mail.ts); null sends text and calendar only */
  html: string | null
  method: 'REPLY' | 'REQUEST' | 'CANCEL' | 'COUNTER' | 'DECLINECOUNTER' | 'PUBLISH'
  ics: string
}

/** Queues the mail for sending. Returns the outbox id, by which the send result is reported. */
export type ItipMailer = (mailAccountId: number, mail: ItipMail) => number | void

let mailer: ItipMailer | null = null

export function setItipMailer(fn: ItipMailer | null): void {
  mailer = fn
}

export function itipMailerReady(): boolean {
  return mailer !== null
}

/** Hands the mail to the outbox and notes it as queued for each recipient. */
export function sendItipMail(db: Database.Database, mailAccountId: number, mail: ItipMail): void {
  if (!mailer)
    throw new UserError(
      'iMIP-Versand ist nicht eingerichtet',
      'Sending invitations by email is not set up'
    )
  const outboxId = mailer(mailAccountId, mail)
  // Delivery is followed per guest for what guests and organizers answer to.
  // A proposal, its refusal and an event sent for information are single mails.
  const { method } = mail
  if (method === 'REQUEST' || method === 'CANCEL' || method === 'REPLY')
    recordQueuedMail(db, { uid: mail.uid, method, to: mail.to }, outboxId ?? null)
}
