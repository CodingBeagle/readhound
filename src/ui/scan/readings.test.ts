import { createReadingConfirmer } from './readings'

describe('createReadingConfirmer', () => {
  it('confirms an ISBN only after it is read three times in a row', () => {
    const c = createReadingConfirmer()
    expect(c.add('9780593135204')).toBeNull()
    expect(c.add('9780593135204')).toBeNull()
    expect(c.add('9780593135204')).toBe('9780593135204')
  })

  it('ignores a one-off misread between good reads', () => {
    const c = createReadingConfirmer()
    expect(c.add('9780593135204')).toBeNull()
    // A blurry frame decodes to other digits with a valid checksum.
    expect(c.add('9780593135211')).toBeNull()
    expect(c.add('9780593135204')).toBeNull()
    expect(c.add('9780593135204')).toBeNull()
    expect(c.add('9780593135204')).toBe('9780593135204')
  })

  it('lets frames with nothing read pass without breaking a run', () => {
    const c = createReadingConfirmer()
    expect(c.add('9780593135204')).toBeNull()
    expect(c.add(null)).toBeNull()
    expect(c.add('9780593135204')).toBeNull()
    expect(c.add(null)).toBeNull()
    expect(c.add('9780593135204')).toBe('9780593135204')
  })

  it('starts over after a reset', () => {
    const c = createReadingConfirmer()
    c.add('9780593135204')
    c.add('9780593135204')
    c.reset()
    expect(c.add('9780593135204')).toBeNull()
  })
})
