import { describe, expect, it } from 'vitest'
import { encryptionToggleState } from '@renderer/features/composer/encryption-toggle'

const plan = (
  over: Partial<{
    possible: boolean
    encrypt: boolean
    missingOwnKey: boolean
    postQuantum: boolean
  }> = {}
): Parameters<typeof encryptionToggleState>[0] => ({
  possible: false,
  encrypt: false,
  missingOwnKey: false,
  postQuantum: false,
  recipients: [
    { address: 'anna@example.org', state: 'key' },
    { address: 'bert@example.net', state: 'missing' }
  ],
  ...over
})

describe('composer encryption switch', () => {
  it('stays quiet when nobody can be encrypted to in automatic mode', () => {
    expect(encryptionToggleState(plan(), undefined)).toBeNull()
    expect(encryptionToggleState(undefined, true)).toBeNull()
  })
  it('shows encrypted, or off-but-possible', () => {
    expect(encryptionToggleState(plan({ possible: true, encrypt: true }), undefined)).toEqual({
      kind: 'encrypted',
      postQuantum: false
    })
    expect(
      encryptionToggleState(plan({ possible: true, encrypt: true, postQuantum: true }), undefined)
    ).toEqual({ kind: 'encrypted', postQuantum: true })
    expect(encryptionToggleState(plan({ possible: true }), false)).toEqual({ kind: 'off' })
  })
  it('names who is missing a key when encryption was asked for', () => {
    expect(encryptionToggleState(plan(), true)).toEqual({
      kind: 'blocked',
      missing: ['bert@example.net'],
      missingOwnKey: false
    })
  })
})
