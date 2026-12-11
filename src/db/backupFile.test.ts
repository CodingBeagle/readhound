import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { parseBackup } from './backup'
import { changesBackup, writeBackupFile } from './backupFile'
import type { Clock } from './clock'
import { LibraryRepository } from './library'
import { ReadhoundDB } from './schema'

const clock: Clock = { now: () => new Date('2026-06-10T10:00:00Z'), timeZone: () => 'Europe/Copenhagen' }

describe('changesBackup', () => {
  it('is true only for tables that go into the backup, in this database', () => {
    expect(changesBackup({ 'idb://readhound/entries/': {} as never }, 'readhound')).toBe(true)
    expect(changesBackup({ 'idb://readhound/settings/:dels': {} as never }, 'readhound')).toBe(true)
    expect(changesBackup({ 'idb://readhound/httpCache/': {} as never }, 'readhound')).toBe(false)
    expect(changesBackup({ 'idb://readhound/fileHandles/': {} as never }, 'readhound')).toBe(false)
    expect(changesBackup({ 'idb://readhound-demo/entries/': {} as never }, 'readhound')).toBe(false)
  })
})

describe('writeBackupFile', () => {
  let db: ReadhoundDB
  beforeEach(async () => {
    db = new ReadhoundDB(`file-${crypto.randomUUID()}`)
    await db.open()
  })
  afterEach(() => db.delete())

  it('writes a complete backup that imports again', async () => {
    await new LibraryRepository(db, clock).addManual({ title: 'Kongens Fald', authors: ['Johannes V. Jensen'] }, { status: 'to_read' } as never)
    let written = ''
    let closed = false
    const handle = {
      name: 'readhound-backup.json',
      createWritable: async () => ({
        write: async (text: string) => {
          written += text
        },
        close: async () => {
          closed = true
        },
      }),
    } as unknown as FileSystemFileHandle
    await writeBackupFile(db, clock, 'test', handle)
    expect(closed).toBe(true)
    const backup = parseBackup(written)
    expect(backup.data.editions.map((e) => e.title)).toEqual(['Kongens Fald'])
    expect(backup.exportedAt).toBe('2026-06-10T10:00:00.000Z')
  })
})
