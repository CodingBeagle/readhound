import { cleanOcrText, ocrLanguageFor } from './ocr'

describe('ocrLanguageFor', () => {
  it('reads Danish and Norwegian editions with the Danish model, everything else with English', () => {
    expect(ocrLanguageFor('dan')).toBe('dan')
    expect(ocrLanguageFor('nob')).toBe('dan')
    expect(ocrLanguageFor('eng')).toBe('eng')
    expect(ocrLanguageFor('ger')).toBe('eng')
    expect(ocrLanguageFor(undefined)).toBe('eng')
  })
})

describe('cleanOcrText', () => {
  it('joins the wrapped lines of a paragraph', () => {
    expect(cleanOcrText('It was the best of times,\nit was the worst of times,\nit was the age of wisdom\n')).toBe(
      'It was the best of times, it was the worst of times, it was the age of wisdom',
    )
  })

  it('joins words hyphenated at the end of a line, in Danish too', () => {
    expect(cleanOcrText('Hun havde en frem-\nmed fornemmelse for\nsne og is-\nkrystaller.')).toBe('Hun havde en fremmed fornemmelse for sne og iskrystaller.')
  })

  it('keeps the hyphen in hyphenated names split over two lines', () => {
    expect(cleanOcrText('said Jean-\nPaul quietly')).toBe('said Jean-Paul quietly')
  })

  it('keeps paragraphs apart and drops blank lines and stray spaces', () => {
    expect(cleanOcrText('  First line\r\nof one.  \r\n\r\n\r\n   Second   paragraph .\n')).toBe('First line of one.\n\nSecond paragraph.')
  })

  it('leaves Danish quotation marks and dashes alone', () => {
    expect(cleanOcrText('»Kom ind,« sagde hun –\nog smilede …')).toBe('»Kom ind,« sagde hun – og smilede …')
  })

  it('removes soft hyphens', () => {
    expect(cleanOcrText('extra­\nordinary')).toBe('extraordinary')
  })

  it('returns an empty string when nothing was read', () => {
    expect(cleanOcrText(' \n \n')).toBe('')
  })
})
