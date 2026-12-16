import { useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type {
  CalendarAttendee,
  CalendarEditScope,
  CalendarEventDetail,
  CalendarEventFields,
  CalendarSummary
} from '@shared/calendar-types'
import {
  classifyChanges,
  guestsBesidesOrganizer,
  notifyOption,
  saveAction,
  sendPreview,
  type DetailField
} from '@shared/send-preview'
import type { StringKey } from '@renderer/i18n/strings'
import { cleanIpcError, invoke } from '@renderer/lib/ipc'
import { useT } from '@renderer/lib/i18n'
import { toast } from '@renderer/stores/toast'
import { instanceKey, useCalendar } from '@renderer/stores/calendar'
import { usePaper } from '@renderer/stores/paper'
import { useOrgInfo } from '@renderer/queries/intel'
import {
  useCalendarEventActions,
  useCalendarEventDetail,
  useSchedulingInfo
} from '@renderer/queries/calendar'
import { ALARM_PRESETS, type AlarmChoice } from './alarms'
import { localWall } from './dates'
import {
  fieldsFromForm,
  formFromFields,
  validateForm,
  withStart,
  type EventForm
} from './event-form'
import { diffAttendees, myPartstat, normEmail } from './attendees'
import { AttendeesSection } from './AttendeesSection'
import { AvailabilityStrip } from './AvailabilityStrip'
import { CancelPrompt, SendUpdatePrompt } from './invite/FooterPrompts'
import { GuestMessage } from './invite/GuestMessage'
import { Icon } from './invite/Icons'
import type { Tracking } from './invite/tracking-text'
import { PublishPrompt, RemindPrompt } from './invite/OrganizerPrompts'
import { guestWords, saveLabelKey, willSend } from './invite/preview-text'
import { EncryptionNotice, SendPreviewLine } from './invite/SendPreviewLine'
import { DEFAULT_INVITE_SETTINGS, useInviteSettings } from './invite/useInviteSettings'
import { VideoCallField } from './invite/VideoCallField'
import { RepeatDetails, RepeatSelect } from './RecurrenceEditor'
import { diffFields, effectiveScope, needsScope, patchForScope } from './scope'
import { ScopeChoice } from './ScopeChoice'
import { CalendarSelect, EventTimeFields } from './TimeFields'

// Event editor as a side sheet next to the grid (same sheet-card language as
// Tasks/Waiting). New events fill the form directly, existing ones load the
// details first. Read-only calendars: all fields locked, no save/delete
// buttons. The calendar choice is fixed for existing events (backend cannot move them).
//
// One column: title, when, calendar, guests, availability, message to guests,
// location with video call, notes, then repeat, reminder and "show as" in a row.
// Above the buttons a line says who will be told what before anything is sent.

const ALARM_KEYS: Record<(typeof ALARM_PRESETS)[number]['id'], StringKey> = {
  none: 'cvAlarmNone',
  '0': 'cvAlarmAtStart',
  '5': 'cvAlarm5',
  '10': 'cvAlarm10',
  '15': 'cvAlarm15',
  '30': 'cvAlarm30',
  '60': 'cvAlarm60',
  '1440': 'cvAlarm1440'
}

function Field({
  label,
  changed,
  aside,
  children
}: {
  label: string
  /** The field differs from what guests have: shows the "changed" chip */
  changed?: boolean
  aside?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const t = useT()
  return (
    <div style={{ marginTop: 14 }}>
      <div className="flex items-baseline gap-2" style={{ marginBottom: 5 }}>
        <span className="mlabel" style={{ color: 'var(--muted)' }}>
          {label}
        </span>
        {changed && <span className="iv-chip-changed">{t('ivChanged')}</span>}
        {aside && <span className="iv-field-hint ml-auto">{aside}</span>}
      </div>
      {children}
    </div>
  )
}

type Prompt =
  | { kind: 'save-scope' }
  | { kind: 'ask'; scope: CalendarEditScope | null }
  | { kind: 'delete-scope' }
  | { kind: 'delete-confirm' }
  | { kind: 'cancel'; scope: CalendarEditScope | null }
  | { kind: 'remind'; emails: string[] }
  | { kind: 'publish' }

function EditorForm({
  detail,
  recurrenceId,
  initialForm,
  calendars,
  fromThread
}: {
  detail: CalendarEventDetail | null
  /** Occurrence through which the editor was opened (for scope 'this event') */
  recurrenceId: string | null
  initialForm: EventForm
  calendars: readonly CalendarSummary[]
  /** New event from a mail thread: these guests come from the thread */
  fromThread?: readonly CalendarAttendee[]
}): React.JSX.Element {
  const t = useT()
  const closeEditor = useCalendar((s) => s.closeEditor)
  const finishEditor = useCalendar((s) => s.finishEditor)
  const actions = useCalendarEventActions()
  const queryClient = useQueryClient()
  const [form, setForm] = useState(initialForm)
  // Base for the diff: the state at open time (later sync updates do not change it)
  const [baseline] = useState(() => detail?.fields ?? null)
  const [prompt, setPrompt] = useState<Prompt | null>(null)
  const [busy, setBusy] = useState(false)
  const [attendees, setAttendees] = useState<CalendarAttendee[]>(
    () => baseline?.attendees ?? [...(fromThread ?? [])]
  )
  // "Save without notifying": for this save only, gone when the editor closes
  const [silent, setSilent] = useState(false)
  const [message, setMessage] = useState('')
  const [answered, setAnswered] = useState<string | null>(null)
  const saveRef = useRef<HTMLButtonElement>(null)
  const info = useSchedulingInfo(form.calendarId, detail?.objectId ?? null).data
  const settings = useInviteSettings().data ?? DEFAULT_INVITE_SETTINGS
  const requireEncryption = useOrgInfo().data?.requireEncryption ?? false
  const mine = useMemo(() => new Set(info?.myAddresses ?? []), [info])
  const threadGuests = useMemo(
    () => (fromThread ? new Set(fromThread.map((a) => normEmail(a.email))) : undefined),
    [fromThread]
  )

  const readOnly = detail?.readOnly ?? false
  const recurring = detail?.recurring ?? false
  const error = validateForm(form)
  const writable = calendars.filter((c) => !c.readOnly && c.components.includes('VEVENT'))
  // Existing event: its calendar is fixed, even if it is not (or no longer) in the selection
  const selectable = detail ? calendars.filter((c) => c.id === detail.calendarId) : writable
  const canSave = !readOnly && !busy && error === null && form.calendarId !== null
  // Only the organizer changes guests; until the info is in, an existing event counts as foreign
  const organizerIsMe = info ? info.organizerIsMe : !detail
  const editableAttendees = !readOnly && !busy && organizerIsMe
  const canOrganize = organizerIsMe && !readOnly
  const baseAttendees = useMemo(() => baseline?.attendees ?? [], [baseline])
  const serverSends = info?.autoSchedule ?? false
  const diff = diffAttendees(baseAttendees, attendees)
  const organizer =
    baseline?.organizer ??
    (attendees.length > 0 && info?.ownAddress ? { email: info.ownAddress, name: null } : null)
  const myState =
    answered ?? myPartstat(baseAttendees, mine) ?? info?.invitation?.myPartstat ?? null

  // What this save changes and whom it reaches
  const next = fieldsFromForm(form, baseline, organizerIsMe ? attendees : undefined)
  const patch = baseline ? diffFields(baseline, next) : {}
  const changedKeys = Object.keys(patch)
  const changes = classifyChanges(changedKeys)
  // Everyone but the organizer hears of the change, also the user's other own addresses:
  // the main process sends to them as well (inviteRecipients), so the line and the prompt
  // must count them
  const others = (list: readonly string[]): string[] =>
    guestsBesidesOrganizer(list, organizer?.email ?? null)
  const names = useMemo(() => {
    const map = new Map<string, string>()
    for (const a of [...baseAttendees, ...attendees])
      if (a.name) map.set(normEmail(a.email), a.name)
    return map
  }, [baseAttendees, attendees])
  const guests = others(attendees.map((a) => normEmail(a.email)))
  const preview = sendPreview({
    existing: !!detail,
    organizerIsMe: canOrganize,
    serverSends,
    mode: settings.guestUpdates,
    silent,
    guests,
    added: others(diff.added),
    removed: others(diff.removed),
    ...changes
  })
  const sending = willSend(preview)
  // Nothing unsaved: the organizer tools act on the event as guests have it
  const unsaved = changedKeys.length > 0
  const tracking = useMemo<Tracking | null>(() => {
    if (!detail || !info || !info.organizerIsMe) return null
    return {
      objectId: detail.objectId,
      delivery: new Map(info.delivery.map((d) => [d.email, d])),
      answers: new Map(info.answers.map((a) => [a.email, a])),
      proposals: new Map(info.proposals.map((p) => [p.email, p])),
      waiting: info.sendWaiting,
      canSend: !readOnly && !info.autoSchedule && !info.sendWaiting && !unsaved,
      saveFirst: !readOnly && !info.autoSchedule && unsaved
    }
  }, [detail, info, readOnly, unsaved])
  const changed = (field: DetailField): boolean =>
    !!detail && canOrganize && guests.length > 0 && changes.detailFields.includes(field)

  const openInviteSettings = (): void => {
    usePaper.getState().setSetSel('calendars')
    usePaper.getState().setView('settings')
  }

  const fail = (err: unknown): void => {
    toast.error(
      t('cvSaveFailed', { err: cleanIpcError(err instanceof Error ? err.message : String(err)) })
    )
    setBusy(false)
  }

  const runSave = async (scope: CalendarEditScope | null, answer?: boolean): Promise<void> => {
    if (!canSave || form.calendarId === null) return
    setBusy(true)
    const notifyAttendees = notifyOption(preview, answer)
    const note = sending && notifyAttendees !== false ? message.trim() || null : null
    try {
      if (!detail || !baseline) {
        await actions.create(
          { ...next, calendarId: form.calendarId },
          { notifyAttendees, message: note }
        )
      } else if (changedKeys.length > 0) {
        const target = { recurring }
        const chosen = effectiveScope(target, scope)
        // Whole series + time change on one occurrence: carry the series start along
        let masterTime: CalendarEventFields['time'] | null = null
        if (recurring && chosen === 'all' && patch.time) {
          const master = await invoke('calendar:events:get', {
            objectId: detail.objectId,
            recurrenceId: null
          })
          masterTime = master.event.fields.time
        }
        await actions.update({
          objectId: detail.objectId,
          scope: chosen,
          recurrenceId: recurrenceId ?? detail.recurrenceId,
          patch: patchForScope(chosen, patch, {
            recurring,
            occurrenceTime: baseline.time,
            masterTime
          }),
          notifyAttendees,
          message: note
        })
      }
      finishEditor()
    } catch (err) {
      fail(err)
    }
  }

  const runDelete = async (
    scope: CalendarEditScope | null,
    opts: { notifyAttendees?: boolean; message?: string | null } = {}
  ): Promise<void> => {
    if (!detail || readOnly || busy) return
    setBusy(true)
    try {
      await actions.remove({
        objectId: detail.objectId,
        scope: effectiveScope({ recurring }, scope),
        recurrenceId: recurrenceId ?? detail.recurrenceId,
        ...opts
      })
      closeEditor()
    } catch (err) {
      fail(err)
    }
  }

  /** After the scope is known: ask about the update, or save. */
  const saveWithScope = (scope: CalendarEditScope | null): void => {
    if (preview.kind === 'ask') setPrompt({ kind: 'ask', scope })
    else void runSave(scope)
  }

  const onSaveClick = (): void => {
    if (!canSave || prompt) return
    if (detail && changedKeys.length === 0) closeEditor()
    else if (detail && needsScope({ recurring })) setPrompt({ kind: 'save-scope' })
    else saveWithScope(null)
  }

  // Guests who hear of a deletion: everyone the stored event invited
  const cancelGuests = others(baseAttendees.map((a) => normEmail(a.email)))
  const deleteWithScope = (scope: CalendarEditScope | null): void => {
    if (organizerIsMe && cancelGuests.length > 0) setPrompt({ kind: 'cancel', scope })
    else if (scope) void runDelete(scope)
    else setPrompt({ kind: 'delete-confirm' })
  }

  const runOrganizerTool = async (action: () => Promise<string>): Promise<void> => {
    setBusy(true)
    try {
      toast.info(await action())
      void queryClient.invalidateQueries({ queryKey: ['calendar', 'scheduling'] })
      setPrompt(null)
    } catch (err) {
      toast.error(
        t('otFailed', { reason: cleanIpcError(err instanceof Error ? err.message : String(err)) })
      )
    } finally {
      setBusy(false)
    }
  }

  const runRemind = (emails: string[], note: string | null): void => {
    if (!detail) return
    void runOrganizerTool(async () => {
      const res = await invoke('calendar:guests:remind', {
        objectId: detail.objectId,
        emails,
        message: note
      })
      return t('otReminderSent', { who: guestWords(res.reminded, names, t) })
    })
  }

  const runPublish = (to: string[], note: string | null): void => {
    if (!detail) return
    void runOrganizerTool(async () => {
      const res = await invoke('calendar:events:publish', {
        objectId: detail.objectId,
        to,
        message: note
      })
      return t('otInfoSent', { who: guestWords(res.sent, new Map(), t) })
    })
  }

  const closePrompt = (): void => {
    setPrompt(null)
    // Focus goes back to where the prompt came from
    requestAnimationFrame(() => saveRef.current?.focus())
  }

  return (
    <div
      className="sheet-card cal-editor flex min-h-0 flex-none flex-col"
      data-cal-modal
      role="complementary"
      aria-label={t(detail ? 'cvEditorEdit' : 'cvEditorNew')}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault()
          onSaveClick()
        }
      }}
    >
      <div
        className="flex flex-none items-baseline gap-2 border-b border-hairline"
        style={{ padding: '12px 18px 9px' }}
      >
        <span className="mlabel" style={{ letterSpacing: 0, color: 'var(--ac)' }}>
          {t(detail ? 'cvEditorEdit' : 'cvEditorNew')}
        </span>
        {readOnly && (
          <span
            className="mchip"
            style={{ border: '1px solid var(--hairline)', color: 'var(--muted)' }}
          >
            {t('calReadOnly')}
          </span>
        )}
        {detail?.pending && (
          <span className="mchip" style={{ color: 'var(--paper)', background: 'var(--ac)' }}>
            {t('cvPending')}
          </span>
        )}
        {changed('title') && <span className="iv-chip-changed">{t('ivChanged')}</span>}
        <button
          type="button"
          className="btn-bare hit-target ml-auto"
          aria-label={t('cvClose')}
          title={t('cvClose')}
          style={{ font: '500 var(--fs-md) var(--mono)', color: 'var(--muted)' }}
          onClick={closeEditor}
        >
          ×
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto" style={{ padding: '4px 18px 14px' }}>
        {fromThread && (
          <div className="ot-filled" role="note" data-testid="from-thread-note">
            <Icon name="info" />
            <span>
              {fromThread.length === 0
                ? t('otFilledIn0')
                : fromThread.length === 1
                  ? t('otFilledIn1')
                  : t('otFilledIn', { n: fromThread.length })}
            </span>
          </div>
        )}
        <fieldset disabled={readOnly || busy} className="cal-fieldset">
          <input
            autoFocus={!detail}
            type="text"
            className="cal-summary-input"
            placeholder={t('cvTitlePh')}
            aria-label={t('cvTitle')}
            value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
          />

          <Field label={t('cvWhen')}>
            <EventTimeFields form={form} onChange={setForm} />
          </Field>

          <Field label={t('cvCalendar')}>
            <CalendarSelect
              calendars={selectable}
              value={form.calendarId}
              onChange={(cid) => setForm({ ...form, calendarId: cid })}
              disabled={!!detail}
            />
            {detail && (
              <div className="mmeta" style={{ marginTop: 4, color: 'var(--faint)' }}>
                {t('cvCalendarFixed')}
              </div>
            )}
          </Field>
        </fieldset>

        {(organizerIsMe
          ? !readOnly || attendees.length > 0
          : attendees.length > 0 || !!organizer) && (
          <AttendeesSection
            attendees={attendees}
            baseline={baseAttendees}
            organizer={organizer}
            mine={mine}
            editable={editableAttendees}
            onChange={setAttendees}
            invitation={info?.invitation ?? null}
            myState={myState}
            tracking={tracking}
            fromThread={threadGuests}
            onRemind={(emails) => setPrompt({ kind: 'remind', emails })}
            onAnswered={(p) => {
              setAnswered(p)
              if (p === 'DECLINED') closeEditor()
            }}
          />
        )}

        {info && attendees.some((a) => !mine.has(a.email.toLowerCase())) && (
          <div style={{ marginTop: 10 }}>
            <AvailabilityStrip
              form={form}
              attendees={attendees}
              mine={mine}
              accountId={info.accountId}
              excludeObjectId={detail?.objectId ?? null}
              onMove={(startMs) => {
                const s = localWall(startMs)
                setForm(withStart(form, s.slice(0, 10), s.slice(11, 16)))
              }}
            />
          </div>
        )}

        {sending && !silent && (
          <GuestMessage value={message} onChange={setMessage} disabled={busy} />
        )}

        <fieldset disabled={readOnly || busy} className="cal-fieldset">
          <Field label={t('cvLocation')} changed={changed('place') || changed('link')}>
            <input
              type="text"
              className="paper-input"
              aria-label={t('cvLocation')}
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
            {(canOrganize || form.conference !== '') && (
              <VideoCallField
                value={form.conference}
                onChange={(conference) => setForm({ ...form, conference })}
                hasRoom={form.location.trim() !== ''}
                rooms={settings.rooms}
                jitsiServer={settings.jitsiServer}
                disabled={!canOrganize || busy}
                onSettings={openInviteSettings}
              />
            )}
          </Field>

          <Field label={t('cvDescription')} changed={changed('notes')}>
            <textarea
              className="paper-input"
              style={{
                minHeight: 84,
                resize: 'vertical',
                font: '400 var(--fs-sm)/1.5 var(--serif)'
              }}
              aria-label={t('cvDescription')}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>

          <div className="iv-details" style={{ marginTop: 14 }}>
            <div className="iv-details-row">
              <label>
                <span className="mlabel block" style={{ color: 'var(--muted)', marginBottom: 5 }}>
                  {t('cvRepeat')}
                </span>
                <RepeatSelect form={form} onChange={setForm} />
              </label>
              <label>
                <span className="mlabel block" style={{ color: 'var(--muted)', marginBottom: 5 }}>
                  {t('cvAlarm')}
                </span>
                <select
                  className="paper-input"
                  value={form.alarm}
                  onChange={(e) => setForm({ ...form, alarm: e.target.value as AlarmChoice })}
                >
                  {ALARM_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {t(ALARM_KEYS[p.id])}
                    </option>
                  ))}
                  {form.alarm === 'custom' && (
                    <option value="custom">
                      {t('cvAlarmCustom', { n: baseline?.alarms.length ?? 0 })}
                    </option>
                  )}
                </select>
              </label>
              <label>
                <span className="mlabel block" style={{ color: 'var(--muted)', marginBottom: 5 }}>
                  {t('cvShowAs')}
                </span>
                <select
                  className="paper-input"
                  value={form.transparency}
                  onChange={(e) =>
                    setForm({ ...form, transparency: e.target.value as EventForm['transparency'] })
                  }
                >
                  <option value="OPAQUE">{t('cvBusy')}</option>
                  <option value="TRANSPARENT">{t('cvFree')}</option>
                </select>
              </label>
            </div>
            <RepeatDetails form={form} onChange={setForm} customText={form.recCustom} />
          </div>
        </fieldset>
      </div>

      <div className="flex-none border-t border-hairline" style={{ padding: '10px 18px 12px' }}>
        {error && (
          <div
            style={{ font: '400 var(--fs-xs) var(--mono)', color: 'var(--ac)', marginBottom: 8 }}
          >
            {error === 'endBeforeStart'
              ? t('cvErrEnd')
              : error === 'invalidUntil'
                ? t('cvErrUntil')
                : t('cvErrTime')}
          </div>
        )}
        {prompt?.kind === 'save-scope' && (
          <ScopeChoice
            kind="edit"
            busy={busy}
            onChoose={saveWithScope}
            onCancel={() => setPrompt(null)}
          />
        )}
        {prompt?.kind === 'ask' && preview.kind === 'ask' && (
          <SendUpdatePrompt
            fields={preview.fields}
            guests={preview.to}
            names={names}
            busy={busy}
            onSend={() => void runSave(prompt.scope, true)}
            onSilent={() => void runSave(prompt.scope, false)}
            onCancel={closePrompt}
            onSettings={openInviteSettings}
          />
        )}
        {prompt?.kind === 'delete-scope' && (
          <ScopeChoice
            kind="delete"
            busy={busy}
            onChoose={deleteWithScope}
            onCancel={() => setPrompt(null)}
          />
        )}
        {prompt?.kind === 'cancel' && (
          <CancelPrompt
            guests={cancelGuests}
            names={names}
            scope={effectiveScope({ recurring }, prompt.scope)}
            serverSends={serverSends}
            busy={busy}
            onNotify={(note) =>
              void runDelete(
                prompt.scope,
                serverSends ? {} : { notifyAttendees: true, message: note }
              )
            }
            onSilent={() => void runDelete(prompt.scope, { notifyAttendees: false })}
            onKeep={closePrompt}
          />
        )}
        {prompt?.kind === 'remind' && (
          <RemindPrompt
            emails={prompt.emails}
            names={names}
            busy={busy}
            onSend={(note) => runRemind(prompt.emails, note)}
            onCancel={closePrompt}
          />
        )}
        {prompt?.kind === 'publish' && (
          <PublishPrompt
            guests={new Set([...guests, ...mine])}
            busy={busy}
            onSend={runPublish}
            onCancel={closePrompt}
          />
        )}
        {prompt?.kind === 'delete-confirm' && (
          <div className="flex items-center gap-3">
            <span style={{ font: '400 var(--fs-sm) var(--serif)', fontStyle: 'italic' }}>
              {t('cvDeleteConfirm')}
            </span>
            <button
              type="button"
              className="ink-btn iv-danger-btn"
              disabled={busy}
              onClick={() => void runDelete(null)}
            >
              {t('cvDelete')}
            </button>
            <button type="button" className="text-btn" onClick={() => setPrompt(null)}>
              {t('cancel')}
            </button>
          </div>
        )}
        {prompt === null && (
          <>
            {!readOnly && sending && !silent && requireEncryption && <EncryptionNotice />}
            {!readOnly && (
              <SendPreviewLine
                preview={preview}
                names={names}
                from={organizer?.email ?? info?.ownAddress ?? null}
                serverHost={info?.serverHost ?? ''}
                existing={!!detail}
                silent={silent}
                canSilence={sending && preview.kind !== 'ask'}
                onSilent={setSilent}
              />
            )}
            <div className="flex flex-wrap items-center gap-3">
              {!readOnly && (
                <button
                  ref={saveRef}
                  type="button"
                  className="ink-btn"
                  disabled={!canSave}
                  onClick={onSaveClick}
                >
                  {t(saveLabelKey(saveAction(preview)))}
                  <span style={{ opacity: 0.6 }}>⌘↵</span>
                </button>
              )}
              <button type="button" className="text-btn" onClick={closeEditor}>
                {readOnly ? t('cvClose') : t('cancel')}
              </button>
              {detail && canOrganize && !unsaved && (
                <button
                  type="button"
                  className="text-btn"
                  disabled={busy}
                  onClick={() => setPrompt({ kind: 'publish' })}
                  data-testid="send-as-information"
                >
                  {t('otInfoOpen')}
                </button>
              )}
              {detail && !readOnly && (
                <button
                  type="button"
                  className="text-btn"
                  style={{ marginLeft: 'auto', color: 'var(--danger)' }}
                  disabled={busy}
                  onClick={() =>
                    recurring ? setPrompt({ kind: 'delete-scope' }) : deleteWithScope(null)
                  }
                >
                  {t('cvDelete')}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Skeleton({ text, onClose }: { text: string; onClose: () => void }): React.JSX.Element {
  const t = useT()
  return (
    <div className="sheet-card cal-editor flex flex-none flex-col" data-cal-modal>
      <div
        className="flex items-baseline border-b border-hairline"
        style={{ padding: '12px 18px 9px' }}
      >
        <span className="mlabel" style={{ color: 'var(--ac)' }}>
          {t('cvEditorEdit')}
        </span>
        <button
          type="button"
          className="btn-bare hit-target ml-auto"
          aria-label={t('cvClose')}
          style={{ font: '500 var(--fs-md) var(--mono)', color: 'var(--muted)' }}
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <div className="mmeta" style={{ padding: 18 }}>
        {text}
      </div>
    </div>
  )
}

function ExistingEditor({
  objectId,
  recurrenceId,
  calendars
}: {
  objectId: number
  recurrenceId: string | null
  calendars: readonly CalendarSummary[]
}): React.JSX.Element {
  const t = useT()
  const closeEditor = useCalendar((s) => s.closeEditor)
  const q = useCalendarEventDetail(objectId, recurrenceId)
  if (q.isError) {
    // e.g. "Event not found": deleted, declined or replaced by a sync while the editor was open
    const reason = cleanIpcError(q.error instanceof Error ? q.error.message : String(q.error))
    return <Skeleton text={`${t('cvLoadFailed')} ${reason}`} onClose={closeEditor} />
  }
  if (!q.data) return <Skeleton text={t('cvLoading')} onClose={closeEditor} />
  return (
    <EditorForm
      key={instanceKey(objectId, recurrenceId)}
      detail={q.data}
      recurrenceId={recurrenceId}
      initialForm={formFromFields(q.data.fields, q.data.calendarId)}
      calendars={calendars}
    />
  )
}

/** Root: picks the new or edit form depending on the target. */
export function EventEditor({
  calendars
}: {
  calendars: readonly CalendarSummary[]
}): React.JSX.Element | null {
  const editor = useCalendar((s) => s.editor)
  if (!editor) return null
  if (editor.kind === 'new') {
    return (
      <EditorForm
        key={`new-${editor.rev}`}
        detail={null}
        recurrenceId={null}
        initialForm={editor.form}
        calendars={calendars}
        fromThread={editor.fromThread}
      />
    )
  }
  return (
    <ExistingEditor
      key={instanceKey(editor.objectId, editor.recurrenceId)}
      objectId={editor.objectId}
      recurrenceId={editor.recurrenceId}
      calendars={calendars}
    />
  )
}
