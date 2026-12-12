import type Database from 'better-sqlite3-multiple-ciphers'
import { UserError } from '@shared/errors'
import type { SchedulingInfo } from '@shared/invitation-types'
import { listDelivery } from './delivery'
import { myAddresses, ownAddressOf } from './identity'
import { organizerOf } from './itip'
import { openProposals } from './invite-proposals'
import { guestAnswers } from './organizer-tools'
import { getCalAccount, getCalendar, serverSchedules, type CalObjectRow } from './repo'

// --- Scheduling context for the event editor ----------------------------------------------------------

function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

/**
 * Who am I for this event? New event / no organizer → I am the organizer;
 * otherwise the ORGANIZER of the stored event decides. If the event comes from
 * an invitation (REQUEST for the UID), that invitation is returned for the RSVP buttons.
 */
export function schedulingInfo(
  db: Database.Database,
  input: { calendarId: number; objectId?: number }
): SchedulingInfo {
  const cal = getCalendar(db, input.calendarId)
  if (!cal) throw new UserError('Kalender nicht gefunden', 'Calendar not found')
  const account = getCalAccount(db, cal.account_id)
  if (!account) throw new UserError('Kalender-Konto nicht gefunden', 'Calendar account not found')
  const mine = myAddresses(db)
  let organizerIsMe = true
  let invitation: SchedulingInfo['invitation'] = null
  let delivery: SchedulingInfo['delivery'] = []
  let answers: SchedulingInfo['answers'] = []
  let proposals: SchedulingInfo['proposals'] = []
  let sendWaiting = false
  if (input.objectId !== undefined) {
    const obj = db.prepare('SELECT * FROM cal_objects WHERE id = ?').get(input.objectId) as
      CalObjectRow | undefined
    if (obj) {
      const org = organizerOf(obj.ics)
      organizerIsMe = org === null || mine.has(org)
      if (organizerIsMe) {
        // Replies we sent as a guest are not part of what the organizer sees
        delivery = listDelivery(db, obj.uid)
          .filter((d) => d.method !== 'REPLY')
          .map((d) => ({
            email: d.recipient,
            channel: d.channel,
            state: d.state,
            code: d.code,
            reason: d.detail,
            at: d.updated_at,
            remindedAt: d.reminded_at
          }))
        answers = guestAnswers(db, obj.uid, obj.sequence)
        proposals = openProposals(db, obj, mine)
        sendWaiting =
          db
            .prepare('SELECT 1 FROM cal_itip_queue WHERE account_id = ? AND uid = ? LIMIT 1')
            .get(account.id, obj.uid) !== undefined
      }
      if (!organizerIsMe) {
        const row = db
          .prepare(
            `SELECT id, my_partstat FROM invitations
              WHERE uid = ? AND method = 'REQUEST' ORDER BY created_at DESC, id DESC LIMIT 1`
          )
          .get(obj.uid) as { id: number; my_partstat: string | null } | undefined
        if (row) invitation = { id: row.id, myPartstat: row.my_partstat }
      }
    }
  }
  return {
    accountId: account.id,
    autoSchedule: serverSchedules(account),
    serverHost: hostOf(account.server_url),
    delivery,
    sendWaiting,
    answers,
    proposals,
    ownAddress: ownAddressOf(db, account),
    myAddresses: [...mine],
    organizerIsMe,
    invitation
  }
}
