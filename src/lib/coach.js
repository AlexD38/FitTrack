import { addWeeks, parseISO, startOfWeek } from 'date-fns'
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

/**
 * Next target from the last time `name` was done, based on its top set:
 * - easy (RPE ≤ 7) and every set hit its reps → add load
 * - hard but not maxed (RPE ≤ 9) → same load, one more rep
 * - maxed out or reps dropped → hold
 * Bodyweight work without added load progresses in reps.
 * RPE 5 is the untouched default, so it reads as "not rated" and progression follows reps only.
 */
export function suggestNextLoad(sessions, name, { excludeSessionId } = {}) {
  const last = lastPerformanceRecord(sessions, name, { excludeSessionId })
  if (!last?.sets?.length) return null
  const top = last.sets.reduce((best, s) =>
    s.weight > best.weight || (s.weight === best.weight && s.reps > best.reps) ? s : best,
  )
  if (!(top.reps > 0)) return null
  const rpe = Number(top.rpe)
  const rated = Number.isFinite(rpe) && rpe !== 5
  const topWeightSets = last.sets.filter((s) => s.weight === top.weight)
  const repsHeld = topWeightSets.every((s) => s.reps >= top.reps)
  const from = { weight: top.weight, reps: top.reps, rpe: rated ? rpe : null, date: last.date }

  // Bodyweight work without added load: progress in reps.
  if (top.weight <= 0) {
    if (rated && rpe >= 9.5) return { kind: 'hold', weight: 0, reps: top.reps, from }
    return { kind: 'reps', weight: 0, reps: top.reps + 1, from }
  }
  if (rated && rpe >= 9.5) return { kind: 'hold', weight: top.weight, reps: top.reps, from }
  if (!repsHeld) return { kind: 'hold', weight: top.weight, reps: top.reps, from }
  if (!rated || rpe <= 7) {
    return { kind: 'increase', weight: top.weight + loadIncrement(name), reps: top.reps, from }
  }
  return { kind: 'reps', weight: top.weight, reps: top.reps + 1, from }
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
