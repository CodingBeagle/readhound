import { shouldCountVisit, type VisitContext } from './visitCount'

const live: VisitContext = {
  endpoint: 'https://readhound.goatcounter.com/count',
  hostname: 'codingbeagle.github.io',
  pathname: '/readhound/library',
  webdriver: false,
  demoFlag: false,
}

describe('shouldCountVisit', () => {
  it('counts the live app and landing page', () => {
    expect(shouldCountVisit('app', live)).toBe(true)
    expect(shouldCountVisit('landing', { ...live, pathname: '/readhound/welcome/' })).toBe(true)
  })

  it('needs an endpoint from the build', () => {
    expect(shouldCountVisit('app', { ...live, endpoint: undefined })).toBe(false)
    expect(shouldCountVisit('app', { ...live, endpoint: '' })).toBe(false)
  })

  it('skips local development and automated browsers', () => {
    for (const hostname of ['localhost', '127.0.0.1', '0.0.0.0', 'readhound.local']) {
      expect(shouldCountVisit('app', { ...live, hostname })).toBe(false)
    }
    expect(shouldCountVisit('landing', { ...live, webdriver: true })).toBe(false)
  })

  it('skips demo mode in the app', () => {
    expect(shouldCountVisit('app', { ...live, pathname: '/readhound/demo' })).toBe(false)
    expect(shouldCountVisit('app', { ...live, pathname: '/readhound/demo/' })).toBe(false)
    expect(shouldCountVisit('app', { ...live, demoFlag: true })).toBe(false)
    expect(shouldCountVisit('app', { ...live, pathname: '/readhound/demolition' })).toBe(true)
  })
})
