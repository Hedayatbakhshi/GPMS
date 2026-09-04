import { describe, expect, it } from 'vitest'
import { isPhoneNumberLike, toWesternDigits } from '../utils/validation'

describe('isPhoneNumberLike', () => {
  it('accepts empty and null values (fields are optional)', () => {
    expect(isPhoneNumberLike('')).toBe(true)
    expect(isPhoneNumberLike(null)).toBe(true)
    expect(isPhoneNumberLike(undefined)).toBe(true)
  })

  it('accepts plain digit sequences', () => {
    expect(isPhoneNumberLike('0700123456')).toBe(true)
    expect(isPhoneNumberLike('0')).toBe(true)
  })

  it('accepts phone formatting (spaces, dashes, one leading +)', () => {
    for (const value of ['0700 123 456', '0700-123-456', '+93 70 012-3456', '0700 123-456', '+9370123456']) {
      expect(isPhoneNumberLike(value), value).toBe(true)
    }
  })

  it('accepts Persian/Arabic-Indic digit phones (Afghan keyboards)', () => {
    for (const value of ['۰۷۰۰۱۲۳۴۵۶', '٠٧٨٠٤٤٠٤٠', '+۹۳ ۷۰ ۰۱۲-۳۴۵۶', '٧٠٨٣٤٥٦٧٨٩']) {
      expect(isPhoneNumberLike(value), value).toBe(true)
    }
  })

  it('rejects letters and other symbols', () => {
    for (const value of ['abc', '0700abc', '0700!', '0700/123', '(0700) 123', '0700,123', '+1-2+3', '+', '-', ' ']) {
      expect(isPhoneNumberLike(value), value).toBe(false)
    }
  })
})

describe('toWesternDigits', () => {
  it('converts Persian/Arabic-Indic digits to Western digits', () => {
    expect(toWesternDigits('۰۷۰۰۱۲۳۴۵۶')).toBe('0700123456')
    expect(toWesternDigits('٠٧٨٠٤٤٠٤٠')).toBe('078044040')
    expect(toWesternDigits('+۹۳ ۷۰ ۰۱۲-۳۴۵۶')).toBe('+93 70 012-3456')
    expect(toWesternDigits('٧٠٨٣٤٥٦٧٨٩')).toBe('7083456789')
  })

  it('leaves Western digits, punctuation and null untouched', () => {
    expect(toWesternDigits('0700-123-456')).toBe('0700-123-456')
    expect(toWesternDigits('0700 123')).toBe('0700 123')
    expect(toWesternDigits(null)).toBeNull()
    expect(toWesternDigits(undefined)).toBeUndefined()
  })
})
