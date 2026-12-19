import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { contrastOn, PASTEL_COLORS, type AccountSummary } from '@shared/types'
import { invoke } from '@renderer/lib/ipc'
import { toast } from '@renderer/stores/toast'
import { rowTime, useI18n, useT } from '@renderer/lib/i18n'
import {
  confirmAfter,
  DISCONNECT_CONFIRM_WINDOW_MS,
  syncErrorLine,
  type ConfirmEvent
} from '@renderer/features/paper/account-states'
import { useOwlOn } from './owl-mode'
import { SignatureEditor } from './SignatureEditor'
import { WritingStyleRows } from './WritingStyleRows'
import { LinkButton, Note, Row, Select } from './ui/SettingsUi'

/** Re-enter the password (verified before saving) or sign in again in the browser. */
function CredentialsControl({ account }: { account: AccountSummary }): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const oauth = account.credentialType === 'oauth-google' || account.credentialType === 'oauth-ms'
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const done = (message: string): void => {
    setBusy(false)
    setOpen(false)
    setPassword('')
    toast.info(message)
    void queryClient.invalidateQueries({ queryKey: ['accounts'] })
  }
  const fail = (err: unknown): void => {
    setBusy(false)
    setError(err instanceof Error ? err.message : String(err))
  }
  const savePassword = (): void => {
    if (!password || busy) return
    setBusy(true)
    setError(null)
    invoke('accounts:updatePassword', { accountId: account.id, password })
      .then(() => done(t('toastCredUpdated')))
      .catch(fail)
  }
  const signInAgain = (): void => {
    if (busy) return
    setBusy(true)
    setError(null)
    invoke('accounts:reauthorize', { accountId: account.id })
      .then(() => done(t('toastReauthorized')))
      .catch(fail)
  }

  if (oauth) {
    return (
      <div className="flex flex-col items-end">
        <div className="flex items-center gap-1">
          <LinkButton onClick={signInAgain} disabled={busy}>
            {busy ? t('waitingForBrowser') : t('credSignInAgain')}
          </LinkButton>
          {busy && (
            <LinkButton
              onClick={() => {
                void invoke('accounts:cancelOAuth', {
                  provider: account.credentialType === 'oauth-ms' ? 'microsoft' : 'gmail'
                }).catch(() => {})
              }}
            >
              {t('credCancel')}
            </LinkButton>
          )}
        </div>
        {error && <Note tone="danger">{error}</Note>}
      </div>
    )
  }
  if (!open) {
    return <LinkButton onClick={() => setOpen(true)}>{t('credReenter')}</LinkButton>
  }
  return (
    <form
      className="flex flex-col items-end gap-1"
      onSubmit={(e) => {
        e.preventDefault()
        savePassword()
      }}
    >
      <div className="flex items-center gap-1">
        <input
          type="password"
          autoFocus
          autoComplete="off"
          maxLength={1000}
          value={password}
          aria-label={t('credNewPassword')}
          placeholder={t('credNewPassword')}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Escape') {
              setOpen(false)
              setPassword('')
              setError(null)
            }
          }}
          className="sfield"
        />
        <button type="submit" className="slink" disabled={busy || !password}>
          {busy ? t('credChecking') : t('credSave')}
        </button>
      </div>
      {error && <Note tone="danger">{error}</Note>}
    </form>
  )
}

/**
 * Disconnect with a second click: the first arms "Yes, disconnect" and
 * "Keep"; Esc, leaving the buttons or 5 s without a decision disarm it.
 */
function DisconnectControl({
  account,
  onRemove
}: {
  account: AccountSummary
  onRemove: () => void
}): React.JSX.Element {
  const t = useT()
  const [armed, setArmed] = useState(false)
  const yesRef = useRef<HTMLButtonElement | null>(null)
  const disarm = (event: ConfirmEvent): void => setArmed(confirmAfter(event))

  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(confirmAfter('timeout')), DISCONNECT_CONFIRM_WINDOW_MS)
    return () => clearTimeout(timer)
  }, [armed])
  useEffect(() => {
    if (armed) yesRef.current?.focus()
  }, [armed])

  if (!armed) {
    return (
      <LinkButton
        tone="danger"
        onClick={() => setArmed(confirmAfter('arm'))}
        label={`${t('disconnect')} ${account.email}`}
      >
        {t('disconnect')}
      </LinkButton>
    )
  }
  return (
    <div
      className="flex items-center gap-1"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          disarm('esc')
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) disarm('blur')
      }}
    >
      <button
        ref={yesRef}
        type="button"
        className="slink"
        data-tone="danger"
        onClick={() => {
          disarm('confirm')
          onRemove()
        }}
      >
        {t('disconnectYes')}
      </button>
      <button type="button" className="slink" onClick={() => disarm('keep')}>
        {t('disconnectKeep')}
      </button>
    </div>
  )
}

