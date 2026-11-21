import { isPastSession } from './sessionStatus'
import { exerciseKey } from './exercises'

const FIELDS = ['weight', 'reps']

function byMostRecent(a, b) {
  const byDate = (b.date ?? '').localeCompare(a.date ?? '')
  if (byDate !== 0) return byDate
  return (b.endedAt ?? b.startedAt ?? '').localeCompare(a.endedAt ?? a.startedAt ?? '')
}

function isLogged(set) {
  return Number(set.weight) > 0 || Number(set.reps) > 0
}

/** The exercise entry for `name` in the most recent finished session that logged it, or null. */
function lastExercise(sessions, name) {
  if (!name?.trim()) return null
  const key = exerciseKey(name)
  const past = (sessions ?? []).filter(isPastSession).sort(byMostRecent)
  for (const session of past) {
    const ex = (session.exercises ?? []).find(
      (e) => exerciseKey(e.name) === key && (e.sets ?? []).some(isLogged),
    )
    if (ex) return ex
  }
  return null
}

/** Sets of `name` in the most recent finished session that logged it, or null. */
export function lastExerciseSets(sessions, name) {
  return lastExercise(sessions, name)?.sets ?? null
}

/**
 * Heaviest logged set for `name` across sessions: weight, reps on that set, and date.
 * Skips `excludeSessionId` (the live session) so prefilled sets don't count as history.
 * Ties: more recent date, then higher reps.
 */
export function bestWeightRecord(sessions, name, { excludeSessionId } = {}) {
  if (!name?.trim()) return null
  const key = exerciseKey(name)
  let best = null
  for (const session of sessions ?? []) {
    if (excludeSessionId && session.id === excludeSessionId) continue
    for (const ex of session.exercises ?? []) {
      if (exerciseKey(ex.name) !== key) continue
      for (const set of ex.sets ?? []) {
        const weight = Number(set.weight) || 0
        if (weight <= 0) continue
        const reps = Number(set.reps) || 0
        const date = session.date ?? ''
        if (
          !best ||
          weight > best.weight ||
          (weight === best.weight && date.localeCompare(best.date) > 0) ||
          (weight === best.weight && date === best.date && reps > best.reps)
        ) {
          best = { weight, reps, date, name: ex.name?.trim() || name.trim() }
        }
      }
    }
  }
  return best
}

function maxWeightForExercise(sessions, name) {
  return bestWeightRecord(sessions, name)?.weight ?? 0
}

/** Same set index from last time; extra sets reuse the last set's value. */
function valueAt(prevSets, idx, field) {
  const s = prevSets[Math.min(idx, prevSets.length - 1)]
  return Number(s?.[field]) || 0
}

/**
 * Prefill sets from history for the same exercise:
 * - weight → heaviest load ever logged
 * - reps → same set index from the most recent session
 * `onlyEmpty` keeps values the user already set (e.g. a planned session).
 */
export function withLastPerformance(exercises, sessions, { onlyEmpty = false } = {}) {
  return (exercises ?? []).map((ex) => {
    const prevExercise = lastExercise(sessions, ex.name)
    if (!prevExercise) return ex
    const prev = prevExercise.sets
    const maxWeight = maxWeightForExercise(sessions, ex.name)
    const bodyweight =
      typeof ex.bodyweight === 'boolean' ? ex.bodyweight : prevExercise.bodyweight
    return {
      ...ex,
      ...(typeof bodyweight === 'boolean' ? { bodyweight } : {}),
      sets: (ex.sets ?? []).map((s, i) => {
        if (s.done) return s
        let next = s
        for (const field of FIELDS) {
          if (onlyEmpty && Number(s[field]) > 0) continue
          const value = field === 'weight' ? maxWeight : valueAt(prev, i, field)
          if (value > 0) next = { ...next, [field]: value }
        }
        return next
      }),
    }
  })
}
