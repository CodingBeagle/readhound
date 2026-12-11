import { describe, expect, it } from 'vitest'

import { chromeMajor } from './fileAccess'

describe('chromeMajor', () => {
  it('reads the Chrome version from a user agent', () => {
    expect(chromeMajor('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.18 Mobile Safari/537.36')).toBe(158)
    expect(chromeMajor('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chromium/153.0.1 Safari/537.36')).toBe(153)
    expect(chromeMajor('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')).toBeUndefined()
  })
})
