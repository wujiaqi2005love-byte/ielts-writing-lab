import { describe, expect, it, vi } from 'vitest'
import { clock, readSettings, wordCount } from './model'

describe('writing helpers', () => {
  it('counts contractions and hyphenated compounds as single words', () => {
    expect(wordCount("This isn’t a high-cost plan.\n\nIt's 2026!")).toBe(7)
    expect(wordCount(' — … ')).toBe(0)
  })
  it('formats the exam timer', () => {
    expect(clock(2400)).toBe('40:00')
    expect(clock(65)).toBe('01:05')
  })
  it('ignores keys even if present in browser configuration from outside the app', () => {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ key: 'ignore-me', text_model: 'example' }) })
    expect(readSettings().key).toBe('')
    expect(readSettings().text_model).toBe('example')
    vi.unstubAllGlobals()
  })
})
