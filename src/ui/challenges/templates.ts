import { seasonOf, templateDraft, type ChallengeDraft, type TemplateId } from '@/domain/challenges'
import { t } from '@/i18n'

const c = t.challenges

/** A ready-made challenge's name, description and task labels; the seasonal one is named after the season it falls in. */
export function templateCopy(id: TemplateId, today: string): { name: string; description: string; labels: readonly string[] } {
  const copy = c.templates[id]
  const name = id === 'season' ? c.seasonName[seasonOf(today).season] : copy.name
  return { name, description: copy.description, labels: copy.labels }
}

/** A complete draft of a ready-made challenge, ready for the editor. */
export function templateChallenge(id: TemplateId, today: string): ChallengeDraft {
  const copy = templateCopy(id, today)
  return { ...templateDraft(id, today, copy.labels), name: copy.name, description: copy.description }
}
