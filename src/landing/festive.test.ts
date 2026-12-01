import { describe, expect, it } from 'vitest'

import { landingFestive } from './festive'

const december = new Date(2026, 11, 14, 12)
const june = new Date(2026, 5, 14, 12)

describe('landingFestive', () => {
  it('follows the local month', () => {
    expect(landingFestive('', december)).toBe(true)
    expect(landingFestive('', june)).toBe(false)
    expect(landingFestive('', new Date(2026, 11, 31, 23, 59))).toBe(true)
    expect(landingFestive('', new Date(2027, 0, 1, 0, 1))).toBe(false)
  })

  it('can be previewed or hidden from the address', () => {
    expect(landingFestive('?december=1', june)).toBe(true)
    expect(landingFestive('?december=0', december)).toBe(false)
    expect(landingFestive('?december=maybe', june)).toBe(false)
  })
})
