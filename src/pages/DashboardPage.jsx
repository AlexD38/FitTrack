import { useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { SettingsButton } from '../components/SettingsMenu'
import { EmptyState } from '../components/EmptyState'
import { ExerciseDetailSheet } from '../components/ExerciseDetailSheet'
import { TOUR_KEY } from '../components/OnboardingTour'
import { DashboardWeek } from '../components/dashboard/DashboardWeek'
import { DashboardBento } from '../components/dashboard/DashboardBento'
import { DashboardStory } from '../components/dashboard/DashboardStory'
import { useDashboardData } from '../components/dashboard/useDashboardData'
import { useFitness } from '../contexts/FitnessContext'
import { useLocale } from '../contexts/LocaleContext'
import { dashboardLayoutOf } from '../lib/dashboard'

const ONBOARDING_KEY = 'ft-onboarding-seen'

/** The layouts the user picks from in the settings (Week, Bento, Story). */
const LAYOUTS = {
  week: DashboardWeek,
  bento: DashboardBento,
  story: DashboardStory,
}

export function DashboardPage({ onOpenSettings, onGoJournal, onGoWeight }) {
  const { settings } = useFitness()
  const { t } = useLocale()
  const data = useDashboardData()
  const [detailName, setDetailName] = useState(null)
  const [showOnboarding, setShowOnboarding] = useState(() => {
    try {
      // Skip tip banner if the 3-screen tour already covered first-run guidance
      if (localStorage.getItem(TOUR_KEY) === '1') return false
      return localStorage.getItem(ONBOARDING_KEY) !== '1'
    } catch {
      return true
    }
  })

  const dismissOnboarding = () => {
    setShowOnboarding(false)
    try {
      localStorage.setItem(ONBOARDING_KEY, '1')
    } catch {
      /* ignore */
    }
  }

  const Layout = LAYOUTS[dashboardLayoutOf(settings)]

  return (
    <>
      <PageHeader title={t('dashboard.title')} actions={<SettingsButton onClick={onOpenSettings} />} />

      {showOnboarding && !data.isFresh && (
        <div className="ft-onboarding" role="note">
          <div className="ft-onboarding__text">
            <p className="ft-onboarding__title">{t('dashboard.onboardingTitle')}</p>
            <p className="ft-onboarding__body">{t('dashboard.onboardingBody')}</p>
          </div>
          <button type="button" className="ft-btn ft-btn--secondary ft-onboarding__dismiss" onClick={dismissOnboarding}>
            {t('common.gotIt')}
          </button>
        </div>
      )}

      {data.isFresh ? (
        <section className="ft-section ft-glass ft-glass--pad ft-dashboard-hero">
          <EmptyState
            title={t('dashboard.getStartedTitle')}
            message={t('dashboard.getStarted')}
            actionLabel={t('live.startBlank')}
            onAction={onGoJournal}
          />
        </section>
      ) : (
        <Layout data={data} onOpen={setDetailName} onGoJournal={onGoJournal} onGoWeight={onGoWeight} />
      )}

      <ExerciseDetailSheet open={Boolean(detailName)} onClose={() => setDetailName(null)} name={detailName ?? ''} />
    </>
  )
}
