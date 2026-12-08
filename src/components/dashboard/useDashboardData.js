import { useMemo } from 'react'
import { format, startOfWeek, subDays } from 'date-fns'
import { useFitness } from '../../contexts/FitnessContext'
import { useLocale } from '../../contexts/LocaleContext'
import { weightSeries } from '../../lib/stats'
import { exerciseHistory, exerciseRecords, staleMuscles, weeklyMuscleSets } from '../../lib/coach'
import { exerciseTrends, percentChange, recordEvents, weeklyBuckets } from '../../lib/progress'
import { findActiveSession, localIsoDate, statsSessionsOnly } from '../../lib/sessionStatus'
import { goalStreak, weekDays, weeklyGoalOf } from '../../lib/dashboard'

const VOLUME_WEEKS = 12
/** A year back is enough to count a streak of weeks on target. */
const STREAK_WEEKS = 52

/** Everything the dashboard layouts show, computed once from the sessions, weights and settings. */
export function useDashboardData() {
  const { sessions, weightEntries, settings } = useFitness()
  const { locale } = useLocale()
  const nf = useMemo(() => new Intl.NumberFormat(locale === 'en' ? 'en' : 'fr', { maximumFractionDigits: 1 }), [locale])
  const stats = useMemo(() => statsSessionsOnly(sessions), [sessions])
  const activeSession = useMemo(() => findActiveSession(sessions), [sessions])
  const yearWeeks = useMemo(() => weeklyBuckets(stats, STREAK_WEEKS, locale), [stats, locale])
  const weeks = yearWeeks.slice(-VOLUME_WEEKS)
  const thisWeek = weeks[weeks.length - 1]
  const lastWeek = weeks[weeks.length - 2]
  // Trend over complete weeks only: the current week is still being filled.
  const recent4 = weeks.slice(-5, -1).reduce((sum, w) => sum + w.volume, 0)
  const previous4 = weeks.slice(-9, -5).reduce((sum, w) => sum + w.volume, 0)

  const goal = weeklyGoalOf(settings)
  const weekStartIso = localIsoDate(startOfWeek(new Date(), { weekStartsOn: 1 }))
  // A workout in progress counts in the week once one of its sets is checked.
  const liveCounted =
    Boolean(activeSession?.date) &&
    activeSession.date >= weekStartIso &&
    stats.some((s) => s.id === activeSession.id)

  const records = useMemo(() => recordEvents(sessions, 30), [sessions])
  const trends = useMemo(() => exerciseTrends(sessions, { days: 90, limit: 5 }), [sessions])
  const muscleSets = useMemo(() => weeklyMuscleSets(sessions), [sessions])
  const stale = useMemo(() => staleMuscles(sessions), [sessions])

  const unit = settings.weightUnit ?? 'kg'
  const weightData = weightSeries(weightEntries, 90)
  const currentWeight = weightData.length ? weightData[weightData.length - 1].weight : null
  const monthAgo = format(subDays(new Date(), 30), 'yyyy-MM-dd')
  const weightBase = weightData.filter((p) => p.date <= monthAgo).pop() ?? weightData[0]
  const weightChange = currentWeight != null && weightBase ? Math.round((currentWeight - weightBase.weight) * 10) / 10 : 0
  const weightGoal = settings.weightGoal
  // Without a goal a weight change is neither good nor bad; with one, getting closer is good.
  const weightTone =
    weightGoal == null || !weightChange
      ? 'neutral'
      : Math.abs(currentWeight - weightGoal) < Math.abs(weightBase.weight - weightGoal)
        ? 'good'
        : 'bad'

  const forceGoals = Object.entries(settings.exerciseGoals ?? {}).map(([name, target]) => {
    const max = exerciseRecords(exerciseHistory(sessions, name)).weight?.value ?? 0
    return { name, target, max, pct: target ? Math.min(100, Math.round((max / target) * 100)) : 0 }
  })

  return {
    nf,
    activeSession,
    isFresh: stats.length === 0,
    weeks,
    thisWeek,
    lastWeek,
    volumeTrend: percentChange(recent4, previous4),
    weekVolumePct: percentChange(thisWeek.volume, lastWeek.volume),
    sessionDelta: thisWeek.count - lastWeek.count,
    goal,
    streak: goalStreak(yearWeeks, goal),
    days: weekDays(sessions),
    liveCounted,
    records,
    recordsThisWeek: records.filter((r) => r.date >= weekStartIso).length,
    trends,
    muscleSets,
    setsThisWeek: Object.values(muscleSets.current).reduce((sum, n) => sum + n, 0),
    stale,
    weight: {
      unit,
      series: weightData,
      current: currentWeight,
      change: weightChange,
      tone: weightTone,
      goal: weightGoal,
      left: currentWeight != null && weightGoal != null ? Math.abs(Math.round((currentWeight - weightGoal) * 10) / 10) : null,
    },
    forceGoals,
  }
}
