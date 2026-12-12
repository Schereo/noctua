import type Database from 'better-sqlite3-multiple-ciphers'
import { UserError } from '@shared/errors'
import { defaultEditContext, type EditContext } from './edit'
import { findObjectByUid, isOutdated, requireInvitation } from './invitations'
import { organizerOf } from './itip'
import { deleteEventInTx, notifyCalendarWrite } from './service'

// --- Apply cancellation ---------------------------------------------------------------------------------

/**
 * "Remove from calendar" after a cancellation (CANCEL). Only if the organizer
 * of the stored event is the organizer of the cancellation (otherwise anyone could
 * "cancel" other people's events) and the cancellation is not outdated.
 */
export function removeCancelledEvent(
  db: Database.Database,
  invitationId: number,
  ctx: EditContext = defaultEditContext()
): void {
  const row = requireInvitation(db, invitationId)
  if (row.method !== 'CANCEL') throw new UserError('Keine Absage', 'Not a cancellation')
  const obj = findObjectByUid(db, row.uid)
  if (!obj) {
    db.prepare(`UPDATE invitations SET state = 'removed' WHERE id = ?`).run(row.id)
    return
  }
  const storedOrganizer = organizerOf(obj.ics)
  if (!storedOrganizer || !row.organizer || storedOrganizer !== row.organizer.toLowerCase()) {
    throw new UserError(
      'Der Absender der Absage ist nicht der Organisator des Termins',
      'The cancellation was not sent by the event organizer'
    )
  }
  if (isOutdated(db, row, obj))
    throw new UserError('Diese Absage ist nicht mehr aktuell', 'This cancellation is out of date')
  const recurring = row.recurrence_id !== null && /RRULE|RDATE/i.test(obj.ics)
  const cal = db.transaction(() => {
    const affected = deleteEventInTx(
      obj.id,
      recurring ? 'this' : 'all',
      recurring ? row.recurrence_id : null,
      db,
      ctx,
      { notifyAttendees: false }
    )
    db.prepare(`UPDATE invitations SET state = 'removed' WHERE uid = ? AND method = 'CANCEL'`).run(
      row.uid
    )
    return affected
  })()
  notifyCalendarWrite(cal)
}
