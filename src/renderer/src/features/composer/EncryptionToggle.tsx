import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { invoke } from '@renderer/lib/ipc'
import { useT } from '@renderer/lib/i18n'
import { encryptionToggleState } from './encryption-toggle'

/**
 * Composer: shows whether the email will go out end-to-end encrypted and lets
 * the user switch it per email. Quiet when nothing can be encrypted (most
 * recipients have no key) — unless encryption was asked for, then it names
 * the recipients without a key, and sending is refused rather than silently
 * going out in plain text.
 */
export function EncryptionToggle({
  accountId,
  recipients,
  encrypt,
  onChange
}: {
  accountId: number | null
  recipients: string[]
  /** undefined = automatic */
  encrypt: boolean | undefined
  onChange: (next: boolean | undefined) => void
}): React.JSX.Element | null {
  const t = useT()
  const sorted = [...new Set(recipients.map((r) => r.trim().toLowerCase()))].filter(Boolean).sort()
  // Typing an address should not fire a lookup per keystroke
  const [settled, setSettled] = useState(sorted)
  const key = sorted.join(',')
  useEffect(() => {
    const timer = setTimeout(() => setSettled(key ? key.split(',') : []), 600)
    return () => clearTimeout(timer)
  }, [key])

  const plan = useQuery({
    queryKey: ['pgp-recipients', accountId, settled.join(','), encrypt ?? null],
    queryFn: () =>
      invoke('pgp:recipients', {
        accountId: accountId!,
        recipients: settled,
        ...(encrypt !== undefined ? { encrypt } : {}),
        lookup: true
      }),
    enabled: accountId !== null && settled.length > 0,
    staleTime: 60_000,
    // Keep showing the last answer while a toggle or new recipient is checked
    placeholderData: (previous) => previous
  })

  const state = encryptionToggleState(plan.data, encrypt)
  if (!state || sorted.length === 0) return null

  const label =
    state.kind === 'encrypted'
      ? t(state.postQuantum ? 'pgpComposeEncryptedPq' : 'pgpComposeEncrypted')
      : state.kind === 'off'
        ? t('pgpComposeOff')
        : state.missingOwnKey
          ? t('pgpComposeNoOwnKey')
          : t('pgpComposeMissing', { addrs: state.missing.join(', ') })

  return (
    <button
      type="button"
      className="mail-composer__send-note"
      data-encryption={state.kind}
      role="switch"
      aria-checked={state.kind === 'encrypted'}
      title={state.kind === 'encrypted' ? t('pgpComposeSwitchOff') : t('pgpComposeSwitchOn')}
      style={{
        cursor: 'pointer',
        background: 'none',
        color:
          state.kind === 'encrypted'
            ? 'var(--ink)'
            : state.kind === 'blocked'
              ? 'var(--ac)'
              : undefined
      }}
      onClick={() =>
        onChange(state.kind === 'encrypted' || state.kind === 'blocked' ? false : true)
      }
    >
      <span aria-hidden="true">{state.kind === 'encrypted' ? '🔒 ' : '🔓 '}</span>
      {label}
    </button>
  )
}
