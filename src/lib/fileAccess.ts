/**
 * The browser side of the backup file (design doc, Backup file): the File
 * System Access API, which Chrome has on desktop and Android. Its permission
 * calls are not in TypeScript's DOM types yet.
 */
type Permission = 'granted' | 'denied' | 'prompt'
interface PermissionedHandle {
  queryPermission?(descriptor: { mode: 'readwrite' }): Promise<Permission>
  requestPermission?(descriptor: { mode: 'readwrite' }): Promise<Permission>
}
interface SaveFilePickerOptions {
  suggestedName?: string
  types?: { description: string; accept: Record<string, string[]> }[]
}
type WindowWithPicker = Window & { showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandle> }

/**
 * Chrome before this version closes the tab when it reads a stored file
 * handle back from IndexedDB (seen in Chrome 153), which the app does every
 * time it opens. Older versions don't get the backup file.
 */
export const MIN_CHROME_FOR_BACKUP_FILE = 158

/** The Chrome (or Chromium) major version in a user agent string, if any. */
export function chromeMajor(userAgent: string): number | undefined {
  const match = /(?:Chrome|Chromium)\/(\d+)/.exec(userAgent)
  return match ? Number(match[1]) : undefined
}

export function canKeepBackupFile(): boolean {
  if (typeof window === 'undefined' || typeof (window as WindowWithPicker).showSaveFilePicker !== 'function') return false
  return (chromeMajor(navigator.userAgent) ?? 0) >= MIN_CHROME_FOR_BACKUP_FILE
}

/** Lets the reader pick where the backup file goes. Undefined when they cancel. */
export async function pickBackupFile(suggestedName: string): Promise<FileSystemFileHandle | undefined> {
  const picker = (window as WindowWithPicker).showSaveFilePicker
  if (!picker) return undefined
  try {
    return await picker({ suggestedName, types: [{ description: 'Readhound backup', accept: { 'application/json': ['.json'] } }] })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return undefined
    throw e
  }
}

/**
 * Whether the app may write the file now. Asking (`request`) needs a tap, so
 * the browser may show its prompt; without it, a new visit often answers
 * 'prompt' until the reader allows it again.
 */
export async function fileWritePermission(handle: FileSystemFileHandle, request = false): Promise<Permission> {
  const h = handle as FileSystemFileHandle & PermissionedHandle
  const ask = request ? h.requestPermission : h.queryPermission
  if (!ask) return 'granted'
  try {
    return await ask.call(h, { mode: 'readwrite' })
  } catch {
    return 'prompt'
  }
}
