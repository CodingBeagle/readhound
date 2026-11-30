import { ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { useDemo } from '@/app/services'
import { demoTarget } from '@/lib/demoLink'
import { t } from '@/i18n'
import { HoundLogo } from '@/ui/brand/HoundLogo'
import { Button } from '@/ui/components/ui/button'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'

/**
 * Enter, reset and leave demo mode (sample data in a separate database).
 * `/demo?start=1` starts it straight away and opens Home (or `to`), so the
 * landing page can drop visitors right into the sample library.
 */
export function DemoScreen() {
  const demo = useDemo()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const autoStart = params.get('start') === '1'
  const [busy, setBusy] = useState(autoStart)
  const [message, setMessage] = useState<string>()
  const started = useRef(false)

  useEffect(() => {
    if (!autoStart || started.current) return
    started.current = true
    const target = demoTarget(params.get('to'))
    if (demo.active) {
      navigate(target, { replace: true })
      return
    }
    demo
      .enter()
      .then(() => navigate(target, { replace: true }))
      .catch(() => setBusy(false))
  }, [autoStart, demo, navigate, params])

  async function run(action: () => Promise<void>, done?: string) {
    setBusy(true)
    setMessage(undefined)
    try {
      await action()
      setMessage(done)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ScreenHeader title={t.demo.title} />
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <HoundLogo motion="peek" label={t.mascot} className="size-16 drop-shadow-md" />
          <p>{t.demo.intro}</p>
        </div>
        <p className="flex gap-2 surface p-4 text-sm">
          <ShieldCheck aria-hidden className="size-5 shrink-0" />
          {t.demo.safe}
        </p>
        {demo.active ? (
          <>
            <p className="font-medium">{t.demo.active}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button disabled={busy} onClick={() => void run(demo.reset, t.demo.resetDone)} variant="outline">
                {t.demo.reset}
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  demo.leave()
                  navigate('/')
                }}
              >
                {t.demo.leave}
              </Button>
            </div>
          </>
        ) : (
          <Button
            size="lg"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await demo.enter()
                navigate('/')
              })
            }
          >
            {busy ? t.demo.entering : t.demo.enter}
          </Button>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      </div>
    </>
  )
}
