import { DatabaseBackup, Info, Library, Palette, Target, type LucideIcon } from 'lucide-react'
import { useRef } from 'react'

import { t } from '@/i18n'
import { cn } from '@/lib/utils'

/** Profile's sub-tabs, in display order. The first is the default and has no `?tab=` in the URL. */
export const PROFILE_TABS = ['goals', 'books', 'look', 'data', 'about'] as const
export type ProfileTab = (typeof PROFILE_TABS)[number]
export const DEFAULT_PROFILE_TAB: ProfileTab = 'goals'

const ICONS: Record<ProfileTab, LucideIcon> = { goals: Target, books: Library, look: Palette, data: DatabaseBackup, about: Info }

/** The tab a `?tab=` value names; anything unknown falls back to the default tab. */
export const profileTabFrom = (value: string | null): ProfileTab => (PROFILE_TABS as readonly string[]).includes(value ?? '') ? (value as ProfileTab) : DEFAULT_PROFILE_TAB

/** A link to one Profile tab, for other screens (e.g. Stats → set a goal). */
export const profileLink = (tab: ProfileTab) => (tab === DEFAULT_PROFILE_TAB ? '/profile' : `/profile?tab=${tab}`)

export const profileTabId = (tab: ProfileTab) => `profile-tab-${tab}`
export const profilePanelId = (tab: ProfileTab) => `profile-panel-${tab}`

/** A row of five icon-and-label tabs that fits a phone screen without scrolling (WAI-ARIA tabs, arrow keys move). */
export function ProfileTabs({ value, onChange }: { value: ProfileTab; onChange: (tab: ProfileTab) => void }) {
  const refs = useRef<Partial<Record<ProfileTab, HTMLButtonElement | null>>>({})
  const labels = t.screens.profile.tabs

  function onKeyDown(e: React.KeyboardEvent) {
    const i = PROFILE_TABS.indexOf(value)
    const next =
      e.key === 'ArrowRight' ? PROFILE_TABS[(i + 1) % PROFILE_TABS.length]
      : e.key === 'ArrowLeft' ? PROFILE_TABS[(i - 1 + PROFILE_TABS.length) % PROFILE_TABS.length]
      : e.key === 'Home' ? PROFILE_TABS[0]
      : e.key === 'End' ? PROFILE_TABS[PROFILE_TABS.length - 1]
      : undefined
    if (!next) return
    e.preventDefault()
    onChange(next)
    refs.current[next]?.focus()
  }

  return (
    <div role="tablist" aria-label={labels.label} className="mb-6 grid grid-cols-5 gap-1 surface p-1" onKeyDown={onKeyDown}>
      {PROFILE_TABS.map((tab) => {
        const Icon = ICONS[tab]
        const selected = tab === value
        return (
          <button
            key={tab}
            ref={(el) => {
              refs.current[tab] = el
            }}
            type="button"
            role="tab"
            id={profileTabId(tab)}
            aria-selected={selected}
            aria-controls={profilePanelId(tab)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab)}
            className={cn(
              'flex min-h-14 flex-col items-center justify-center gap-1 rounded-md px-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              selected ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon aria-hidden className="size-5" />
            <span className="truncate">{labels[tab]}</span>
          </button>
        )
      })}
    </div>
  )
}
