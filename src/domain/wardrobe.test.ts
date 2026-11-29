import { isAvailable, NO_CLOTHES, parseWardrobe, resolveLook, WARDROBE, type WardrobeChoice } from './wardrobe'

const picks: WardrobeChoice = { hat: 'wizard', glasses: 'shades', outfit: 'jumper' }

describe('wardrobe', () => {
  it('has None plus two items in every slot, all free for now', () => {
    for (const items of Object.values(WARDROBE)) {
      expect(items).toHaveLength(2)
      for (const item of items) expect(isAvailable(item)).toBe(true)
    }
  })

  it('can lock an item behind an achievement later', () => {
    const item = { id: 'wizard', slot: 'hat', lock: { kind: 'achievement', achievement: 'finished' } } as const
    expect(isAvailable(item)).toBe(false)
    expect(isAvailable(item, new Set(['finished']))).toBe(true)
  })

  it('reads the stored choice and drops anything unknown', () => {
    expect(parseWardrobe(undefined)).toEqual(NO_CLOTHES)
    expect(parseWardrobe('wizard')).toEqual(NO_CLOTHES)
    expect(parseWardrobe({ hat: 'beret', glasses: 'monocle', outfit: 'bowtie' })).toEqual({ hat: 'beret', glasses: null, outfit: 'bowtie' })
    expect(parseWardrobe({ hat: 'santa' })).toEqual(NO_CLOTHES)
  })

  it('wears the picks in the daytime', () => {
    expect(resolveLook(picks, { festive: false, phase: 'day' })).toEqual({ hat: 'wizard', glasses: 'shades', outfit: 'jumper', festive: false, asleep: false })
    expect(resolveLook(NO_CLOTHES, { festive: false, phase: 'day' })).toEqual({ hat: null, glasses: null, outfit: null, festive: false, asleep: false })
  })

  it('puts pyjamas and the nightcap over the picks at bedtime, keeping the glasses', () => {
    expect(resolveLook(picks, { festive: false, phase: 'evening' })).toMatchObject({ hat: 'nightcap', glasses: 'shades', outfit: 'pyjamas', asleep: false })
  })

  it('takes the glasses off when he is asleep', () => {
    expect(resolveLook(picks, { festive: false, phase: 'night' })).toMatchObject({ hat: 'nightcap', glasses: null, outfit: 'pyjamas', asleep: true })
  })

  it('wears the Santa hat all December, with the picked outfit by day and Christmas pyjamas at night', () => {
    expect(resolveLook(picks, { festive: true, phase: 'day' })).toMatchObject({ hat: 'santa', glasses: 'shades', outfit: 'jumper' })
    expect(resolveLook(picks, { festive: true, phase: 'evening' })).toMatchObject({ hat: 'santa', outfit: 'pyjamas', festive: true })
    expect(resolveLook(NO_CLOTHES, { festive: true, phase: 'day' })).toMatchObject({ hat: 'santa', glasses: null, outfit: null })
  })
})
