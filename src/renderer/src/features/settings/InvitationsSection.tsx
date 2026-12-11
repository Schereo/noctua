import { useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { CalendarAccountSummary } from '@shared/calendar-types'
import { httpsAddress, MAX_MEETING_ROOMS, type MeetingRoom } from '@shared/conference'
import { cleanIpcError, invoke } from '@renderer/lib/ipc'
import { useT } from '@renderer/lib/i18n'
import { toast } from '@renderer/stores/toast'
import { useCalendarAccounts } from '@renderer/queries/calendar'
import {
  DEFAULT_INVITE_SETTINGS,
  useInviteSettings,
  useSaveInviteSetting
} from '@renderer/features/calendar/invite/useInviteSettings'

// Settings › Calendars & contacts › Invitations: who sends them (per calendar
// account), what happens to changes guests can see, and video calls.

function Radio({
  name,
  checked,
  disabled,
  label,
  sub,
  onChange
}: {
  name: string
  checked: boolean
  disabled?: boolean
  label: string
  sub: string
  onChange: () => void
}): React.JSX.Element {
  return (
    <label className="iv-radio" data-disabled={disabled ?? false}>
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChange} />
      <span>
        {label}
        <span className="iv-radio-sub">{sub}</span>
      </span>
    </label>
  )
}

function SenderChoice({ account }: { account: CalendarAccountSummary }): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const name = useId()
  const set = (sender: 'server' | 'noctua'): void => {
    void invoke('calendar:accounts:setInvitationSender', { accountId: account.id, sender })
      .then(() =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: ['calendar:accounts'] }),
          queryClient.invalidateQueries({ queryKey: ['calendar'] })
        ])
      )
      .catch((err: unknown) =>
        toast.error(cleanIpcError(err instanceof Error ? err.message : String(err)))
      )
  }
  return (
    <fieldset style={{ marginBottom: 10 }}>
      <legend className="iv-set-account">{account.name}</legend>
      <Radio
        name={name}
        checked={account.invitationSender === 'server'}
        disabled={!account.autoSchedule}
        label={t('ivSetSenderServer')}
        sub={account.autoSchedule ? t('ivSetSenderServerSub') : t('ivSetSenderServerOff')}
        onChange={() => set('server')}
      />
      <Radio
        name={name}
        checked={account.invitationSender === 'noctua'}
        label={t('ivSetSenderNoctua')}
        sub={t('ivSetSenderNoctuaSub')}
        onChange={() => set('noctua')}
      />
    </fieldset>
  )
}

