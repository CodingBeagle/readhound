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

export function canKeepBackupFile(): boolean {
  return typeof window !== 'undefined' && typeof (window as WindowWithPicker).showSaveFilePicker === 'function'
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
