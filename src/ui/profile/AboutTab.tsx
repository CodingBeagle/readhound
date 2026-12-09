import { MessageSquareText, Snowflake } from 'lucide-react'
import { Link } from 'react-router'

import { useDemo, useServices } from '@/app/services'
import { currentFeedbackUrl } from '@/lib/feedback'
import { t } from '@/i18n'
import { Button } from '@/ui/components/ui/button'
import { Section } from '@/ui/layout/Section'
import { prefersReducedMotion } from '@/ui/motion/bookAddedConfetti'
import { dreamsOn, isDreamMorning } from '@/domain/dreams'
import { useLastDreamNight } from '@/ui/dreams/useDreams'
import { letItSnow, useAsleep, useBedtimePhase, useDemoDecember, useDemoDream, useDemoPyjamas, useFestive, useSetDemoDecember, useSetDemoDream, useSetDemoPyjamas } from '@/ui/season/season'
import { useTheme } from '@/ui/theme/useTheme'

const p = t.screens.profile

/** Profile > About: version, privacy, the landing page, feedback and demo mode. */
export function AboutTab() {
  return (
    <>
      <Section title={p.about.title}>
        <p className="text-sm text-muted-foreground">{p.about.version(__APP_VERSION__)}</p>
        <p className="mt-2 text-sm text-muted-foreground">{p.about.privacy}</p>
        {/* The landing page is a separate page, so a full page load, not a router link. */}
        <a href={`${import.meta.env.BASE_URL}welcome/`} className="mt-2 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">
          {p.about.landing}
        </a>
      </Section>
      <FeedbackSection />
      <Section title={p.demo.title}>
        <p className="mb-3 text-sm text-muted-foreground">{p.demo.intro}</p>
        <Button asChild variant="outline">
          <Link to="/demo">{p.demo.open}</Link>
        </Button>
        <DemoDecember />
        <DemoPyjamas />
        <DemoDream />
      </Section>
    </>
  )
}

/** Opens a prefilled GitHub issue in a new tab (src/lib/feedback.ts). */
function FeedbackSection() {
  const [theme] = useTheme()
  return (
    <Section title={p.about.feedback}>
      <p className="mb-3 text-sm text-muted-foreground">{p.about.feedbackHint}</p>
      <Button asChild variant="outline">
        <a href={currentFeedbackUrl('app', theme)} target="_blank" rel="noopener noreferrer" data-testid="feedback-link">
          <MessageSquareText aria-hidden />
          {p.about.feedback}
        </a>
      </Button>
    </Section>
  )
}

/** Demo only: put Zico's December hat and snow on whenever you like. */
function DemoDecember() {
  const demo = useDemo()
  const forced = useDemoDecember()
  const setForced = useSetDemoDecember()
  const festive = useFestive()
  if (!demo.active || forced === undefined) return null
  const d = p.demo
  return (
    <div className="mt-4 border-t pt-4">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span className="font-medium">{d.december}</span>
        <input type="checkbox" role="switch" className="size-5 accent-[var(--primary)]" checked={forced || festive} disabled={festive && !forced} onChange={(e) => void setForced(e.target.checked)} />
      </label>
      <p className="mt-1 text-sm text-muted-foreground">{festive && !forced ? d.decemberOn : d.decemberHint}</p>
      {festive &&
        (prefersReducedMotion() ? (
          <p className="mt-2 text-sm text-muted-foreground">{d.snowReduced}</p>
        ) : (
          <Button variant="outline" className="mt-3" onClick={letItSnow}>
            <Snowflake aria-hidden />
            {d.snowNow}
          </Button>
        ))}
    </div>
  )
}

/** Demo only: put Zico in his pyjamas, or to sleep, whatever the time. */
function DemoPyjamas() {
  const demo = useDemo()
  const forced = useDemoPyjamas()
  const setForced = useSetDemoPyjamas()
  const phase = useBedtimePhase()
  if (!demo.active || forced === undefined) return null
  const d = p.demo
  // What the real clock says on its own, so a switch it already turns on shows as on and locked.
  const realEvening = phase !== 'day' && !forced
  const realNight = phase === 'night' && forced !== 'night'
  return (
    <div className="mt-4 border-t pt-4">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span className="font-medium">{d.pyjamas}</span>
        <input type="checkbox" role="switch" className="size-5 accent-[var(--primary)]" checked={phase !== 'day'} disabled={realEvening} onChange={(e) => void setForced(e.target.checked ? 'evening' : null)} />
      </label>
      <p className="mt-1 text-sm text-muted-foreground">{realEvening ? d.pyjamasOn : d.pyjamasHint}</p>
      <label className="mt-2 flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span className="font-medium">{d.asleep}</span>
        <input type="checkbox" role="switch" className="size-5 accent-[var(--primary)]" checked={phase === 'night'} disabled={realNight} onChange={(e) => void setForced(e.target.checked ? 'night' : forced ? 'evening' : null)} />
      </label>
      <p className="mt-1 text-sm text-muted-foreground">{realNight ? d.asleepOn : d.asleepHint}</p>
    </div>
  )
}

/** Demo only: Zico's morning dream card on Home, whatever the time. */
function DemoDream() {
  const demo = useDemo()
  const { clock } = useServices()
  const forced = useDemoDream()
  const setForced = useSetDemoDream()
  const asleep = useAsleep()
  const night = useLastDreamNight()
  if (!demo.active || forced === undefined) return null
  const d = p.demo
  // A morning after a night Zico dreamt shows the card anyway.
  const morning = !asleep && dreamsOn(night) && isDreamMorning(clock.now(), clock.timeZone())
  return (
    <div className="mt-4 border-t pt-4">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span className="font-medium">{d.dream}</span>
        <input type="checkbox" role="switch" className="size-5 accent-[var(--primary)]" checked={forced || morning} disabled={morning && !forced} onChange={(e) => void setForced(e.target.checked)} />
      </label>
      <p className="mt-1 text-sm text-muted-foreground">{morning && !forced ? d.dreamOn : d.dreamHint}</p>
      <Link to="/dreams" className="mt-2 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">
        {t.dreams.open}
      </Link>
    </div>
  )
}
