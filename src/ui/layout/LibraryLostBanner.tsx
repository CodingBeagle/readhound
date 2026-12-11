import { ArchiveRestore } from 'lucide-react'
import { Link } from 'react-router'

import { t } from '@/i18n'
import { Button } from '@/ui/components/ui/button'
import { useLibraryLoss } from '@/ui/hooks/useLibraryLoss'
import { profileLink } from '@/ui/profile/ProfileTabs'

const l = t.screens.profile.lost

/** Says so plainly when the library went missing between visits (design doc, Storage). */
export function LibraryLostBanner() {
  const { lostBooks, startFresh } = useLibraryLoss()
  if (!lostBooks) return null
  return (
    <aside role="alert" aria-label={l.title} className="mb-5 flex flex-col gap-3 rounded-[var(--radius)] border-2 border-destructive/60 bg-destructive/5 p-4 text-sm">
      <div className="flex gap-3">
        <ArchiveRestore aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
        <div>
          <p className="font-semibold">{l.title}</p>
          <p className="text-muted-foreground">{l.body(lostBooks)}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" asChild>
          <Link to={profileLink('data')}>{l.restore}</Link>
        </Button>
        <Button size="sm" variant="ghost" onClick={startFresh}>
          {l.startFresh}
        </Button>
      </div>
    </aside>
  )
}
