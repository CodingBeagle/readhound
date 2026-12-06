import { useSearchParams } from 'react-router'

import { t } from '@/i18n'
import { ScreenHeader } from '@/ui/layout/ScreenHeader'
import { AboutTab } from '@/ui/profile/AboutTab'
import { BooksTab } from '@/ui/profile/BooksTab'
import { DataTab } from '@/ui/profile/DataTab'
import { GoalsTab } from '@/ui/profile/GoalsTab'
import { LookTab } from '@/ui/profile/LookTab'
import { DEFAULT_PROFILE_TAB, profilePanelId, profileTabFrom, profileTabId, ProfileTabs, type ProfileTab } from '@/ui/profile/ProfileTabs'

const p = t.screens.profile

/**
 * Settings, grouped into sub-tabs (design doc, Screens): Goals, Books, Look, Data and About.
 * The open tab lives in the URL (`/profile?tab=data`), so other screens can link straight to it
 * and it survives going to a sub-screen and back.
 */
export function ProfileScreen() {
  const [params, setParams] = useSearchParams()
  const tab = profileTabFrom(params.get('tab'))
  const select = (next: ProfileTab) =>
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev)
        if (next === DEFAULT_PROFILE_TAB) out.delete('tab')
        else out.set('tab', next)
        return out
      },
      { replace: true },
    )
  return (
    <>
      <ScreenHeader title={p.title} />
      <ProfileTabs value={tab} onChange={select} />
      <div role="tabpanel" id={profilePanelId(tab)} aria-labelledby={profileTabId(tab)} tabIndex={-1} className="outline-none">
        {tab === 'goals' && <GoalsTab />}
        {tab === 'books' && <BooksTab />}
        {tab === 'look' && <LookTab />}
        {tab === 'data' && <DataTab />}
        {tab === 'about' && <AboutTab />}
      </div>
    </>
  )
}
