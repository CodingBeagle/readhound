import { useLiveQuery } from 'dexie-react-hooks'

import { useServices } from '@/app/services'
import { createBackup, libraryCsv, markBackedUp, readsCsv } from '@/db/backup'
import { getBackupFile } from '@/db/backupFile'
import { loadLibrary } from '@/db/queries'
import { getSetting } from '@/db/settings'
import { addDays, BACKUP_SNOOZE_DAYS, isBackupDue } from '@/domain/backup'
import { localDate } from '@/domain/dates'
import { SETTING_BACKUP_SNOOZE, SETTING_LAST_BACKUP } from '@/domain/settings'
import { downloadText } from '@/ui/lib/download'

/** Backup state (last export, whether the reminder is due) and the export actions. */
export function useBackup() {
  const { db, clock, collections } = useServices()
  const state = useLiveQuery(async () => {
    const [exportedAt, snoozedUntil, oldest, file] = await Promise.all([
      getSetting<string | undefined>(db, SETTING_LAST_BACKUP, undefined),
      getSetting<string | undefined>(db, SETTING_BACKUP_SNOOZE, undefined),
      db.entries.orderBy('addedAt').first(),
      getBackupFile(db),
    ])
    // A save to the backup file counts as a backup too.
    const lastBackupAt = [exportedAt, file?.savedAt].filter((d): d is string => !!d).sort().at(-1)
    return { lastBackupAt, due: isBackupDue({ now: clock.now(), lastBackupAt, snoozedUntil, oldestAddedAt: oldest?.addedAt }) }
  }, [db, clock])

  const stamp = () => localDate(clock.now(), clock.timeZone())

  return {
    lastBackupAt: state?.lastBackupAt,
    due: state?.due ?? false,
    async exportJson() {
      const backup = await createBackup(db, clock, __APP_VERSION__)
      downloadText(`readhound-backup-${stamp()}.json`, JSON.stringify(backup, null, 1), 'application/json')
      await markBackedUp(db, clock)
    },
    async exportLibraryCsv() {
      const [books, lists, listItems, categories] = await Promise.all([loadLibrary(db), db.lists.toArray(), db.listItems.toArray(), db.categories.toArray()])
      downloadText(`readhound-library-${stamp()}.csv`, libraryCsv(books, lists, listItems, categories), 'text/csv;charset=utf-8')
    },
    async exportReadsCsv() {
      const [books, sessions] = await Promise.all([loadLibrary(db), db.sessions.toArray()])
      downloadText(`readhound-reads-${stamp()}.csv`, readsCsv(books, sessions), 'text/csv;charset=utf-8')
    },
    snooze: () => collections.setSetting(SETTING_BACKUP_SNOOZE, addDays(clock.now(), BACKUP_SNOOZE_DAYS).toISOString()),
  }
}
