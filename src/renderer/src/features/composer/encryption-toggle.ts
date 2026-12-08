import type { InvokeOutput } from '@shared/ipc-contract'

export type EncryptionToggleState =
  | { kind: 'encrypted'; postQuantum: boolean }
  /** Possible, but switched off (composer or setting) */
  | { kind: 'off' }
  /** Asked for, but someone has no key — sending is refused until switched off */
  | { kind: 'blocked'; missing: string[]; missingOwnKey: boolean }

/** What the composer shows; null = nothing (no key anywhere, automatic mode). */
export function encryptionToggleState(
  plan: InvokeOutput<'pgp:recipients'> | undefined,
  encrypt: boolean | undefined
): EncryptionToggleState | null {
  if (!plan) return null
  if (plan.encrypt) return { kind: 'encrypted', postQuantum: plan.postQuantum }
  if (encrypt === true) {
    return {
      kind: 'blocked',
      missing: plan.recipients.filter((r) => r.state === 'missing').map((r) => r.address),
      missingOwnKey: plan.missingOwnKey
    }
  }
  return plan.possible ? { kind: 'off' } : null
}
