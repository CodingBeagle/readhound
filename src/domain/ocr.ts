/**
 * Turning recognised text from a page photo into a quote (design doc, Quotes
 * from page photos). Text recognition runs on the device with Tesseract;
 * this file holds the pure parts: which language model to use and how to
 * tidy the raw text.
 */

/** Tesseract language models bundled with the app. */
export type OcrLanguage = 'eng' | 'dan'

export const OCR_LANGUAGES: readonly OcrLanguage[] = ['eng', 'dan']

/**
 * The model for a book: Danish for Danish editions (it also reads æ, ø and å),
 * and for Norwegian, which is close enough; English otherwise.
 */
export function ocrLanguageFor(editionLanguage: string | undefined): OcrLanguage {
  return editionLanguage === 'dan' || editionLanguage === 'nor' || editionLanguage === 'nob' || editionLanguage === 'nno' ? 'dan' : 'eng'
}

/** Below this mean word confidence (0–100) the reader is told to check the text closely. */
export const LOW_CONFIDENCE = 70

/**
 * Tidies text read from a book page:
 * - words split by a hyphen at the end of a line are joined again,
 * - lines inside a paragraph are joined with spaces (books wrap lines, quotes shouldn't),
 * - blank lines still separate paragraphs,
 * - curly quotes, dashes and ellipses are kept, stray spaces are not.
 */
export function cleanOcrText(raw: string): string {
  const text = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/­\n?/g, '') // soft hyphens
  return text
    .split(/\n\s*\n/)
    .map((paragraph) =>
      paragraph
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n')
        // "frem-\nmed" → "fremmed", but keep real dashes ("—", " - ") and hyphenated names ("Jean-\nPaul" stays "Jean-Paul").
        .replace(/(\p{L})[-‐]\n(\p{Ll})/gu, '$1$2')
        .replace(/(\p{L})[-‐]\n(\p{Lu})/gu, '$1-$2')
        .replace(/\n/g, ' ')
        .replace(/ {2,}/g, ' ')
        .replace(/ ([,.;:!?)])/g, '$1')
        .replace(/\( /g, '(')
        .trim(),
    )
    .filter(Boolean)
    .join('\n\n')
}
