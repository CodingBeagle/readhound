import Dexie, { type ObservabilitySet } from 'dexie'
import { FileCheck } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useDemo, useServices } from '@/app/services'
import { changesBackup, getBackupFile, writeBackupFile } from '@/db/backupFile'
import { t } from '@/i18n'
import { canKeepBackupFile, fileWritePermission } from '@/lib/fileAccess'
import { Button } from '@/ui/components/ui/button'

import { setBackupFileWaiting } from './status'
import { useBackupFile } from './useBackupFile'

/** How long after the last change the file is written, so a burst of edits makes one write. */
const SAVE_DELAY_MS = 2000

/**
 * Keeps the backup file up to date (design doc, Backup file): writes it once
 * when the app opens, then a moment after any change to backed-up data and
 * when the app goes to the background. When the browser wants the reader to
 * allow writing again, a small banner asks for the tap.
 */
export function AutoBackupFile() {
  const { db, clock } = useServices()
  const demo = useDemo()
  const backupFile = useBackupFile()
  const [busy, setBusy] = useState(false)
  const enabled = !demo.active && canKeepBackupFile() && !!backupFile.file

  useEffect(() => {
    if (!enabled) return
    let pending = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let writing = false

    /** `quiet`: on opening the app, a missing permission waits for the first change before asking. */
    async function save(quiet = false) {
      clearTimeout(timer)
      if (!pending || writing) return
      const row = await getBackupFile(db)
      if (!row) return
      if ((await fileWritePermission(row.handle)) !== 'granted') {
        if (!quiet) setBackupFileWaiting(true)
        return
      }
      writing = true
      pending = false
      try {
        await writeBackupFile(db, clock, __APP_VERSION__, row.handle)
        setBackupFileWaiting(false)
      } catch {
        pending = true
      } finally {
        writing = false
      }
    }

    function onChange(parts: ObservabilitySet) {
      if (!changesBackup(parts, db.name)) return
      pending = true
      clearTimeout(timer)
      timer = setTimeout(() => void save(), SAVE_DELAY_MS)
    }
    function onHide() {
      if (document.visibilityState === 'hidden') void save()
    }

    void save(true)
    Dexie.on('storagemutated', onChange)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearTimeout(timer)
      Dexie.on.storagemutated.unsubscribe(onChange)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [db, clock, enabled])

  if (!enabled || !backupFile.waiting) return null
  return (
    <div role="status" className="banner mb-4 flex items-center gap-2 rounded-[var(--radius)] bg-muted px-3 py-1 text-sm">
      <FileCheck aria-hidden className="size-4 shrink-0" />
      <span className="flex-1 py-2">{t.screens.profile.backupFile.waiting}</span>
      <Button
        size="sm"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await backupFile.saveNow()
          } finally {
            setBusy(false)
          }
        }}
      >
        {t.screens.profile.backupFile.update}
      </Button>
    </div>
  )
}
