/** Whether the backup file has changes waiting for the reader to allow writing again. Shared by the saver and the screens. */
let waiting = false
const listeners = new Set<() => void>()

export function backupFileWaiting(): boolean {
  return waiting
}

export function setBackupFileWaiting(value: boolean) {
  if (waiting === value) return
  waiting = value
  for (const listener of listeners) listener()
}

export function subscribeBackupFileWaiting(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
