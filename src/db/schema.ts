import Dexie, { type EntityTable } from 'dexie'

import type { Challenge } from '@/domain/challenges'
import type {
  Author,
  Category,
  CoverPhoto,
  Edition,
  Goal,
  LibraryEntry,
  List,
  ListItem,
  Note,
  Read,
  ReadingSession,
  Series,
  SeriesMember,
  Setting,
  Work,
} from '@/domain/types'
import type { CacheEntry } from '@/sources/http'

interface HttpCacheRow extends CacheEntry {
  key: string
}

/**
 * The file the backup is kept in (design doc, Backup file). Holds a browser
 * file handle, so it stays on this device and is never part of a backup.
 */
export interface BackupFileRow {
  key: string
  handle: FileSystemFileHandle
  /** The file's name as the picker returned it. */
  name: string
  /** Last time the file was written. */
  savedAt?: string
  /** Set when the last write failed; cleared by the next good one. */
  failedAt?: string
}

/** The local IndexedDB database. Screens and stats reach it only through the repositories in `db/`. */
export class ReadhoundDB extends Dexie {
  works!: EntityTable<Work, 'id'>
  editions!: EntityTable<Edition, 'id'>
  authors!: EntityTable<Author, 'id'>
  entries!: EntityTable<LibraryEntry, 'id'>
  reads!: EntityTable<Read, 'id'>
  sessions!: EntityTable<ReadingSession, 'id'>
  lists!: EntityTable<List, 'id'>
  listItems!: Dexie.Table<ListItem, [string, string]>
  categories!: EntityTable<Category, 'id'>
  notes!: EntityTable<Note, 'id'>
  goals!: EntityTable<Goal, 'year'>
  settings!: EntityTable<Setting, 'key'>
  httpCache!: EntityTable<HttpCacheRow, 'key'>
  series!: EntityTable<Series, 'id'>
  seriesMembers!: EntityTable<SeriesMember, 'id'>
  covers!: EntityTable<CoverPhoto, 'id'>
  challenges!: EntityTable<Challenge, 'id'>
  fileHandles!: EntityTable<BackupFileRow, 'key'>

  constructor(name = 'readhound') {
    super(name)
    // Works, editions and authors are unique by source reference (manual ones have none).
    this.version(1).stores({
      works: 'id, &[sourceRef.source+sourceRef.id], *authorIds',
      editions: 'id, workId, &[sourceRef.source+sourceRef.id], isbn13',
      authors: 'id, &[sourceRef.source+sourceRef.id]',
      entries: 'id, &editionId, status, addedAt',
      reads: 'id, entryId, endedOn',
      sessions: 'id, readId, startedAt',
      lists: 'id, sortOrder',
      listItems: '[listId+entryId], listId, entryId',
      categories: 'id, kind',
      notes: 'id, entryId, readId',
      goals: 'year',
      settings: 'key',
      httpCache: 'key',
    })
    // Series tracking: a series and its members, linked to works (design doc, Series).
    this.version(2).stores({
      series: 'id, name, wikidataId',
      seriesMembers: 'id, seriesId, workId, olWorkId, wikidataId',
    })
    // Cover photos taken or picked by the reader (design doc, Cover photos).
    this.version(3).stores({
      covers: 'id, editionId',
    })
    // Reading challenges (design doc, Reading challenges).
    this.version(4).stores({
      challenges: 'id, createdAt',
    })
    // The backup file this device keeps up to date (design doc, Backup file). Not in backups.
    this.version(5).stores({
      fileHandles: 'key',
    })
  }
}

export const db = new ReadhoundDB()

/** Whether the browser has agreed not to evict our data; undefined when it can't say. */
export async function isStoragePersisted(): Promise<boolean | undefined> {
  try {
    return await navigator.storage?.persisted?.()
  } catch {
    return undefined
  }
}

/** Asks the browser not to evict our data (design doc, Storage). */
export async function requestPersistentStorage(): Promise<boolean> {
  return (await navigator.storage?.persist?.()) ?? false
}
