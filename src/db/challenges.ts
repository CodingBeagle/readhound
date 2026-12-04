/** Reading challenges: create, edit, tick off and delete (design doc, Reading challenges). */
import { normaliseChallenge, type Challenge, type ChallengeDraft, type ChallengeTask, type TaskDraft } from '@/domain/challenges'

import { newId, today, type Clock } from './clock'
import type { ReadhoundDB } from './schema'

/** Gives every task an id, keeping ids that are already there. */
function withIds(tasks: readonly TaskDraft[]): ChallengeTask[] {
  return tasks.map((task) => ({ ...task, id: task.id || newId() }) as ChallengeTask)
}

const clean = (draft: ChallengeDraft) => ({
  name: draft.name.trim(),
  description: draft.description?.trim() || undefined,
  icon: draft.icon,
  colour: draft.colour,
  from: draft.from || undefined,
  to: draft.to || undefined,
  template: draft.template,
})

export async function createChallenge(db: ReadhoundDB, clock: Clock, draft: ChallengeDraft): Promise<string> {
  const now = clock.now().toISOString()
  const challenge: Challenge = { id: newId(), ...clean(draft), tasks: withIds(draft.tasks), createdAt: now, updatedAt: now }
  await db.challenges.add(challenge)
  return challenge.id
}

/** Saves an edited challenge. Ticks on manual tasks that are kept stay as they were. */
export async function updateChallenge(db: ReadhoundDB, clock: Clock, id: string, draft: ChallengeDraft): Promise<void> {
  const existing = await db.challenges.get(id)
  if (!existing) throw new Error('That challenge no longer exists.')
  await db.challenges.put({ ...existing, ...clean(draft), tasks: withIds(draft.tasks), updatedAt: clock.now().toISOString() })
}

/** Ticks a checklist task off (dated today) or opens it again. */
export async function setManualTaskDone(db: ReadhoundDB, clock: Clock, challengeId: string, taskId: string, done: boolean): Promise<void> {
  await db.transaction('rw', db.challenges, async () => {
    const c = await db.challenges.get(challengeId)
    if (!c) return
    const tasks = c.tasks.map((t) => (t.id === taskId && t.kind === 'manual' ? { ...t, doneOn: done ? today(clock) : undefined } : t))
    await db.challenges.put({ ...c, tasks, updatedAt: clock.now().toISOString() })
  })
}

export async function deleteChallenge(db: ReadhoundDB, id: string): Promise<void> {
  await db.challenges.delete(id)
}

export interface ChallengeData {
  challenges: Challenge[]
  listEntries: Map<string, Set<string>>
}

/** Every challenge plus what their rules need beyond the stats model. */
export async function loadChallengeData(db: ReadhoundDB): Promise<ChallengeData> {
  const [challenges, listItems] = await Promise.all([db.challenges.toArray(), db.listItems.toArray()])
  const listEntries = new Map<string, Set<string>>()
  for (const item of listItems) listEntries.set(item.listId, (listEntries.get(item.listId) ?? new Set()).add(item.entryId))
  return { challenges: challenges.map(normaliseChallenge), listEntries }
}
