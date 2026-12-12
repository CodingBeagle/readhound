import { GOOGLE_BOOKS_KEY, googleBooksKey, saveGoogleBooksKey, subscribeGoogleBooksKey } from './googleBooksKey'

describe('Google Books key', () => {
  beforeEach(() => localStorage.clear())

  it('saves a trimmed key on this device and removes it when empty', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeGoogleBooksKey(listener)
    expect(googleBooksKey()).toBeUndefined()
    saveGoogleBooksKey('  abc  ')
    expect(localStorage.getItem(GOOGLE_BOOKS_KEY)).toBe('abc')
    expect(googleBooksKey()).toBe('abc')
    saveGoogleBooksKey('')
    expect(googleBooksKey()).toBeUndefined()
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
  })
})
