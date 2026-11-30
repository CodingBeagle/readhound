import { demoTarget } from './demoLink'

describe('demoTarget', () => {
  it('keeps app paths', () => {
    expect(demoTarget('/stats')).toBe('/stats')
    expect(demoTarget('/library?view=shelf')).toBe('/library?view=shelf')
  })
  it('sends anything else Home', () => {
    for (const to of [null, '', 'stats', '//evil.example', '/\\evil.example', 'https://evil.example']) expect(demoTarget(to)).toBe('/')
  })
})
