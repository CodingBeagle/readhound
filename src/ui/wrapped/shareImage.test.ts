import { wrapLines } from './shareImage'

/** One unit of width per character keeps the arithmetic easy. */
const measure = (s: string) => s.length

describe('wrapLines', () => {
  it('fills each line up to the width', () => {
    expect(wrapLines(measure, 'a good line is a lantern', 10, 5)).toEqual(['a good', 'line is a', 'lantern'])
  })

  it('ends with an ellipsis when it runs out of lines', () => {
    expect(wrapLines(measure, 'a good line is a lantern you can carry', 10, 2)).toEqual(['a good', 'line is a…'])
  })

  it('keeps a single word longer than the width on its own line', () => {
    expect(wrapLines(measure, 'supercalifragilistic word', 10, 3)).toEqual(['supercalifragilistic', 'word'])
  })
})
