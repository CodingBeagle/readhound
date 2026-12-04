import { ChevronRight, Wrench } from 'lucide-react'
import { Link } from 'react-router'

import { useServices } from '@/app/services'
import { today as todayOf } from '@/db/clock'
import { TEMPLATE_IDS, templateDraft } from '@/domain/challenges'
import { t } from '@/i18n'
import { BackLink } from '@/ui/books/BackLink'
import { ChallengeBadge } from '@/ui/challenges/ChallengeBadge'
import { templateCopy } from '@/ui/challenges/templates'
import { windowLabel } from '@/ui/challenges/describe'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'

const c = t.challenges

/** Pick a ready-made challenge or start from scratch; either opens the editor. */
export function NewChallengeScreen() {
  const { clock } = useServices()
  const today = todayOf(clock)
  return (
    <>
      <BackLink />
      <ScreenHeader title={c.pickTitle} />
      <p className="-mt-3 mb-5 text-sm text-muted-foreground">{c.pickIntro}</p>
      <Link to="/challenges/create" className="surface mb-6 flex items-center gap-3 p-4 transition-transform active:scale-[0.99]">
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary bg-[image:var(--primary-paint)] text-primary-foreground shadow-md">
          <Wrench className="size-6" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="card-title font-semibold">{c.ownTitle}</span>
          <span className="text-sm text-muted-foreground">{c.ownBody}</span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Link>
      <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">{c.readyMade}</h2>
      <ul className="stagger tint-cycle grid gap-3 sm:grid-cols-2">
        {TEMPLATE_IDS.map((id) => {
          const draft = templateDraft(id, today)
          const copy = templateCopy(id, today)
          return (
            <li key={id} className="surface">
              <Link to={`/challenges/create?template=${id}`} className="flex h-full items-center gap-3 p-3 transition-transform active:scale-[0.99]" data-testid="challenge-template">
                <ChallengeBadge icon={draft.icon} colour={draft.colour} earned />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="card-title font-semibold">{copy.name}</span>
                  <span className="text-sm text-muted-foreground">{copy.description}</span>
                  <span className="text-xs text-muted-foreground">{windowLabel(draft)}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )
}