/** Account name, saved while typing (and on leaving the field). */
function AccountNameField({ account }: { account: AccountSummary }): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const initialName = account.accountName ?? ''
  const [value, setValue] = useState(initialName)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const latestValue = useRef(initialName)
  const savedValue = useRef(initialName)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const mounted = useRef(true)

  const persist = (rawName: string): void => {
    const accountName = rawName.trim()
    if (!accountName || accountName === savedValue.current) return
    if (mounted.current) setSaveState('saving')
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        const result = await invoke('accounts:update', { accountId: account.id, accountName })
        const confirmedName = result.accountName ?? accountName
        savedValue.current = confirmedName
        queryClient.setQueryData<{ accounts: AccountSummary[] }>(['accounts'], (current) =>
          current
            ? {
                accounts: current.accounts.map((item) =>
                  item.id === account.id ? { ...item, accountName: confirmedName } : item
                )
              }
            : current
        )
        if (mounted.current && latestValue.current.trim() === accountName) setSaveState('saved')
      } catch (error) {
        if (mounted.current) {
          setValue(savedValue.current)
          latestValue.current = savedValue.current
          setSaveState('idle')
          toast.info(error instanceof Error ? error.message : String(error))
        }
      }
    })
  }
  const scheduleSave = (nextValue: string): void => {
    latestValue.current = nextValue
    setValue(nextValue)
    setSaveState('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    if (!nextValue.trim()) return
    saveTimer.current = setTimeout(() => persist(latestValue.current), 220)
  }
  const flushSave = (): void => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = null
    const accountName = latestValue.current.trim()
    if (!accountName) {
      setValue(savedValue.current)
      latestValue.current = savedValue.current
      setSaveState('idle')
      toast.info(t('toastAccountNameRequired'))
      return
    }
    persist(accountName)
  }
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (saveTimer.current) clearTimeout(saveTimer.current)
      const accountName = latestValue.current.trim()
      if (accountName && accountName !== savedValue.current) {
        void saveQueue.current.then(() =>
          invoke('accounts:update', { accountId: account.id, accountName }).then(() => undefined)
        )
      }
    }
  }, [account.id])

  return (
    <div className="acct__name">
      <input
        value={value}
        onChange={(event) => scheduleSave(event.target.value)}
        onBlur={flushSave}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            if (saveTimer.current) clearTimeout(saveTimer.current)
            setValue(savedValue.current)
            latestValue.current = savedValue.current
            setSaveState('idle')
            event.currentTarget.blur()
          }
          event.stopPropagation()
        }}
        aria-label={t('accountName')}
        title={t('accountNameEditHint')}
        maxLength={40}
      />
      {saveState !== 'idle' && (
        <span className="acct__saved" data-saved={saveState === 'saved'}>
          {saveState === 'saved' ? t('accountNameSaved') : t('accountNameSaving')}
        </span>
      )}
    </div>
  )
}

function ColorChoice({ account }: { account: AccountSummary }): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const pick = (color: string): void => {
    void invoke('accounts:update', { accountId: account.id, color }).then(() => {
      void queryClient.invalidateQueries({ queryKey: ['accounts'] })
    })
  }
  return (
    <div className="acct__colors" role="radiogroup" aria-label={t('accountColor')}>
      {PASTEL_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={account.color.toLowerCase() === c.toLowerCase()}
          aria-label={c}
          onClick={() => pick(c)}
          style={{ background: c }}
        />
      ))}
    </div>
  )
}

const SYNC_RANGES = ['', '30', '90', '365', '0'] as const

