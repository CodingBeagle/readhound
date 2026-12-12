import { coverUrl, languageCode, plainText, subjects } from './mappers'

describe('Google Books mappers', () => {
  it('maps ISO 639-1 languages to the stored 639-2/B codes', () => {
    expect(languageCode('da')).toBe('dan')
    expect(languageCode('de')).toBe('ger')
    expect(languageCode('zh-CN')).toBe('chi')
    expect(languageCode('xx')).toBe('xx')
    expect(languageCode('un')).toBeUndefined()
    expect(languageCode(undefined)).toBeUndefined()
  })

  it('serves covers over https without the page curl', () => {
    expect(coverUrl({ thumbnail: 'http://books.google.com/x?id=1&zoom=1&edge=curl&source=gbs_api' })).toBe('https://books.google.com/x?id=1&zoom=1&source=gbs_api')
    expect(coverUrl({ smallThumbnail: 'https://books.google.com/y' })).toBe('https://books.google.com/y')
    expect(coverUrl(undefined)).toBeUndefined()
  })

  it('turns description HTML into plain text', () => {
    expect(plainText('<b>Bold</b><br>line &quot;two&quot;')).toBe('Bold\nline "two"')
    expect(plainText('<p> </p>')).toBeUndefined()
  })

  it('splits category paths into subjects', () => {
    expect(subjects(['Fiction / Literary', 'Fiction'])).toEqual(['Fiction', 'Literary'])
  })
})
