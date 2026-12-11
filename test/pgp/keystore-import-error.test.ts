import { describe, expect, it } from 'vitest'
import Database from 'better-sqlite3-multiple-ciphers'
import { UserError } from '@shared/errors'
import { importPeerKey } from '@main/pgp/keystore'

describe('importing a broken key', () => {
  it('fails with a UserError that keeps the parser reason', async () => {
    const db = new Database(':memory:')
    const result = importPeerKey(db, '-----BEGIN PGP PUBLIC KEY BLOCK-----\nnope\n')
    await expect(result).rejects.toBeInstanceOf(UserError)
    await expect(result).rejects.toThrow(/OpenPGP-Schlüssel: .+/)
  })
})
