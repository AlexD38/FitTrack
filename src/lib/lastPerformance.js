import { isPastSession } from './sessionStatus'
import { exerciseKey, findLibraryExercise } from './exercises'

const FIELDS = ['weight', 'reps']

function byMostRecent(a, b) {
  const byDate = (b.date ?? '').localeCompare(a.date ?? '')
  if (byDate !== 0) return byDate
  return (b.endedAt ?? b.startedAt ?? '').localeCompare(a.endedAt ?? a.startedAt ?? '')
}

function isLogged(set) {
  return Number(set.weight) > 0 || Number(set.reps) > 0
}

/**
 * How close a logged exercise must be to `name`, tightest first:
 * the same exercise, the same movement with other equipment, then the same muscle group.
 * Custom (non-library) exercises only match themselves.
 */
function matchTiers(name) {
  const key = exerciseKey(name)
  const tiers = [{ level: 'exact', match: (other) => exerciseKey(other) === key }]
  const lib = findLibraryExercise(name)
  if (lib) {
    tiers.push({ level: 'movement', match: (other) => findLibraryExercise(other)?.baseId === lib.baseId })
    if (lib.muscle) {
      tiers.push({ level: 'muscle', match: (other) => findLibraryExercise(other)?.muscle === lib.muscle })
    }
  }
  return tiers
}

/**
 * Most recent finished session that logged `name` (or, with `related`, the closest related
 * exercise — see matchTiers), with its exercise entry and match level, or null.
 */
function lastSessionWith(sessions, name, { excludeSessionId, related = false } = {}) {
  if (!name?.trim()) return null
  const tiers = matchTiers(name)
  for (const { level, match } of related ? tiers : tiers.slice(0, 1)) {
    const hit = lastSessionMatching(sessions, match, excludeSessionId)
    if (hit) return { ...hit, level }
  }
  return null
}

function lastSessionMatching(sessions, match, excludeSessionId) {
  const past = (sessions ?? [])
    .filter((s) => isPastSession(s) && !(excludeSessionId && s.id === excludeSessionId))
    .sort(byMostRecent)
  for (const session of past) {
    const exercise = (session.exercises ?? []).find(
      (e) => e.name?.trim() && match(e.name) && (e.sets ?? []).some(isLogged),
    )
    if (exercise) return { session, exercise }
  }
  return null
}

function lastExercise(sessions, name) {
  return lastSessionWith(sessions, name)?.exercise ?? null
}

/** Sets of `name` in the most recent finished session that logged it, or null. */
export function lastExerciseSets(sessions, name) {
  return lastExercise(sessions, name)?.sets ?? null
}

/**
 * What was done on `name` the last time: logged sets, date and bodyweight flag.
 * Skips `excludeSessionId` (the live session, e.g. one reopened from earlier today).
 * With `related`, an exercise never done falls back to the same movement, then the same
 * muscle group; `level` says which ('exact' | 'movement' | 'muscle') and `name` which exercise.
 */
export function lastPerformanceRecord(sessions, name, { excludeSessionId, related = false } = {}) {
  const hit = lastSessionWith(sessions, name, { excludeSessionId, related })
  if (!hit) return null
  const { session, exercise, level } = hit
  return {
    level,
    name: exercise.name?.trim() || name.trim(),
    date: session.date ?? '',
    bodyweight: exercise.bodyweight,
    sets: (exercise.sets ?? []).filter(isLogged).map((set) => ({
      weight: Number(set.weight) || 0,
      reps: Number(set.reps) || 0,
      ...(set.rpe != null && set.rpe !== '' ? { rpe: Number(set.rpe) } : {}),
    })),
  }
}

/**
 * Heaviest logged set for `name` across finished sessions: weight, reps on that set, and date.
 * Planned / in-progress sessions only hold targets or prefilled values, so they don't count.
 * Skips `excludeSessionId` (the live session).
 * Ties: more recent date, then higher reps.
 */
export function bestWeightRecord(sessions, name, { excludeSessionId, related = false } = {}) {
  if (!name?.trim()) return null
  const exact = bestWeightExact(sessions, name, excludeSessionId)
  if (exact || !related) return exact && { ...exact, level: 'exact' }
  // Never done: the heaviest set of the closest related exercise done most recently,
  // so MAX and LAST point at the same exercise.
  const hit = lastSessionWith(sessions, name, { excludeSessionId, related: true })
  if (!hit || hit.level === 'exact') return null
  const best = bestWeightExact(sessions, hit.exercise.name, excludeSessionId)
  return best && { ...best, level: hit.level }
}

function bestWeightExact(sessions, name, excludeSessionId) {
  const key = exerciseKey(name)
  let best = null
  for (const session of sessions ?? []) {
    if (excludeSessionId && session.id === excludeSessionId) continue
    if (!isPastSession(session)) continue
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
