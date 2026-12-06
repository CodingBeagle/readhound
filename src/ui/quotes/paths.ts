/** A book's quote library, optionally scrolled to one quote. */
export function quoteLibraryPath(entryId: string, noteId?: string): string {
  return `/book/${entryId}/quotes${noteId ? `?quote=${encodeURIComponent(noteId)}` : ''}`
}