function JitsiServer({
  value,
  onSave
}: {
  value: string | null
  onSave: (value: string) => void
}): React.JSX.Element {
  const t = useT()
  const id = useId()
  const helpId = useId()
  const [text, setText] = useState(value ?? '')
  const [error, setError] = useState(false)
  const commit = (): void => {
    const clean = text.trim()
    const url = clean === '' ? '' : httpsAddress(clean)
    setError(url === null)
    if (url !== null && url !== (value ?? '')) onSave(url)
  }
  return (
    <div>
      <label htmlFor={id} className="iv-set-label block">
        {t('ivSetJitsi')}
      </label>
      <input
        id={id}
        type="text"
        inputMode="url"
        className="paper-input"
        placeholder={t('ivSetJitsiPh')}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-invalid={error}
        aria-describedby={helpId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
      />
      {error && (
        <div className="iv-set-error" role="alert">
          {t('ivCallHttpsOnly')}
        </div>
      )}
      <div id={helpId} className="iv-help">
        {t('ivSetJitsiSub')}
      </div>
    </div>
  )
}

function Rooms({
  rooms,
  onSave
}: {
  rooms: readonly MeetingRoom[]
  onSave: (rooms: MeetingRoom[]) => void
}): React.JSX.Element {
  const t = useT()
  const [draft, setDraft] = useState<MeetingRoom[]>(() => [...rooms])
  const [error, setError] = useState(false)
  const commit = (list: MeetingRoom[]): void => {
    const filled = list.filter((r) => r.name.trim() !== '' || r.url.trim() !== '')
    const clean = filled.map((r) => ({ name: r.name.trim(), url: httpsAddress(r.url) }))
    const valid = clean.every((r) => r.name !== '' && r.url !== null)
    setError(!valid)
    if (valid) onSave(clean as MeetingRoom[])
  }
  const edit = (i: number, patch: Partial<MeetingRoom>): void =>
    setDraft(draft.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <div>
      <div className="iv-set-label">{t('ivSetRooms')}</div>
      {draft.map((room, i) => (
        <div key={i} className="iv-room">
          <input
            type="text"
            className="paper-input"
            placeholder={t('ivSetRoomName')}
            aria-label={t('ivSetRoomName')}
            maxLength={80}
            value={room.name}
            onChange={(e) => edit(i, { name: e.target.value })}
            onBlur={() => commit(draft)}
          />
          <input
            type="text"
            inputMode="url"
            className="paper-input"
            placeholder={t('ivSetRoomUrl')}
            aria-label={t('ivSetRoomUrl')}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            maxLength={2000}
            value={room.url}
            onChange={(e) => edit(i, { url: e.target.value })}
            onBlur={() => commit(draft)}
          />
          <button
            type="button"
            className="text-btn"
            aria-label={t('ivSetRoomRemove', { name: room.name || String(i + 1) })}
            onClick={() => {
              const next = draft.filter((_, j) => j !== i)
              setDraft(next)
              commit(next)
            }}
          >
            {t('ivCallRemove')}
          </button>
        </div>
      ))}
      {error && (
        <div className="iv-set-error" role="alert">
          {t('ivCallHttpsOnly')}
        </div>
      )}
      {draft.length < MAX_MEETING_ROOMS && (
        <button
          type="button"
          className="text-btn"
          onClick={() => setDraft([...draft, { name: '', url: '' }])}
        >
          + {t('ivSetRoomAdd')}
        </button>
      )}
      <div className="iv-help">{t('ivSetRoomsSub', { n: MAX_MEETING_ROOMS })}</div>
    </div>
  )
}

export function InvitationsSection(): React.JSX.Element {
  const t = useT()
  const accounts = useCalendarAccounts().data ?? []
  const loaded = useInviteSettings().data
  const settings = loaded ?? DEFAULT_INVITE_SETTINGS
  const save = useSaveInviteSetting()
  const modeName = useId()
  const write = (key: Parameters<typeof save>[0], value: string): void => {
    void save(key, value).catch((err: unknown) =>
      toast.error(cleanIpcError(err instanceof Error ? err.message : String(err)))
    )
  }
  return (
    <section className="iv-set" style={{ marginTop: 28 }} id="settings-invitations">
      <div className="flex flex-wrap items-baseline gap-2">
        <h3 className="mlabel" style={{ color: 'var(--ac)', margin: 0 }}>
          {t('ivSetHead')}
        </h3>
        <span style={{ font: '400 var(--fs-xs) var(--mono)', color: 'var(--faint)' }}>
          {t('ivSetSub')}
        </span>
      </div>
      <div className="iv-set-grid">
        <div>
          <div className="iv-set-label">{t('ivSetSender')}</div>
          {accounts.length === 0 ? (
            <div className="iv-help">{t('ivSetNoAccounts')}</div>
          ) : (
            accounts.map((account) => <SenderChoice key={account.id} account={account} />)
          )}
        </div>
        <fieldset>
          <legend>{t('ivSetChanges')}</legend>
          <Radio
            name={modeName}
            checked={settings.guestUpdates === 'ask'}
            label={t('ivSetAsk')}
            sub={t('ivSetAskSub')}
            onChange={() => write('calendar.guestUpdates', 'ask')}
          />
          <Radio
            name={modeName}
            checked={settings.guestUpdates === 'auto'}
            label={t('ivSetAuto')}
            sub={t('ivSetAutoSub')}
            onChange={() => write('calendar.guestUpdates', 'auto')}
          />
          <div className="iv-help">{t('ivSetChangesNote')}</div>
        </fieldset>
        {loaded && (
          <>
            <JitsiServer
              value={settings.jitsiServer}
              onSave={(value) => write('meetings.jitsiServer', value)}
            />
            <Rooms
              rooms={settings.rooms}
              onSave={(rooms) => write('meetings.rooms', JSON.stringify(rooms))}
            />
          </>
        )}
      </div>
    </section>
  )
}