function SyncRangeChoice({ account }: { account: AccountSummary }): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const value = account.syncDays === null ? '' : String(account.syncDays)
  const labels: Record<(typeof SYNC_RANGES)[number], string> = {
    '': t('syncRangeStd'),
    '30': t('syncRange30'),
    '90': t('syncRange90'),
    '365': t('syncRange365'),
    '0': t('syncRangeAll')
  }
  const choices = SYNC_RANGES.map((v) => ({ value: v as string, label: labels[v] }))
  if (!SYNC_RANGES.some((v) => v === value)) {
    choices.unshift({ value, label: t('syncRangeDays', { n: value }) })
  }
  const change = (raw: string): void => {
    const syncDays = raw === '' ? null : Number(raw)
    void invoke('accounts:update', { accountId: account.id, syncDays })
      .then(() => {
        toast.info(t('toastSyncRange'))
        void queryClient.invalidateQueries({ queryKey: ['accounts'] })
      })
      .catch((err) => toast.info(err instanceof Error ? err.message : String(err)))
  }
  return <Select label={t('syncRangeLabel')} value={value} choices={choices} onChange={change} />
}

/** First letter of the account name, as the avatar shows it. */
function initial(account: AccountSummary): string {
  return (account.accountName || account.email).trim().charAt(0).toUpperCase() || '@'
}

/**
 * One account on Settings › Accounts: who it is and whether it syncs, then its
 * colour, signature and writing style. Server, password and sync range are
 * expert rows, except while the account can't sign in.
 */
export function AccountSection({
  account: a,
  onRemove
}: {
  account: AccountSummary
  onRemove: () => void
}): React.JSX.Element {
  const t = useT()
  const lang = useI18n((s) => s.lang)
  const owlOn = useOwlOn()
  const [editSig, setEditSig] = useState(false)
  const failed = a.syncState === 'error' || a.syncState === 'needs-reauth'
  const syncing = a.syncState === 'syncing' || a.syncState === 'connecting'
  const errLine = failed
    ? (syncErrorLine(
        a.lastError,
        a.errorSince ? t('sinceTime', { time: rowTime(lang, a.errorSince) }) : null
      ) ?? t(a.syncState === 'needs-reauth' ? 'syncNeedsReauthHint' : 'errorState'))
    : null
  const firstSigLine = a.signature?.trim().split('\n')[0] ?? ''

  return (
    <section className="acct" aria-label={a.accountName || a.email}>
      <div className="acct__head">
        <span
          className="acct__avatar"
          aria-hidden="true"
          style={{ background: a.color, color: contrastOn(a.color) }}
        >
          {initial(a)}
        </span>
        <div className="acct__who">
          <AccountNameField account={a} />
          <div className="acct__meta">
            {a.email} · {t('mailCount', { n: a.messageCount.toLocaleString(lang) })}
          </div>
        </div>
        <div className="acct__state" data-failed={failed || undefined}>
          {failed ? (
            <>
              <span>{t(a.syncState === 'needs-reauth' ? 'syncNeedsReauth' : 'syncFailed')}</span>
              <LinkButton
                onClick={() => void invoke('sync:trigger', { accountId: a.id }).catch(() => {})}
              >
                {t('setRetry')}
              </LinkButton>
            </>
          ) : (
            <span>{syncing ? t('indexing') : t('setSynced')}</span>
          )}
        </div>
      </div>
      {errLine && <Note tone="danger">{errLine}</Note>}
      <div className="acct__rows">
        <Row id="accountColor" label={t('accountColor')}>
          <ColorChoice account={a} />
        </Row>
        <Row
          id="signature"
          label={t('setSignature')}
          desc={firstSigLine || t('setSignatureNone')}
          below={editSig ? <SignatureEditor account={a} /> : undefined}
        >
          <LinkButton onClick={() => setEditSig((v) => !v)}>
            {editSig ? t('setDone') : t('setEdit')}
          </LinkButton>
        </Row>
        {owlOn && <WritingStyleRows account={a} />}
        <Row id="syncRange" expert label={t('syncRangeLabel')} desc={t('setSyncRangeDesc')}>
          <SyncRangeChoice account={a} />
        </Row>
        {failed ? (
          <Row id="credentials" label={t('setSignIn')} desc={t('setSignInFailedDesc')}>
            <CredentialsControl account={a} />
          </Row>
        ) : (
          <Row id="credentials" expert label={t('setSignIn')} desc={t('setSignInDesc')}>
            <CredentialsControl account={a} />
          </Row>
        )}
        <Row id="disconnect" label={t('setDisconnect')} desc={t('setDisconnectDesc')}>
          <DisconnectControl account={a} onRemove={onRemove} />
        </Row>
      </div>
    </section>
  )
}
