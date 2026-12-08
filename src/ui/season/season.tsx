import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { useDemo, useServices } from '@/app/services'
import { deleteSetting, putSetting } from '@/db/settings'
import { bedtimePhase, demoBedtimePhase, isDecember, msUntilBedtimeChange, msUntilRecheck, type BedtimePhase } from '@/domain/season'
import { SETTING_DEMO_DECEMBER, SETTING_DEMO_DREAM, SETTING_DEMO_PYJAMAS, SETTING_DREAM_CLOSED, SETTING_WARDROBE } from '@/domain/settings'
import { NO_CLOTHES, parseWardrobe, resolveLook, type Look, type WardrobeChoice } from '@/domain/wardrobe'
import { useSetting } from '@/ui/hooks/useSetting'

const FestiveContext = createContext(false)
const BedtimeContext = createContext<BedtimePhase>('day')
const WardrobeContext = createContext<WardrobeChoice>(NO_CLOTHES)

/** True while Zico is dressed for December. Outside the provider (tests, icons) he never is. */
// oxlint-disable-next-line react/only-export-components
export function useFestive(): boolean {
  return useContext(FestiveContext)
}

/** True while Zico is fast asleep (midnight to 06:00). Outside the provider he never is. */
// oxlint-disable-next-line react/only-export-components
export function useAsleep(): boolean {
  return useContext(BedtimeContext) === 'night'
}

/** The bedtime phase itself: day, evening (pyjamas) or night (asleep). */
// oxlint-disable-next-line react/only-export-components
export function useBedtimePhase(): BedtimePhase {
  return useContext(BedtimeContext)
}

/** What the reader picked in Zico's wardrobe. Outside the provider he wears nothing extra. */
// oxlint-disable-next-line react/only-export-components
export function useWardrobe(): WardrobeChoice {
  return useContext(WardrobeContext)
}

/** What Zico wears right now: the reader's wardrobe with the season and the hour on top. */
// oxlint-disable-next-line react/only-export-components
export function useLook(): Look {
  const choice = useContext(WardrobeContext)
  const festive = useContext(FestiveContext)
  const phase = useContext(BedtimeContext)
  return useMemo(() => resolveLook(choice, { festive, phase }), [choice, festive, phase])
}

/**
 * Follows a test on the local clock, checking again when `wait` says it may
 * have changed, and whenever the app comes back to the screen (a phone that
 * slept through 18:00 may have held the timer back).
 */
function useLocalClock<T>(test: (now: Date, timeZone: string) => T, wait: (now: Date, timeZone: string) => number): T {
  const { clock } = useServices()
  const [value, setValue] = useState(() => test(clock.now(), clock.timeZone()))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const check = () => {
      clearTimeout(timer)
      const now = clock.now()
      setValue(test(now, clock.timeZone()))
      timer = setTimeout(check, wait(now, clock.timeZone()))
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    check()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [clock, test, wait])
  return value
}

/** Sets or clears an attribute on <html>, as a CSS hook for anything seasonal that is pure styling. */
function useRootFlag(name: string, on: boolean) {
  useEffect(() => {
    document.documentElement.toggleAttribute(name, on)
    return () => document.documentElement.removeAttribute(name)
  }, [name, on])
}

/**
 * Dresses Zico for the season and the hour. December mode is on for the whole
 * of December in local time (checked again around midnight), pyjama time from
 * 18:00 to 06:00 (checked again just after each switch). In demo mode either
 * can also be forced on by its demo toggle.
 */
export function FestiveProvider({ children }: { children: ReactNode }) {
  const demo = useDemo()
  const december = useLocalClock(isDecember, msUntilRecheck)
  const clockPhase = useLocalClock(bedtimePhase, msUntilBedtimeChange)
  const forcedDecember = useDemoDecember()
  const forcedPyjamas = useDemoPyjamas()
  const festive = december || (demo.active && forcedDecember === true)
  const forcedPhase = demo.active ? forcedPyjamas : undefined
  // A demo phase only ever adds bedtime: forcing evening at 02:00 still leaves him asleep.
  const phase: BedtimePhase = clockPhase === 'night' || forcedPhase === 'night' ? 'night' : clockPhase === 'evening' || forcedPhase ? 'evening' : 'day'
  useRootFlag('data-festive', festive)
  useRootFlag('data-bedtime', phase !== 'day')
  useRootFlag('data-asleep', phase === 'night')
  const wardrobe = useStoredWardrobe()
  return (
    <FestiveContext value={festive}>
      <BedtimeContext value={phase}>
        <WardrobeContext value={wardrobe}>{children}</WardrobeContext>
      </BedtimeContext>
    </FestiveContext>
  )
}

