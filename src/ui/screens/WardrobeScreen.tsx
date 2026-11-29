import { Check } from 'lucide-react'

import { NO_CLOTHES, resolveLook, WARDROBE, WARDROBE_SLOTS, isAvailable, type Look, type WardrobeChoice, type WardrobeSlot } from '@/domain/wardrobe'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { WalkingHound } from '@/ui/brand/BarkingBeagle'
import { BuddyArt } from '@/ui/brand/BeagleBuddy'
import { BackLink } from '@/ui/books/BackLink'
import { Button } from '@/ui/components/ui/button'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'
import { useBedtimePhase, useFestive, useSaveWardrobe, useWardrobe } from '@/ui/season/season'

const w = t.wardrobe

/** How Zico looks in the reader's picks in the daytime, outside December: the previews always show the picks themselves. */
const dressed = (choice: WardrobeChoice): Look => resolveLook(choice, { festive: false, phase: 'day' })

/**
 * Zico's wardrobe (design doc, Wardrobe): a big preview on top, then one row
 * per slot with None and each item. A pick is saved straight away.
 */
export function WardrobeScreen() {
  const choice = useWardrobe()
  const save = useSaveWardrobe()
  const festive = useFestive()
  const phase = useBedtimePhase()
  const pick = <S extends WardrobeSlot>(slot: S, id: WardrobeChoice[S]) => void save({ ...choice, [slot]: id })
  const dressedUp = WARDROBE_SLOTS.some((slot) => choice[slot] !== null)
  const notes = [
    phase !== 'day' ? (festive ? w.seasonal.bedtimeSanta : w.seasonal.bedtime) : festive && w.seasonal.santa,
    phase === 'night' && choice.glasses && w.seasonal.asleep,
  ].filter((n): n is string => Boolean(n))

  return (
    <>
      <BackLink />
      <ScreenHeader title={w.title} />
      <p className="-mt-3 mb-4 text-sm text-muted-foreground">{w.intro}</p>

      <div className="animate-rise surface mb-5 flex items-end justify-center gap-2 p-4" role="img" aria-label={w.preview} data-testid="wardrobe-preview">
        <BuddyArt mood="happy" look={dressed(choice)} className="size-40" />
        <div className="w-36 pb-2 text-foreground">
          <WalkingHound look={dressed(choice)} />
        </div>
      </div>
      {notes.map((note) => (
        <p key={note} className="-mt-2 mb-4 text-sm text-muted-foreground" data-testid="wardrobe-seasonal">
          {note}
        </p>
      ))}

      {WARDROBE_SLOTS.map((slot) => (
        <section key={slot} aria-labelledby={`slot-${slot}`} className="mb-5">
          <h2 id={`slot-${slot}`} className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            {w.slots[slot]}
          </h2>
          <div role="radiogroup" aria-labelledby={`slot-${slot}`} className="grid grid-cols-3 gap-2">
            <Tile label={w.none} selected={choice[slot] === null} look={dressed({ ...NO_CLOTHES })} onPick={() => pick(slot, null)} />
            {WARDROBE[slot]
              .filter((item) => isAvailable(item))
              .map((item) => (
                <Tile
                  key={item.id}
                  label={w.items[item.id]}
                  selected={choice[slot] === item.id}
                  look={dressed({ ...NO_CLOTHES, [slot]: item.id })}
                  onPick={() => pick(slot, item.id)}
                />
              ))}
          </div>
        </section>
      ))}

      {dressedUp && (
        <Button variant="outline" onClick={() => void save(NO_CLOTHES)}>
          {w.reset}
        </Button>
      )}
    </>
  )
}

function Tile({ label, selected, look, onPick }: { label: string; selected: boolean; look: Look; onPick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onPick}
      className={cn(
        'relative flex flex-col items-center gap-1 rounded-2xl border bg-card px-1 pt-2 pb-2.5 text-center text-sm font-medium transition-[transform,border-color,box-shadow] active:scale-95',
        'outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected ? 'border-primary shadow-md ring-2 ring-primary' : 'border-border hover:border-primary/50',
      )}
    >
      {selected && (
        <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check aria-hidden className="size-3.5" />
        </span>
      )}
      <BuddyArt mood="happy" look={look} head className="size-20" />
      <span className="leading-tight">{label}</span>
    </button>
  )
}
