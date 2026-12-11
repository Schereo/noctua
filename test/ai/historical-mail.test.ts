import { describe, expect, it } from 'vitest'
import { isHistoricalMail } from '@main/ai/triage'

describe('isHistoricalMail', () => {
  const created = Date.UTC(2026, 11, 11, 12, 0, 0, 700)

  it('treats mail from before the account as history', () => {
    expect(isHistoricalMail(created - 60_000, created)).toBe(true)
  })

  it('counts mail from the same second as new (INTERNALDATE has whole seconds)', () => {
    expect(isHistoricalMail(Date.UTC(2026, 11, 11, 12, 0, 0), created)).toBe(false)
  })

  it('counts mail without dates as new', () => {
    expect(isHistoricalMail(null, created)).toBe(false)
    expect(isHistoricalMail(created, null)).toBe(false)
  })
})
