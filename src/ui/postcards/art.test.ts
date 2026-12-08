import { POSTCARD_LINES_PER_SCENE, POSTCARD_SCENES, type Postcard } from '@/domain/postcards'
import { t } from '@/i18n'

import { frontTitle, postcardMessage, postmarkDate } from './art'

const card = (extra: Partial<Postcard>): Pick<Postcard, 'title' | 'scene' | 'line' | 'fact'> => ({ title: 'Dune', scene: 'space', line: 0, fact: { kind: 'plain' }, ...extra })

describe('postcard words', () => {
  it('has every line Zico may pick, for every scene', () => {
    for (const scene of POSTCARD_SCENES) {
      expect(t.postcards.lines[scene]).toHaveLength(POSTCARD_LINES_PER_SCENE)
      for (let line = 0; line < POSTCARD_LINES_PER_SCENE; line++) expect(postcardMessage(card({ scene, line })).line).toContain('Dune')
    }
  })

  it('writes the fact under Zico’s line', () => {
    expect(postcardMessage(card({ fact: { kind: 'pagesDays', pages: 1200, days: 1 } })).fact).toBe('1,200 pages in 1 day. What a trip!')
    expect(postcardMessage(card({ fact: { kind: 'reread', times: 3 } })).fact).toMatch(/^This was your third visit/)
    expect(postcardMessage(card({ fact: { kind: 'rating', rating: 4.5 } })).fact).toBe('You gave it 4.5 stars. I agree with every one of them.')
    expect(postcardMessage(card({ title: 'Smilla: A Novel', scene: 'city' })).line).toContain('Smilla')
    expect(postcardMessage(card({ title: 'Smilla: A Novel', scene: 'city' })).line).not.toContain('A Novel')
  })

  it('stamps the finish date in the postmark', () => {
    expect(postmarkDate('2026-12-08')).toBe('DEC 8, 2026')
  })

  it('shrinks long titles and cuts very long ones short', () => {
    expect(frontTitle('Dune').size).toBe(60)
    expect(frontTitle('The Hitchhiker’s Guide to the Galaxy').size).toBeLessThan(60)
    expect(frontTitle('A Very Long Title That Goes On And On Forever And Ever').text).toMatch(/…$/)
  })
})
