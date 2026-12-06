import { Shirt } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { Link } from 'react-router'

import { QUOTE_THEMES, quotesFor, type QuoteTheme } from '@/domain/quotes'
import { t } from '@/i18n'
import { ChipToggle } from '@/ui/components/ChipToggle'
import { Button } from '@/ui/components/ui/button'
import { BuddyArt } from '@/ui/brand/BeagleBuddy'
import { Section } from '@/ui/layout/Section'
import { barkSoundEnabled, saveBarkSound, subscribeBarkSound } from '@/ui/motion/bookAddedBark'
import { ThemePicker } from '@/ui/theme/ThemePicker'
import { useQuoteData, useQuoteSettings, useSavedQuotes, useSaveQuoteSettings } from '@/ui/hooks/useQuotes'

const p = t.screens.profile

/** Profile > Look: theme, Zico's wardrobe, his quotes and sounds. */
export function LookTab() {
  return (
    <>
      <Section title={p.appearance.title}>
        <p className="mb-3 text-sm text-muted-foreground">{p.appearance.intro}</p>
        <ThemePicker />
      </Section>
      <WardrobeSection />
      <QuotesSection />
      <SoundsSection />
    </>
  )
}

function WardrobeSection() {
  const w = t.wardrobe
  return (
    <Section title={w.title}>
      <div className="flex items-center gap-3">
        <BuddyArt mood="happy" className="size-16 shrink-0" />
        <div className="min-w-0">
          <p className="mb-2 text-sm text-muted-foreground">{w.profileHint}</p>
          <Button asChild variant="outline">
            <Link to="/wardrobe">
              <Shirt aria-hidden />
              {w.open}
            </Link>
          </Button>
        </div>
      </div>
    </Section>
  )
}

function SoundsSection() {
  const bark = useSyncExternalStore(subscribeBarkSound, barkSoundEnabled, barkSoundEnabled)
  return (
    <Section title={p.sounds.title}>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span className="font-medium">{p.sounds.bark}</span>
        <input type="checkbox" role="switch" className="size-5 accent-[var(--primary)]" checked={bark} onChange={(e) => saveBarkSound(e.target.checked)} />
      </label>
      <p className="mt-1 text-sm text-muted-foreground">{p.sounds.hint}</p>
    </Section>
  )
}

function QuotesSection() {
  const settings = useQuoteSettings()
  const save = useSaveQuoteSettings()
  const data = useQuoteData(true)
  const saved = useSavedQuotes(true)
  if (!settings) return null
  const q = p.quotes
  const toggle = (theme: QuoteTheme) =>
    void save({ ...settings, themes: settings.themes.includes(theme) ? settings.themes.filter((x) => x !== theme) : [...settings.themes, theme] })
  return (
    <Section title={q.title}>
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span className="font-medium">{q.toggle}</span>
        <input
          type="checkbox"
          role="switch"
          className="size-5 accent-[var(--primary)]"
          checked={settings.enabled}
          onChange={(e) => void save({ ...settings, enabled: e.target.checked })}
        />
      </label>
      <p className="mt-1 text-sm text-muted-foreground">{q.hint}</p>
      {settings.enabled && (
        <div role="group" aria-label={q.themes} className="mt-4">
          <p className="font-medium">{q.themes}</p>
          <p className="mb-2 text-sm text-muted-foreground">{q.themesHint}</p>
          <div className="flex flex-wrap gap-2">
            <ChipToggle pressed={settings.themes.length === 0} onClick={() => void save({ ...settings, themes: [] })}>
              {q.all}
            </ChipToggle>
            {QUOTE_THEMES.map((theme) => (
              <ChipToggle key={theme} pressed={settings.themes.includes(theme)} onClick={() => toggle(theme)}>
                {t.quoteThemes[theme]}
              </ChipToggle>
            ))}
          </div>
          {data && <p className="mt-2 text-sm text-muted-foreground">{q.count(quotesFor(data, settings.themes).length)}</p>}
        </div>
      )}
      <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span className="font-medium">{q.savedToggle}</span>
        <input
          type="checkbox"
          role="switch"
          className="size-5 accent-[var(--primary)]"
          checked={settings.saved}
          onChange={(e) => void save({ ...settings, saved: e.target.checked })}
        />
      </label>
      <p className="mt-1 text-sm text-muted-foreground">{q.savedHint}</p>
      {saved && <p className="mt-2 text-sm text-muted-foreground" data-testid="saved-quote-count">{saved.length ? q.savedCount(saved.length) : q.savedNone}</p>}
    </Section>
  )
}
