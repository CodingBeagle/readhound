import { useLiveQuery } from 'dexie-react-hooks'
import { FileCheck, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'

import { useServices } from '@/app/services'
import { isStoragePersisted, requestPersistentStorage } from '@/db'
import { backupCounts, BackupError, parseBackup, restoreBackup, type Backup } from '@/db/backup'
import { t } from '@/i18n'
import { useBackupFile } from '@/ui/backupFile/useBackupFile'
import { Button } from '@/ui/components/ui/button'
import { useBackup } from '@/ui/hooks/useBackup'
import { DangerZone } from '@/ui/profile/DangerZone'
import { Section } from '@/ui/layout/Section'
import { Status } from '@/ui/profile/Status'

const p = t.screens.profile

/** Profile > Data: backups, Goodreads import and the danger zone. */
export function DataTab() {
  return (
    <>
      <BackupSection />
      <GoodreadsSection />
      <DangerZone />
    </>
  )
}

// ---------- Backup ----------

/** The backup file Readhound keeps up to date (design doc, Backup file). */
function BackupFileSection() {
  const backupFile = useBackupFile()
  const [message, setMessage] = useState<string>()
  const f = p.backupFile
  if (!backupFile.supported) return <p className="text-sm text-muted-foreground">{f.unsupported}</p>

  async function run(action: () => Promise<boolean>, done: string) {
    setMessage(undefined)
    try {
      setMessage((await action()) ? done : undefined)
    } catch {
      setMessage(f.notAllowed)
    }
  }

  const file = backupFile.file
  return (
    <div className="flex flex-col gap-2 border-t pt-4">
      <p className="flex items-center gap-2 text-sm font-medium">
        <FileCheck aria-hidden className="size-4 shrink-0" />
        {f.title}
      </p>
      {file ? (
        <>
          <p className="text-sm">
            {f.file(file.name)} {file.savedAt ? f.savedAt(new Date(file.savedAt).toLocaleString()) : f.notSaved}
          </p>
          {file.failedAt && <p className="text-sm text-destructive">{f.failed}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void run(backupFile.saveNow, f.saved)}>
              {f.saveNow}
            </Button>
            <Button size="sm" variant="outline" onClick={() => void run(backupFile.choose, f.saved)}>
              {f.change}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await backupFile.stop()
                setMessage(f.stopped)
              }}
            >
              {f.stop}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{f.intro}</p>
          <Button variant="outline" onClick={() => void run(backupFile.choose, f.saved)}>
            {f.choose}
          </Button>
        </>
      )}
      <Status>{message}</Status>
    </div>
  )
}

/** Whether the browser has promised not to clear the library (design doc, Storage). */
function StorageStatus() {
  const [asked, setAsked] = useState<boolean>()
  const persisted = useLiveQuery(() => isStoragePersisted(), [asked])
  if (persisted === undefined && asked === undefined) return <p className="text-sm text-muted-foreground">{p.storage.unknown}</p>
  if (persisted) {
    return (
      <p className="flex gap-2 text-sm text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        {p.storage.kept}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-2 rounded-md bg-muted p-3 text-sm">
      <p className="flex gap-2 font-medium">
        <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
        {p.storage.notKept}
      </p>
      {asked === false ? (
        <p className="text-muted-foreground">{p.storage.refused}</p>
      ) : (
        <Button size="sm" variant="outline" className="self-start" onClick={async () => setAsked(await requestPersistentStorage())}>
          {p.storage.ask}
        </Button>
      )}
    </div>
  )
}

function BackupSection() {
  const { db } = useServices()
  const backup = useBackup()
  const fileInput = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Backup>()
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  async function pick(file: File | undefined) {
    setError(undefined)
    setMessage(undefined)
    setPending(undefined)
    if (!file) return
    try {
      setPending(parseBackup(await file.text()))
    } catch (e) {
      setError(e instanceof BackupError ? e.message : String(e))
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  async function confirmImport() {
    if (!pending) return
    await restoreBackup(db, pending)
    setPending(undefined)
    setMessage(p.backup.imported)
  }

  const last = backup.lastBackupAt ? new Date(backup.lastBackupAt).toLocaleDateString() : undefined

  return (
    <Section title={p.backup.title}>
      <div className="flex flex-col gap-4 surface p-4">
        <p className="text-sm">{p.backup.intro}</p>
        <p className={backup.due ? 'text-sm font-medium' : 'text-sm text-muted-foreground'}>{last ? p.backup.lastBackup(last) : p.backup.never}</p>
        <StorageStatus />

        <div className="flex flex-col gap-1.5">
          <Button
            onClick={async () => {
              await backup.exportJson()
              setMessage(p.backup.exported)
            }}
          >
            {p.backup.exportJson}
          </Button>
          <p className="text-xs text-muted-foreground">{p.backup.exportJsonHint}</p>
        </div>

        <BackupFileSection />

        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium">{p.backup.exportCsv}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => void backup.exportLibraryCsv()}>
              {p.backup.libraryCsv}
            </Button>
            <Button variant="outline" onClick={() => void backup.exportReadsCsv()}>
              {p.backup.readsCsv}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 border-t pt-4">
          <Button variant="outline" onClick={() => fileInput.current?.click()}>
            {p.backup.importJson}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-label={p.backup.importJson}
            onChange={(e) => void pick(e.target.files?.[0])}
          />
          <p className="text-xs text-muted-foreground">{p.backup.importHint}</p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {pending && (
            <div className="flex flex-col gap-2 rounded-md bg-muted p-3 text-sm">
              <p>{p.backup.importSummary(backupCounts(pending))}</p>
              <p className="font-medium">{p.backup.importWarning}</p>
              <div className="flex gap-2">
                <Button variant="destructive" onClick={() => void confirmImport()}>
                  {p.backup.importConfirm}
                </Button>
                <Button variant="ghost" onClick={() => setPending(undefined)}>
                  {t.common.cancel}
                </Button>
              </div>
            </div>
          )}
        </div>
        <Status>{message}</Status>
      </div>
    </Section>
  )
}

function GoodreadsSection() {
  return (
    <Section title={p.importTitle}>
      <div className="flex flex-col gap-1.5 surface p-4">
        <Button asChild variant="outline">
          <Link to="/import/goodreads">{t.goodreads.profileButton}</Link>
        </Button>
        <p className="text-xs text-muted-foreground">{t.goodreads.profileHint}</p>
      </div>
    </Section>
  )
}
