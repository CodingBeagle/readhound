/**
 * How many reads of the live camera must agree before a barcode counts. A
 * blurry frame (the camera still zooming or hunting for focus) can decode to
 * the wrong digits with a valid checksum, since EAN-13's check digit only
 * catches most errors. The same number read again and again is the real one.
 */
export const READS_TO_CONFIRM = 3

/** Time after the camera starts or zooms during which reads are ignored, while the picture settles. */
export const SETTLE_MS = 600

/**
 * Collects the ISBNs read from successive camera frames and says when one is
 * confirmed: read `needed` times in a row. Frames with no ISBN don't break a
 * run (most frames of a moving book read nothing); a different ISBN starts a
 * new run.
 */
export function createReadingConfirmer(needed = READS_TO_CONFIRM) {
  let candidate: string | null = null
  let count = 0
  return {
    /** Adds one frame's ISBN (or null); returns the ISBN once it is confirmed. */
    add(isbn: string | null): string | null {
      if (!isbn) return null
      if (isbn === candidate) count++
      else [candidate, count] = [isbn, 1]
      return count >= needed ? isbn : null
    },
    /** Forgets the reads so far, e.g. after the zoom changed. */
    reset() {
      candidate = null
      count = 0
    },
  }
}
