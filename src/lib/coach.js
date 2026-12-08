import { addWeeks, differenceInCalendarDays, parseISO, startOfWeek } from 'date-fns'
import { isPastSession, statsSessionsOnly } from './sessionStatus'
import { exerciseKey, findLibraryExercise } from './exercises'
import { lastPerformanceRecord } from './lastPerformance'

/** Above this many reps, rep-max formulas stop being meaningful. */
const E1RM_MAX_REPS = 15

/** Epley estimated one-rep max, or 0 when the set can't give one. */
export function estimateOneRepMax(weight, reps) {
  const w = Number(weight) || 0
  const r = Number(reps) || 0
  if (w <= 0 || r <= 0 || r > E1RM_MAX_REPS) return 0
  if (r === 1) return w
  return Math.round(w * (1 + r / 30) * 10) / 10
}

/** Lower-body barbell lifts move up faster than everything else. */
const BIG_JUMP_BASES = new Set([
  'squat',
  'front-squat',
  'deadlift',
  'sumo-deadlift',
  'romanian-deadlift',
  'leg-press',
  'hack-squat',
  'hip-thrust',
  'rack-pull',
  'pendulum-squat',
])

function loadIncrement(name) {
  const lib = findLibraryExercise(name)
  if (!lib) return 2.5
  // Kettlebells come in 4 kg steps.
  if (lib.equipment === 'kettlebell') return 4
  if (BIG_JUMP_BASES.has(lib.baseId) && lib.equipment !== 'dumbbell') return 5
  // Dumbbells usually go up 1 kg per hand, i.e. 2 kg on the pair.
  if (lib.equipment === 'dumbbell') return 2
  return 2.5
}

/** Double progression range: build reps up to the top, then add load and restart at the bottom. */
export const REP_RANGE = { min: 8, max: 10 }
/** Bodyweight work without added load climbs higher before asking for weight. */
const BODYWEIGHT_REP_MAX = 12
/** Timed or distance work: "reps" there are seconds or minutes, so no rep/load progression. */
const NO_PROGRESSION_BASES = new Set(['plank', 'side-plank'])

/**
 * Next target from the last time `name` was done (double progression, 8–10 reps).
 * Every set at the heaviest weight counts, so the weakest one sets the pace:
 * - all sets reached 10 reps → add load, back to 8 reps
 * - otherwise → same load, one more rep than the weakest set (up to 10)
 * RPE is a guard rail, not the driver: ≥ 9.5 holds the target, ≤ 6 means the load is
 * clearly too light and goes up early. RPE 5 is the untouched default (not rated).
 * Bodyweight work without added load goes up to 12 reps, then suggests adding weight.
 */
export function suggestNextLoad(sessions, name, { excludeSessionId } = {}) {
  const lib = findLibraryExercise(name)
  if (lib?.muscle === 'cardio' || NO_PROGRESSION_BASES.has(lib?.baseId)) return null
  const last = lastPerformanceRecord(sessions, name, { excludeSessionId })
  if (!last?.sets?.length) return null
  const topWeight = Math.max(...last.sets.map((s) => s.weight))
  const working = last.sets.filter((s) => s.weight === topWeight && s.reps > 0)
  if (!working.length) return null
  const minReps = Math.min(...working.map((s) => s.reps))
  const ratings = working.map((s) => Number(s.rpe)).filter((r) => Number.isFinite(r) && r !== 5)
  const rpe = ratings.length ? Math.max(...ratings) : null
  const from = {
    weight: topWeight,
    reps: working.map((s) => s.reps).join('/'),
    rpe,
    date: last.date,
  }
  const increment = loadIncrement(name)
  const maxedOut = rpe != null && rpe >= 9.5
  const tooEasy = rpe != null && rpe <= 6
  const repMax = topWeight > 0 ? REP_RANGE.max : BODYWEIGHT_REP_MAX

  if (maxedOut) return { kind: 'hold', weight: topWeight, reps: minReps, from }
  if (minReps >= repMax || (tooEasy && minReps >= REP_RANGE.min)) {
    return { kind: 'increase', weight: topWeight + increment, reps: REP_RANGE.min, from }
  }
  return { kind: 'reps', weight: topWeight, reps: Math.min(repMax, minReps + 1), from }
}

export const PLATE_SIZES = [25, 20, 15, 10, 5, 2.5, 1.25]
// 25 kg covers most trap bars, 10 kg an EZ bar.
export const BAR_WEIGHTS = [25, 20, 15, 10, 0]

/** Plates per side to load `target` on a `bar`; `remainder` is what can't be made. */
export function platesPerSide(target, bar = 20, sizes = PLATE_SIZES) {
  const total = Number(target) || 0
  let perSide = Math.max(0, (total - bar) / 2)
  const plates = []
  for (const size of sizes) {
    while (perSide + 1e-9 >= size) {
      plates.push(size)
      perSide = Math.round((perSide - size) * 1000) / 1000
    }
  }
  return { plates, remainder: Math.round(perSide * 2 * 100) / 100, belowBar: total < bar }
}

