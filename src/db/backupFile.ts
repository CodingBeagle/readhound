/**
 * The backup file (design doc, Backup file): a Readhound backup that is
 * rewritten after changes, in a file the reader picked outside the browser's
 * storage, so it survives the browser clearing the library.
 */
import type { ObservabilitySet } from 'dexie'

import { BACKUP_TABLES, createBackup } from './backup'
import type { Clock } from './clock'
import type { BackupFileRow, ReadhoundDB } from './schema'

const KEY = 'backupFile'

export function getBackupFile(db: ReadhoundDB): Promise<BackupFileRow | undefined> {
  return db.fileHandles.get(KEY)
}

export async function rememberBackupFile(db: ReadhoundDB, handle: FileSystemFileHandle): Promise<void> {
  await db.fileHandles.put({ key: KEY, handle, name: handle.name })
}

export async function forgetBackupFile(db: ReadhoundDB): Promise<void> {
  await db.fileHandles.delete(KEY)
}

/** Writes the whole library to the file, in the same format as Export backup. */
export async function writeBackupFile(db: ReadhoundDB, clock: Clock, appVersion: string, handle: FileSystemFileHandle): Promise<void> {
  const backup = await createBackup(db, clock, appVersion)
  try {
    const writable = await handle.createWritable()
    await writable.write(JSON.stringify(backup))
    await writable.close()
  } catch (e) {
    await db.fileHandles.update(KEY, { failedAt: clock.now().toISOString() })
    throw e
  }
  await db.fileHandles.update(KEY, { savedAt: clock.now().toISOString(), failedAt: undefined })
}

/** Whether a set of changed database parts touches anything the backup holds. */
export function changesBackup(parts: ObservabilitySet, dbName: string): boolean {
  const prefix = `idb://${dbName}/`
  return Object.keys(parts).some((part) => {
    if (!part.startsWith(prefix)) return false
    const table = part.slice(prefix.length).split('/')[0]
    return (BACKUP_TABLES as readonly string[]).includes(table ?? '')
  })
}
