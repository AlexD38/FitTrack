import { emptySet } from './sets'
import { estimateOneRepMax } from './coach'
import { formatNumber } from './format'

/** `PDC`, `PDC +10 kg` or `80 kg` (`77,5` in French). */
export function formatSetWeight(weight, bodyweight, t, locale = 'fr') {
  const w = formatNumber(Number(weight) || 0, locale)
  if (!bodyweight) return `${w} ${t('common.kg')}`
  return Number(weight) > 0 ? `${t('journal.bodyweight')} +${w} ${t('common.kg')}` : t('journal.bodyweight')
}

/** "40 × 10 · 40 × 10 · 40 × 9" from a list of sets. */
export function setsLine(sets, locale) {
  return (sets ?? []).map((s) => `${formatNumber(s.weight, locale)} × ${s.reps}`).join(' · ')
}

/** A new set starts from the last one (weight, reps, RPE). */
export function carryForwardSet(sets) {
  const current = sets?.length ? sets : [emptySet()]
  const last = current[current.length - 1]
  return emptySet({
    weight: last.weight !== '' && last.weight != null ? last.weight : 0,
    reps: last.reps !== '' && last.reps != null ? last.reps : 0,
    rpe: last.rpe !== '' && last.rpe != null ? last.rpe : 5,
  })
}

/**
 * Superset ids only hold on contiguous runs of 2+ exercises; anything else
 * (after a move or a delete) is dropped so groups never jump around the list.
 */
export function normalizeSupersets(list) {
  return list.map((ex, i) => {
    if (!ex.supersetId) return ex
    const linked = list[i - 1]?.supersetId === ex.supersetId || list[i + 1]?.supersetId === ex.supersetId
    if (linked) return ex
    const rest = { ...ex }
    delete rest.supersetId
    return rest
  })
}

/** [start, end] indexes of the superset run containing `idx`, or null. */
export function supersetRange(list, idx) {
  const id = list[idx]?.supersetId
  if (!id) return null
  let start = idx
  let end = idx
  while (start > 0 && list[start - 1]?.supersetId === id) start -= 1
  while (end < list.length - 1 && list[end + 1]?.supersetId === id) end += 1
  return end > start ? [start, end] : null
}

export const hasPending = (ex) => (ex?.sets ?? []).some((s) => !s.done)

/** First set still to do, or -1. */
export const pendingSetIndex = (ex) => (ex?.sets ?? []).findIndex((s) => !s.done)

/** The exercise to open first: the first named one with sets left, else the first. */
export function firstPendingExercise(list) {
  const i = (list ?? []).findIndex((ex) => ex.name?.trim() && hasPending(ex))
  return i >= 0 ? i : 0
}

/** Where "Finish this exercise" goes: the next exercise still to do, else the next one in the list. */
export function nextExerciseIndex(list, idx) {
  const [start, end] = supersetRange(list, idx) ?? [idx, idx]
  const todo = (ex, i) => (i < start || i > end) && ex.name?.trim() && hasPending(ex)
  const after = list.findIndex((ex, i) => i > end && todo(ex, i))
  if (after >= 0) return after
  const before = list.findIndex(todo)
  if (before >= 0) return before
  return end + 1 < list.length ? end + 1 : null
}

/**
 * After a set is checked inside a superset: the next exercise of the round, or back to the
 * first of the group that still has sets. `roundOver` says whether rest is due.
 */
export function supersetStep(list, idx) {
  const range = supersetRange(list, idx)
  if (!range) return null
  const [start, end] = range
  for (let i = idx + 1; i <= end; i += 1) if (hasPending(list[i])) return { index: i, roundOver: false }
  for (let i = start; i <= end; i += 1) if (hasPending(list[i])) return { index: i, roundOver: true }
  return { index: idx, roundOver: true }
}

/**
 * A checked set that beats history (`records` from exerciseRecords) and this session's
 * earlier sets is a record. Returns the record to celebrate, or null.
 */
export function newRecordFor(records, exercise, idx, bodyweight) {
  if (!records) return null
  const sets = exercise.sets ?? []
  const set = sets[idx]
  const weight = Number(set?.weight) || 0
  const reps = Number(set?.reps) || 0
  if (weight <= 0 || reps <= 0) return null
  const earlier = sets.filter((s, i) => i !== idx && s.done)
  const sessionMaxWeight = Math.max(0, ...earlier.map((s) => Number(s.weight) || 0))
  const sessionMaxE1rm = Math.max(0, ...earlier.map((s) => estimateOneRepMax(s.weight, s.reps)))
  const prevWeight = records.weight?.value ?? 0
  const prevE1rm = records.e1rm?.value ?? 0
  // First time on this exercise: every set would be a "record", so stay quiet.
  if (!prevWeight) return null
  const e1rm = estimateOneRepMax(weight, reps)
  const name = exercise.name.trim()
  if (weight > prevWeight && weight > sessionMaxWeight) {
    return { kind: 'weight', name, weight, reps, previous: prevWeight, bodyweight }
  }
  if (!bodyweight && e1rm > prevE1rm && e1rm > sessionMaxE1rm && prevE1rm > 0) {
    return { kind: 'e1rm', name, weight, reps, e1rm, previous: prevE1rm, bodyweight }
  }
  return null
}

/**
 * Set one field of a set. In a live session, the following unchecked sets that still had the
 * old value follow along (4×8 @ 80 = one edit).
 */
export function withSetField(exercise, idx, field, val, { follow = true } = {}) {
  const nextSets = [...(exercise.sets ?? [])]
  let next = val
  if (field === 'weight') next = Number(val) || 0
  else if (field === 'reps') next = val === '' || val == null ? 0 : Number(val)
  else if (field === 'rpe') next = val === '' || val == null ? 5 : Number(val)
  const prev = nextSets[idx][field]
  nextSets[idx] = { ...nextSets[idx], [field]: next }
  if (follow && field !== 'rpe') {
    for (let j = idx + 1; j < nextSets.length; j += 1) {
      const s = nextSets[j]
      if (!s.done && Number(s[field] ?? 0) === Number(prev ?? 0)) nextSets[j] = { ...s, [field]: next }
    }
  }
  return { ...exercise, sets: nextSets }
}

/** The exercise without set `idx` (always keeps at least one set). */
export function withoutSet(exercise, idx) {
  const sets = exercise.sets ?? []
  if (sets.length <= 1) return exercise
  return { ...exercise, sets: sets.filter((_, i) => i !== idx) }
}

/** Mark set `idx` done or not done. */
export function withSetDone(exercise, idx, done) {
  return {
    ...exercise,
    sets: (exercise.sets ?? []).map((s, i) => {
      if (i !== idx) return s
      if (done) return { ...s, done: true }
      const rest = { ...s }
      delete rest.done
      return rest
    }),
  }
}
