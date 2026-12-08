import { addDays, startOfWeek } from 'date-fns'
import { isActiveSession, isUpcomingSession, localIsoDate } from './sessionStatus'

const WEEK = { weekStartsOn: 1 }

/** Dashboard layouts the user can pick in the settings; the first one is the default. */
export const DASHBOARD_LAYOUTS = ['week', 'bento', 'story']

export function dashboardLayoutOf(settings) {
  return DASHBOARD_LAYOUTS.includes(settings?.dashboardLayout) ? settings.dashboardLayout : DASHBOARD_LAYOUTS[0]
}

/** Sessions per week the user aims for (settings, 1 to 6; up to 7 is accepted). */
export function weeklyGoalOf(settings) {
  const n = Math.round(Number(settings?.weeklyGoal))
  return Number.isFinite(n) && n >= 1 && n <= 7 ? n : 3
}

const STATE_RANK = { rest: 0, planned: 1, done: 2, live: 3 }

/**
 * The current week, Monday to Sunday: for each day, `live` (a workout in progress), `done`,
 * `planned` (an upcoming session) or `rest`, and whether it is today.
 */
export function weekDays(sessions, today = new Date()) {
  const start = startOfWeek(today, WEEK)
  const todayIso = localIsoDate(today)
  const byDate = new Map()
  for (const s of sessions ?? []) {
    if (!s?.date) continue
    const state = isActiveSession(s) ? 'live' : isUpcomingSession(s) ? 'planned' : 'done'
    if (STATE_RANK[state] > STATE_RANK[byDate.get(s.date) ?? 'rest']) byDate.set(s.date, state)
  }
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i)
    const iso = localIsoDate(date)
    return { iso, date, state: byDate.get(iso) ?? 'rest', today: iso === todayIso }
  })
}

/**
 * Weeks in a row, ending now, with at least `goal` sessions (`weeks` oldest first, the last one
 * being the current week, which only counts once the goal is reached).
 */
export function goalStreak(weeks, goal) {
  let streak = 0
  for (let i = weeks.length - 2; i >= 0 && weeks[i].count >= goal; i -= 1) streak += 1
  return weeks.length && weeks[weeks.length - 1].count >= goal ? streak + 1 : streak
}