/**
 * December mode decided by the page itself rather than the app's clock and
 * demo switches: the landing page, which has no library or settings, uses it
 * so the logo and Zico wear their Santa hats there too.
 */
export function FestiveScope({ festive, children }: { festive: boolean; children: ReactNode }) {
  return <FestiveContext value={festive}>{children}</FestiveContext>
}

/** The wardrobe setting, kept as one object until it changes so Zico's artwork does not redraw for nothing. */
function useStoredWardrobe(): WardrobeChoice {
  const stored = useSetting(SETTING_WARDROBE, (v) => JSON.stringify(parseWardrobe(v)))
  return useMemo(() => (stored ? (JSON.parse(stored) as WardrobeChoice) : NO_CLOTHES), [stored])
}

/** Saves what Zico wears. A plain setting, so it goes into backups with the rest. */
// oxlint-disable-next-line react/only-export-components
export function useSaveWardrobe() {
  const { db } = useServices()
  return (choice: WardrobeChoice) => putSetting(db, SETTING_WARDROBE, choice)
}

/** A demo-only switch's value (always false outside demo mode), undefined while loading. */
function useDemoSwitch(key: string): boolean | undefined {
  const { db } = useServices()
  const demo = useDemo()
  return useLiveQuery(async () => (demo.active ? (await db.settings.get(key))?.value === true : false), [db, demo.active, key])
}

/** Saves a demo-only switch. It lives in the demo database, so the real library never sees it. */
function useSetDemoSwitch(key: string) {
  const { db } = useServices()
  const demo = useDemo()
  return async (on: boolean) => {
    if (!demo.active) return
    if (on) await putSetting(db, key, true)
    else await deleteSetting(db, key)
  }
}

/** The December demo toggle's value (always false outside demo mode), undefined while loading. */
// oxlint-disable-next-line react/only-export-components
export const useDemoDecember = () => useDemoSwitch(SETTING_DEMO_DECEMBER)
// oxlint-disable-next-line react/only-export-components
export const useSetDemoDecember = () => useSetDemoSwitch(SETTING_DEMO_DECEMBER)
/** The demo's "Morning dream" switch: Zico's dream card on Home at any time of day. */
// oxlint-disable-next-line react/only-export-components
export const useDemoDream = () => useDemoSwitch(SETTING_DEMO_DREAM)
/** Saves the "Morning dream" switch; turning it on brings back a dream card closed earlier. */
// oxlint-disable-next-line react/only-export-components
export function useSetDemoDream() {
  const { db } = useServices()
  const demo = useDemo()
  const set = useSetDemoSwitch(SETTING_DEMO_DREAM)
  return async (on: boolean) => {
    if (!demo.active) return
    await set(on)
    if (on) await deleteSetting(db, SETTING_DREAM_CLOSED)
  }
}
/**
 * The bedtime phase the demo forces: 'evening' (pyjamas), 'night' (asleep), or
 * null for the real clock (always null outside demo mode); undefined while loading.
 */
// oxlint-disable-next-line react/only-export-components
export function useDemoPyjamas(): 'evening' | 'night' | null | undefined {
  const { db } = useServices()
  const demo = useDemo()
  return useLiveQuery(async () => (demo.active ? (demoBedtimePhase((await db.settings.get(SETTING_DEMO_PYJAMAS))?.value) ?? null) : null), [db, demo.active])
}

/** Saves the demo bedtime phase (null for the real clock), in the demo database only. */
// oxlint-disable-next-line react/only-export-components
export function useSetDemoPyjamas() {
  const { db } = useServices()
  const demo = useDemo()
  return async (phase: 'evening' | 'night' | null) => {
    if (!demo.active) return
    if (phase) await putSetting(db, SETTING_DEMO_PYJAMAS, phase)
    else await deleteSetting(db, SETTING_DEMO_PYJAMAS)
  }
}

type Listener = () => void
const snowListeners = new Set<Listener>()

/** Starts a snow shower right away (the demo's "Make it snow" button). */
// oxlint-disable-next-line react/only-export-components
export function letItSnow() {
  snowListeners.forEach((fn) => fn())
}

// oxlint-disable-next-line react/only-export-components
export function onLetItSnow(fn: Listener): () => void {
  snowListeners.add(fn)
  return () => snowListeners.delete(fn)
}
