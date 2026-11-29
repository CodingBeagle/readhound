import type { BedtimePhase } from './season'

/**
 * Zico's wardrobe (design doc, Wardrobe): the reader dresses Zico in one hat,
 * one pair of glasses and one outfit, or none of each. The seasonal outfits
 * (December Santa hat, bedtime pyjamas) still win over the reader's pick
 * while they are on; see `resolveLook`.
 */

export const WARDROBE_SLOTS = ['hat', 'glasses', 'outfit'] as const
export type WardrobeSlot = (typeof WARDROBE_SLOTS)[number]

export const HAT_ITEMS = ['wizard', 'beret'] as const
export const GLASSES_ITEMS = ['reading', 'shades'] as const
export const OUTFIT_ITEMS = ['jumper', 'bowtie'] as const

export type HatItem = (typeof HAT_ITEMS)[number]
export type GlassesItem = (typeof GLASSES_ITEMS)[number]
export type OutfitItem = (typeof OUTFIT_ITEMS)[number]

export interface SlotItems {
  hat: HatItem
  glasses: GlassesItem
  outfit: OutfitItem
}

/**
 * How an item becomes available. Every item is free for now; later an item
 * can name the achievement (or tier) that unlocks it, and `isAvailable`
 * checks it against the reader's unlocks.
 */
export type ItemLock = { kind: 'free' } | { kind: 'achievement'; achievement: string }

export interface WardrobeItem<S extends WardrobeSlot = WardrobeSlot> {
  id: SlotItems[S]
  slot: S
  lock: ItemLock
}

const FREE: ItemLock = { kind: 'free' }

/** The whole wardrobe, in the order the picker shows it. */
export const WARDROBE: { [S in WardrobeSlot]: readonly WardrobeItem<S>[] } = {
  hat: HAT_ITEMS.map((id) => ({ id, slot: 'hat', lock: FREE })),
  glasses: GLASSES_ITEMS.map((id) => ({ id, slot: 'glasses', lock: FREE })),
  outfit: OUTFIT_ITEMS.map((id) => ({ id, slot: 'outfit', lock: FREE })),
}

/** True when the reader may wear the item. `unlocked` holds the ids of unlocked achievements. */
export function isAvailable(item: WardrobeItem, unlocked: ReadonlySet<string> = new Set()): boolean {
  return item.lock.kind === 'free' || unlocked.has(item.lock.achievement)
}

/** What the reader picked: an item id per slot, or null for none. */
export type WardrobeChoice = { [S in WardrobeSlot]: SlotItems[S] | null }

export const SETTING_WARDROBE = 'zicoWardrobe'
export const NO_CLOTHES: WardrobeChoice = { hat: null, glasses: null, outfit: null }

/** Reads the stored choice, dropping anything unknown (an item removed in a later version, say). */
export function parseWardrobe(value: unknown): WardrobeChoice {
  if (!value || typeof value !== 'object') return NO_CLOTHES
  const v = value as Record<string, unknown>
  const pick = <S extends WardrobeSlot>(slot: S): SlotItems[S] | null => {
    const id = v[slot]
    return WARDROBE[slot].some((item) => item.id === id) ? (id as SlotItems[S]) : null
  }
  return { hat: pick('hat'), glasses: pick('glasses'), outfit: pick('outfit') }
}

/** Every hat and outfit Zico can be drawn in: the reader's items plus the seasonal ones. */
export type LookHat = HatItem | 'santa' | 'nightcap'
export type LookOutfit = OutfitItem | 'pyjamas'

/** What Zico is wearing right now, ready to draw. */
export interface Look {
  hat: LookHat | null
  glasses: GlassesItem | null
  outfit: LookOutfit | null
  /** Christmas colours for the pyjamas. */
  festive: boolean
  asleep: boolean
}

/**
 * Puts the seasons on top of the reader's pick:
 * - December: the Santa hat replaces any hat, all day and night.
 * - Bedtime (18:00 to 06:00): pyjamas replace the outfit, and the nightcap the
 *   hat unless the Santa hat is on (then the pyjamas are in Christmas colours).
 * - Asleep (midnight to 06:00): as bedtime, and the glasses come off.
 * The reader's own items show whenever no seasonal one covers their slot.
 */
export function resolveLook(choice: WardrobeChoice, { festive, phase }: { festive: boolean; phase: BedtimePhase }): Look {
  const bedtime = phase !== 'day'
  const asleep = phase === 'night'
  return {
    hat: festive ? 'santa' : bedtime ? 'nightcap' : choice.hat,
    glasses: asleep ? null : choice.glasses,
    outfit: bedtime ? 'pyjamas' : choice.outfit,
    festive,
    asleep,
  }
}
