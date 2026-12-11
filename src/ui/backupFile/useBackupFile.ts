import { useLiveQuery } from 'dexie-react-hooks'
import { useSyncExternalStore } from 'react'

import { useDemo, useServices } from '@/app/services'
import { forgetBackupFile, getBackupFile, rememberBackupFile, writeBackupFile } from '@/db/backupFile'
import { localDate } from '@/domain/dates'
import { canKeepBackupFile, fileWritePermission, pickBackupFile } from '@/lib/fileAccess'

import { backupFileWaiting, setBackupFileWaiting, subscribeBackupFileWaiting } from './status'

/** The backup file and its actions (design doc, Backup file). Every action is meant to run from a tap. */
export function useBackupFile() {
  const { db, clock } = useServices()
  const demo = useDemo()
  const file = useLiveQuery(() => getBackupFile(db), [db])
  const waiting = useSyncExternalStore(subscribeBackupFileWaiting, backupFileWaiting, () => false)

  async function save(handle: FileSystemFileHandle): Promise<boolean> {
    if ((await fileWritePermission(handle, true)) !== 'granted') return false
    await writeBackupFile(db, clock, __APP_VERSION__, handle)
    setBackupFileWaiting(false)
    return true
  }

  return {
    /** Off in demo mode and in browsers without the File System Access API. */
    supported: !demo.active && canKeepBackupFile(),
    file,
    waiting: waiting && !!file,
    async choose(): Promise<boolean> {
      const handle = await pickBackupFile(`readhound-backup-${localDate(clock.now(), clock.timeZone())}.json`)
      if (!handle) return false
      await rememberBackupFile(db, handle)
      return save(handle)
    },
    async saveNow(): Promise<boolean> {
      const row = await getBackupFile(db)
      return row ? save(row.handle) : false
    },
    async stop() {
      await forgetBackupFile(db)
      setBackupFileWaiting(false)
    },
  }
}