/** Every finished-session entry for `name`, newest first, with per-session bests. */
export function exerciseHistory(sessions, name) {
  if (!name?.trim()) return []
  const key = exerciseKey(name)
  const entries = []
  for (const session of sessions ?? []) {
    if (!isPastSession(session)) continue
    for (const ex of session.exercises ?? []) {
      if (exerciseKey(ex.name) !== key) continue
      const sets = (ex.sets ?? [])
        .map((s) => ({ weight: Number(s.weight) || 0, reps: Number(s.reps) || 0, rpe: s.rpe }))
        .filter((s) => s.weight > 0 || s.reps > 0)
      if (!sets.length) continue
      entries.push({
        sessionId: session.id,
        date: session.date ?? '',
        bodyweight: ex.bodyweight,
        sets,
        topWeight: Math.max(...sets.map((s) => s.weight)),
        maxReps: Math.max(...sets.map((s) => s.reps)),
        e1rm: Math.max(0, ...sets.map((s) => estimateOneRepMax(s.weight, s.reps))),
        volume: sets.reduce((sum, s) => sum + s.weight * s.reps, 0),
      })
    }
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date))
}

/** All-time records from `exerciseHistory` entries. */
export function exerciseRecords(history) {
  const pick = (score) =>
    history.reduce((best, e) => {
      const value = score(e)
      return value > 0 && (!best || value > best.value) ? { value, date: e.date, entry: e } : best
    }, null)
  const heaviest = pick((e) => e.topWeight)
  const heaviestSet = heaviest
    ? heaviest.entry.sets.reduce((b, s) => (s.weight > b.weight || (s.weight === b.weight && s.reps > b.reps) ? s : b))
    : null
  const e1rm = pick((e) => e.e1rm)
  const e1rmSet = e1rm
    ? e1rm.entry.sets.reduce((b, s) =>
        estimateOneRepMax(s.weight, s.reps) > estimateOneRepMax(b.weight, b.reps) ? s : b,
      )
    : null
  return {
    weight: heaviest && { value: heaviest.value, reps: heaviestSet.reps, date: heaviest.date },
    e1rm: e1rm && { value: e1rm.value, weight: e1rmSet.weight, reps: e1rmSet.reps, date: e1rm.date },
    volume: pick((e) => e.volume),
    reps: pick((e) => e.maxReps),
  }
}

const WEEK = { weekStartsOn: 1 }

/**
 * Working sets per muscle for the week containing `date` (Mon–Sun), plus the previous week.
 * In-progress sessions only bring their checked sets (see statsSessionsOnly).
 */
export function weeklyMuscleSets(sessions, date = new Date()) {
  const thisStart = startOfWeek(date, WEEK)
  const lastStart = addWeeks(thisStart, -1)
  const nextStart = addWeeks(thisStart, 1)
  const current = {}
  const previous = {}
  for (const session of statsSessionsOnly(sessions)) {
    if (!session.date) continue
    const day = parseISO(session.date)
    const bucket = day >= thisStart && day < nextStart ? current : day >= lastStart && day < thisStart ? previous : null
    if (!bucket) continue
    for (const ex of session.exercises ?? []) {
      const muscle = findLibraryExercise(ex.name)?.muscle
      if (!muscle) continue
      const working = (ex.sets ?? []).filter((s) => Number(s.reps) > 0).length
      if (working) bucket[muscle] = (bucket[muscle] ?? 0) + working
    }
  }
  return { current, previous }
}

/**
 * Muscles worked in the last `lookback` days but not in the last `days`, longest gap first:
 * what the dashboard flags as "to catch up". Cardio is left out.
 */
export function staleMuscles(sessions, { days = 7, lookback = 28, today = new Date() } = {}) {
  const lastDate = new Map()
  for (const session of statsSessionsOnly(sessions)) {
    if (!session.date) continue
    for (const ex of session.exercises ?? []) {
      const muscle = findLibraryExercise(ex.name)?.muscle
      if (!muscle || muscle === 'cardio') continue
      if (!(ex.sets ?? []).some((s) => Number(s.reps) > 0)) continue
      if (!lastDate.has(muscle) || session.date > lastDate.get(muscle)) lastDate.set(muscle, session.date)
    }
  }
  return [...lastDate.entries()]
    .map(([muscle, date]) => ({ muscle, date, daysAgo: differenceInCalendarDays(today, parseISO(date)) }))
    .filter((m) => m.daysAgo >= days && m.daysAgo <= lookback)
    .sort((a, b) => b.daysAgo - a.daysAgo)
}

const MIN_REST_SECONDS = 30

/**
 * Rest after a set, scaled by how hard it was: RPE ≤ 6 → −30 s, 7–8 → base, 9 → +30 s, 10 → +60 s.
 * RPE 5 is the untouched default (not rated), so it keeps the base rest. Never below 30 s.
 */
export function restForRpe(baseSeconds, rpe) {
  const base = Math.max(MIN_REST_SECONDS, Number(baseSeconds) || 90)
  const value = Number(rpe)
  if (!Number.isFinite(value) || value === 5) return { seconds: base, delta: 0, rpe: null }
  let delta = 0
  if (value <= 6) delta = -30
  else if (value >= 10) delta = 60
  else if (value >= 9) delta = 30
  const seconds = Math.max(MIN_REST_SECONDS, base + delta)
  return { seconds, delta: seconds - base, rpe: value }
}
