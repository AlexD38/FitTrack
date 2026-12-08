import { useMemo, useState } from 'react'
import { useFitness } from '../../contexts/FitnessContext'
import { exerciseHistory, exerciseRecords, suggestNextLoad } from '../../lib/coach'
import { isBodyweightExercise, findLibraryExercise } from '../../lib/exercises'
import { bestWeightRecord, lastPerformanceRecord, withLastPerformance } from '../../lib/lastPerformance'
import { emptySet } from '../../lib/sets'
import {
  carryForwardSet,
  firstPendingExercise,
  newRecordFor,
  nextExerciseIndex,
  normalizeSupersets,
  pendingSetIndex,
  supersetStep,
  withSetField,
} from '../../lib/liveSession'

/**
 * One exercise at a time (Focus and Coach layouts): which exercise and set are current,
 * what history says about it, and the actions on it. Checking a set never leaves the
 * exercise, except inside a superset, which alternates like the classic view.
 */
export function useLiveExercise({ exercises, onChange, sessionId, onSetDone, onRecord }) {
  const { sessions } = useFitness()
  const list = exercises?.length ? exercises : [{ name: '', sets: [emptySet()] }]
  const [active, setActive] = useState(() => firstPendingExercise(list))
  const index = Math.min(active, list.length - 1)
  const exercise = list[index]
  const name = exercise?.name?.trim() ?? ''
  const sets = exercise?.sets?.length ? exercise.sets : [emptySet()]
  const setIndex = pendingSetIndex({ sets })
  const current = setIndex >= 0 ? sets[setIndex] : null
  const bodyweight = isBodyweightExercise(exercise)
  const muscle = findLibraryExercise(name)?.muscle ?? null
  const opts = { excludeSessionId: sessionId, related: true }

  const records = useMemo(() => (name ? exerciseRecords(exerciseHistory(sessions, name)) : null), [sessions, name])
  const last = useMemo(() => (name ? lastPerformanceRecord(sessions, name, opts) : null), [sessions, name, sessionId]) // eslint-disable-line react-hooks/exhaustive-deps
  const best = useMemo(() => (name ? bestWeightRecord(sessions, name, opts) : null), [sessions, name, sessionId]) // eslint-disable-line react-hooks/exhaustive-deps
  const suggestion = useMemo(
    () => (name ? suggestNextLoad(sessions, name, { excludeSessionId: sessionId }) : null),
    [sessions, name, sessionId],
  )

  const commit = (next) => onChange(normalizeSupersets(next))
  const replace = (updated) => commit(list.map((ex, i) => (i === index ? updated : ex)))

  /**
   * Edit a field of set `idx` (the next set to do by default). A set already done is a
   * correction, so the following sets don't follow it.
   */
  const setField = (field, value, idx = setIndex) => {
    if (idx < 0 || !sets[idx]) return
    replace(withSetField({ ...exercise, sets }, idx, field, value, { follow: !sets[idx].done }))
  }

  /** Log set `idx` (the next set to do by default). */
  const completeSet = (idx = setIndex) => {
    if (idx < 0 || !sets[idx] || sets[idx].done) return
    const nextSets = sets.map((s, i) => (i === idx ? { ...s, done: true } : s))
    const updated = { ...exercise, sets: nextSets }
    const record = newRecordFor(records, updated, idx, bodyweight)
    if (record) onRecord?.(record)
    const nextList = list.map((ex, i) => (i === index ? updated : ex))
    commit(nextList)
    const step = supersetStep(nextList, index)
    if (step) {
      if (step.roundOver) onSetDone?.(updated, nextSets[idx])
      setActive(step.index)
      return
    }
    onSetDone?.(updated, nextSets[idx])
  }

  const addSet = () => replace({ ...exercise, sets: [...sets, carryForwardSet(sets)] })

  /** Undo the last checked set (a mis-tap). */
  const undoLastSet = () => {
    const lastDone = sets.map((s) => Boolean(s.done)).lastIndexOf(true)
    if (lastDone < 0) return
    replace({ ...exercise, sets: sets.map((s, i) => (i === lastDone ? { ...s, done: false } : s)) })
  }

  const applySuggestion = () => {
    if (!suggestion) return
    replace({
      ...exercise,
      sets: sets.map((s) => (s.done ? s : { ...s, weight: suggestion.weight, reps: suggestion.reps })),
    })
  }

  const nextIndex = nextExerciseIndex(list, index)
  const goTo = (i) => setActive(Math.max(0, Math.min(i, list.length - 1)))
  const goNext = () => nextIndex != null && setActive(nextIndex)

  /** Name the current (empty) exercise, prefilled from history. */
  const pickName = (picked) => {
    const renamed = { ...exercise, name: picked }
    if (findLibraryExercise(picked)) delete renamed.bodyweight
    replace(withLastPerformance([renamed], sessions, { onlyEmpty: true })[0])
  }

  /** Append an exercise (as many sets as last time, prefilled) and open it. */
  const addExercise = (picked) => {
    const previous = lastPerformanceRecord(sessions, picked, { excludeSessionId: sessionId })
    const count = Math.max(1, previous?.sets?.length ?? 3)
    const fresh = { name: picked, sets: Array.from({ length: count }, () => emptySet()) }
    const prefilled = withLastPerformance([fresh], sessions)[0]
    // An untouched empty placeholder is replaced rather than kept.
    const kept = list.filter((ex) => ex.name?.trim() || (ex.sets ?? []).some((s) => s.done))
    commit([...kept, prefilled])
    setActive(kept.length)
  }

  return {
    list,
    index,
    exercise,
    /** Replace the current exercise (e.g. after editing or deleting one of its sets). */
    replaceCurrent: replace,
    name,
    sets,
    setIndex,
    current,
    bodyweight,
    muscle,
    last,
    best,
    suggestion,
    nextIndex,
    nextName: nextIndex != null ? list[nextIndex]?.name?.trim() ?? '' : '',
    setField,
    completeSet,
    addSet,
    undoLastSet,
    applySuggestion,
    goTo,
    goNext,
    pickName,
    addExercise,
  }
}
