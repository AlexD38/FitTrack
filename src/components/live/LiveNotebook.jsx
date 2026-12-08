import { useMemo, useState } from 'react'
import { useFitness } from '../../contexts/FitnessContext'
import { useLocale } from '../../contexts/LocaleContext'
import { RpeFlames } from '../RpeGauge'
import { ExercisePicker } from '../ExercisePicker'
import { FaIcon } from '../FaIcon'
import { uiIcons } from '../../lib/icons'
import { muscleLabel } from '../../lib/i18n'
import { getMuscleColor } from '../../lib/muscles'
import { formatNumber } from '../../lib/format'
import { exerciseHistory, exerciseRecords } from '../../lib/coach'
import { findLibraryExercise, isBodyweightExercise } from '../../lib/exercises'
import { lastPerformanceRecord, withLastPerformance } from '../../lib/lastPerformance'
import { emptySet } from '../../lib/sets'
import {
  carryForwardSet,
  hasPending,
  newRecordFor,
  normalizeSupersets,
  pendingSetIndex,
  supersetStep,
  withSetField,
} from '../../lib/liveSession'
import { setsLine } from './LiveFocus'

/** A number cell you type straight into (decimal keypad for loads). */
function NumberCell({ value, onChange, decimal = false, label, disabled = false, locale }) {
  const [draft, setDraft] = useState(null)
  const shown = draft ?? formatNumber(value, locale)
  return (
    <input
      className="ft-ln__cell"
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      aria-label={label}
      value={shown}
      disabled={disabled}
      onFocus={(e) => {
        setDraft(formatNumber(value, locale).replace(/\s/g, ''))
        e.target.select()
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const parsed = Number(String(draft ?? '').replace(/\s/g, '').replace(',', '.'))
        if (draft !== null && draft !== '' && !Number.isNaN(parsed)) onChange(parsed)
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
    />
  )
}

/**
 * Notebook layout: the whole workout as tables (set / previous / kg / reps / ✓),
 * finished exercises folded into one line. Rest runs in the bar below.
 */
export function LiveNotebook({ exercises, onChange, sessionId, onSetDone, onRecord, onShowLastPerformance }) {
  const { sessions } = useFitness()
  const { t, locale } = useLocale()
  const [expanded, setExpanded] = useState(() => new Set())
  const [picker, setPicker] = useState(null)
  const list = exercises ?? []

  // What was done last time, per exercise (same exercise only: a row compares like with like).
  const previous = useMemo(
    () => list.map((ex) => (ex.name?.trim() ? lastPerformanceRecord(sessions, ex.name, { excludeSessionId: sessionId }) : null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- names only
    [sessions, sessionId, list.map((ex) => ex.name).join('|')],
  )

  const commit = (next) => onChange(normalizeSupersets(next))
  const replaceAt = (i, ex) => commit(list.map((e, j) => (j === i ? ex : e)))

  const toggleDone = (i, idx) => {
    const ex = list[i]
    const sets = ex.sets ?? []
    const nowDone = !sets[idx].done
    const updated = { ...ex, sets: sets.map((s, j) => (j === idx ? { ...s, done: nowDone } : s)) }
    const nextList = list.map((e, j) => (j === i ? updated : e))
    commit(nextList)
    if (!nowDone) return
    const records = exerciseRecords(exerciseHistory(sessions, ex.name))
    const record = newRecordFor(records, updated, idx, isBodyweightExercise(ex))
    if (record) onRecord?.(record)
    const step = supersetStep(nextList, i)
    if (!step || step.roundOver) onSetDone?.(updated, updated.sets[idx])
  }

  const toggleExpanded = (i) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })

  const pick = (picked) => {
    if (picker?.mode === 'name') {
      const ex = { ...list[picker.index], name: picked }
      if (findLibraryExercise(picked)) delete ex.bodyweight
      replaceAt(picker.index, withLastPerformance([ex], sessions, { onlyEmpty: true })[0])
      return
    }
    const prev = lastPerformanceRecord(sessions, picked, { excludeSessionId: sessionId })
    const count = Math.max(1, prev?.sets?.length ?? 3)
    const fresh = withLastPerformance([{ name: picked, sets: Array.from({ length: count }, () => emptySet()) }], sessions)[0]
    const kept = list.filter((ex) => ex.name?.trim() || (ex.sets ?? []).some((s) => s.done))
    commit([...kept, fresh])
  }

  // Only the next set of the whole workout is highlighted (with its RPE), not one per exercise.
  const currentEx = list.findIndex((ex) => ex.name?.trim() && hasPending(ex))

  return (
    <div className="ft-ln">
      {list.map((ex, i) => {
        const name = ex.name?.trim()
        const sets = ex.sets ?? []
        const muscle = findLibraryExercise(name)?.muscle
        const finished = name && !hasPending(ex) && sets.some((s) => s.done)
        const open = !finished || expanded.has(i)
        const nowIdx = i === currentEx ? pendingSetIndex(ex) : -1
        const prevSets = previous[i]?.sets ?? []
        const inSuperset = Boolean(ex.supersetId)

        if (!name) {
          return (
            <section key={i} className="ft-ln__ex">
              <button type="button" className="ft-btn ft-btn--secondary ft-ln__pick" onClick={() => setPicker({ mode: 'name', index: i })}>
                <FaIcon icon={uiIcons.add} />
                {t('liveLayout.pickExercise')}
              </button>
            </section>
          )
        }

        return (
          <section key={i} className={`ft-ln__ex${finished ? ' ft-ln__ex--done' : ''}${inSuperset ? ' ft-ln__ex--superset' : ''}`}>
            <button type="button" className="ft-ln__head" onClick={() => (finished ? toggleExpanded(i) : previous[i] && onShowLastPerformance?.(previous[i], name))}>
              <span className="ft-ln__name">{name}</span>
              {finished ? (
                <span className="ft-ln__status">
                  {sets.filter((s) => s.done).length}/{sets.length} · {t('liveLayout.done')}
                </span>
              ) : (
                muscle && (
                  <span className="ft-ln__muscle" style={{ color: getMuscleColor(muscle) }}>
                    {muscleLabel(locale, muscle)}
                  </span>
                )
              )}
            </button>

            {!open ? (
              <p className="ft-ln__summary">{setsLine(sets.filter((s) => s.done), locale)}</p>
            ) : (
              <div className="ft-ln__table" role="table" aria-label={name}>
                <div className="ft-ln__row ft-ln__row--head" role="row">
                  <span role="columnheader">{t('liveLayout.set')}</span>
                  <span role="columnheader">{t('liveLayout.previous')}</span>
                  <span role="columnheader">{t('common.kg')}</span>
                  <span role="columnheader">{t('common.reps')}</span>
                  <span role="columnheader" />
                </div>
                {sets.map((s, idx) => {
                  const prev = prevSets[Math.min(idx, prevSets.length - 1)]
                  return (
                    <div key={idx} className="ft-ln__group">
                      <div
                        role="row"
                        className={`ft-ln__row${s.done ? ' ft-ln__row--done' : ''}${idx === nowIdx ? ' ft-ln__row--now' : ''}`}
                      >
                        <span role="cell" className="ft-ln__num">{idx + 1}</span>
                        <span role="cell" className="ft-ln__prev">
                          {prev && idx < prevSets.length ? `${formatNumber(prev.weight, locale)} × ${prev.reps}` : '—'}
                        </span>
                        <span role="cell">
                          <NumberCell
                            decimal
                            locale={locale}
                            value={s.weight}
                            label={`${t('liveLayout.set')} ${idx + 1} · ${t('common.kg')}`}
                            onChange={(v) => replaceAt(i, withSetField(ex, idx, 'weight', v))}
                          />
                        </span>
                        <span role="cell">
                          <NumberCell
                            locale={locale}
                            value={s.reps}
                            label={`${t('liveLayout.set')} ${idx + 1} · ${t('common.reps')}`}
                            onChange={(v) => replaceAt(i, withSetField(ex, idx, 'reps', v))}
                          />
                        </span>
                        <span role="cell">
                          <button
                            type="button"
                            className={`ft-ln__check${s.done ? ' ft-ln__check--on' : ''}`}
                            aria-pressed={Boolean(s.done)}
                            aria-label={`${t('liveLayout.set')} ${idx + 1}`}
                            onClick={() => toggleDone(i, idx)}
                          >
                            {s.done && <FaIcon icon={uiIcons.check} />}
                          </button>
                        </span>
                      </div>
                      {idx === nowIdx && (
                        <div className="ft-ln__rpe">
                          <RpeFlames value={s.rpe} onChange={(v) => replaceAt(i, withSetField(ex, idx, 'rpe', v))} />
                        </div>
                      )}
                    </div>
                  )
                })}
                <button
                  type="button"
                  className="ft-ln__add"
                  onClick={() => replaceAt(i, { ...ex, sets: [...sets, carryForwardSet(sets)] })}
                >
                  + {t('liveLayout.addSet')}
                </button>
              </div>
            )}
          </section>
        )
      })}

      <button type="button" className="ft-btn ft-btn--secondary ft-ln__add-ex" onClick={() => setPicker({ mode: 'add' })}>
        <FaIcon icon={uiIcons.add} />
        {t('liveLayout.addExercise')}
      </button>

      <ExercisePicker open={picker != null} onClose={() => setPicker(null)} value="" onPick={pick} />
    </div>
  )
}
