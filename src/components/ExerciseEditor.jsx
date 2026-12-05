import { useEffect, useMemo, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { fr, enUS } from 'date-fns/locale'
import { useLocale } from '../contexts/LocaleContext'
import { useFitness } from '../contexts/FitnessContext'
import { FaIcon } from './FaIcon'
import { ExercisePicker } from './ExercisePicker'
import { RpeFlames } from './RpeGauge'
import { NumberStepper } from './NumberStepper'
import { emptySet } from '../lib/sets'
import { bestWeightRecord, lastPerformanceRecord, withLastPerformance } from '../lib/lastPerformance'
import { exerciseKey, findLibraryExercise, isBodyweightExercise } from '../lib/exercises'
import { uiIcons } from '../lib/icons'

const WEIGHT_STEP = 2.5
const WEIGHT_MAX = 500
const REPS_MAX = 100

export function createEmptyExercise() {
  return { name: '', sets: [emptySet()] }
}

/** `PDC`, `PDC +10 kg` or `80 kg`. */
function formatSetWeight(weight, bodyweight, t) {
  const w = Number(weight) || 0
  if (!bodyweight) return `${w} ${t('common.kg')}`
  return w > 0 ? `${t('journal.bodyweight')} +${w} ${t('common.kg')}` : t('journal.bodyweight')
}

function summarySample(sets) {
  const list = sets?.length ? sets : []
  const withReps = list.filter((s) => s.reps !== '' && s.reps != null)
  return withReps[withReps.length - 1] ?? list[list.length - 1]
}

/** Glanceable set summary: `3× 80 kg · 8 reps` (RPE is shown alongside as flames). */
export function formatSetSummary(sets, t, bodyweight = false) {
  const list = sets?.length ? sets : []
  if (!list.length) return `0 ${t('common.sets')}`
  const sample = summarySample(list)
  const weight = sample?.weight === '' || sample?.weight == null ? 0 : sample.weight
  const reps = sample?.reps === '' || sample?.reps == null ? '—' : sample.reps
  return `${list.length}× ${formatSetWeight(weight, bodyweight, t)} · ${reps} ${t('common.reps')}`
}

function carryForwardSet(sets) {
  const current = sets?.length ? sets : [emptySet()]
  const last = current[current.length - 1]
  return emptySet({
    weight: last.weight !== '' && last.weight != null ? last.weight : 0,
    reps: last.reps !== '' && last.reps != null ? last.reps : 0,
    rpe: last.rpe !== '' && last.rpe != null ? last.rpe : 5,
  })
}

/** One exercise block: name sheet + inline set rows. */
export function ExerciseBlock({
  exercise,
  onChange,
  onRemove,
  collapsed = false,
  onExpand,
  onStartRest,
  onMoveUp,
  onMoveDown,
  trackDone = false,
  onSetDone,
  onShowBestWeight,
  onShowLastPerformance,
  liveSessionId,
}) {
  const { t, locale } = useLocale()
  const { sessions } = useFitness()
  // Names can't be typed, so a freshly added (unnamed) exercise opens the list straight away.
  const [nameOpen, setNameOpen] = useState(() => !collapsed && !exercise.name?.trim())
  const [menuOpen, setMenuOpen] = useState(false)
  const sets = exercise.sets?.length ? exercise.sets : [emptySet()]
  const displayName = exercise.name?.trim() || t('journal.exerciseName')
  const emptyName = !exercise.name?.trim()
  const bodyweight = isBodyweightExercise(exercise)
  // History only: the sets being typed right now are not a record.
  const bestRecord = useMemo(
    () =>
      emptyName ? null : bestWeightRecord(sessions, exercise.name, { excludeSessionId: liveSessionId }),
    [emptyName, sessions, exercise.name, liveSessionId],
  )
  const lastRecord = useMemo(
    () =>
      emptyName
        ? null
        : lastPerformanceRecord(sessions, exercise.name, { excludeSessionId: liveSessionId }),
    [emptyName, sessions, exercise.name, liveSessionId],
  )
  const canShowBest = Boolean(onShowBestWeight) && Boolean(bestRecord)
  const canShowLast = Boolean(onShowLastPerformance) && Boolean(lastRecord)
  const firstSetPending = trackDone && !sets[0]?.done
  const promptedKeyRef = useRef(null)

  // Live: when the first set of this exercise is ready to fill, flash the max-weight modal once.
  useEffect(() => {
    if (collapsed || !onShowBestWeight || emptyName || !firstSetPending || !bestRecord) {
      if (collapsed) promptedKeyRef.current = null
      return undefined
    }
    const key = exerciseKey(exercise.name)
    if (!key || promptedKeyRef.current === key) return undefined
    // Wait until the live sheet is on screen — Relancer paints after the click.
    const id = window.setTimeout(() => {
      if (onShowBestWeight(exercise.name, bestRecord)) promptedKeyRef.current = key
    }, 400)
    return () => window.clearTimeout(id)
  }, [collapsed, onShowBestWeight, emptyName, firstSetPending, exercise.name, bestRecord])

  const toggleBodyweight = () => onChange({ ...exercise, bodyweight: !bodyweight })

  const updateName = (name) => {
    const renamed = { ...exercise, name }
    // A library exercise brings its own default (bodyweight variants → PDC); custom names keep the toggle.
    if (findLibraryExercise(name)) delete renamed.bodyweight
    onChange(trackDone ? withLastPerformance([renamed], sessions, { onlyEmpty: true })[0] : renamed)
  }

  const updateSet = (idx, field, val) => {
    const nextSets = [...sets]
    let next = val
    if (field === 'weight') next = Number(val) || 0
    else if (field === 'reps') next = val === '' || val == null ? 0 : Number(val)
    else if (field === 'rpe') next = val === '' || val == null ? 5 : Number(val)
    const prev = nextSets[idx][field]
    nextSets[idx] = { ...nextSets[idx], [field]: next }
    // Live: following unchecked sets that matched the old value follow along (4×8 @ 80 = one edit).
    if (trackDone && field !== 'rpe') {
      for (let j = idx + 1; j < nextSets.length; j += 1) {
        const s = nextSets[j]
        if (!s.done && Number(s[field] ?? 0) === Number(prev ?? 0)) {
          nextSets[j] = { ...s, [field]: next }
        }
      }
    }
    onChange({ ...exercise, sets: nextSets })
  }

  const toggleDone = (idx) => {
    const nowDone = !sets[idx].done
    const nextSets = sets.map((s, i) => (i === idx ? { ...s, done: nowDone } : s))
    onChange({ ...exercise, sets: nextSets })
    if (nowDone) onSetDone?.()
  }

  const addSet = () => {
    onChange({ ...exercise, sets: [...sets, carryForwardSet(sets)] })
  }

  const removeSetAt = (idx) => {
    if (sets.length <= 1) return
    onChange({ ...exercise, sets: sets.filter((_, i) => i !== idx) })
  }

  if (collapsed) {
    const doneCount = trackDone ? sets.filter((s) => s.done).length : 0
    const allDone = trackDone && doneCount === sets.length
    return (
      <section className={`ft-ex-block ft-ex-block--collapsed${allDone ? ' ft-ex-block--complete' : ''}`}>
        <button type="button" className="ft-ex-block__collapsed" onClick={onExpand}>
          <span className="ft-ex-block__collapsed-text">
            <span className={`ft-ex-block__name-text${emptyName ? ' ft-ex-block__name--empty' : ''}`}>
              {displayName}
            </span>
            <span className="ft-ex-block__summary-line">
              <span className="ft-ex-block__summary">{formatSetSummary(sets, t, bodyweight)}</span>
              <RpeFlames value={summarySample(sets)?.rpe ?? 5} readOnly />
            </span>
          </span>
          {trackDone && (
            <span className={`ft-ex-block__progress${allDone ? ' ft-ex-block__progress--done' : ''}`}>
              {allDone ? <FaIcon icon={uiIcons.check} /> : `${doneCount}/${sets.length}`}
            </span>
          )}
          <FaIcon icon={uiIcons.chevronDown} className="ft-ex-block__chevron" />
        </button>
      </section>
    )
  }

  const doneCount = trackDone ? sets.filter((s) => s.done).length : 0
  const hasMenu = Boolean(onMoveUp || onMoveDown || onRemove)
  // Blocks are keyed by index, so an open menu would otherwise stick to the slot, not the exercise.
  const runMenuAction = (action) => {
    setMenuOpen(false)
    action?.()
  }

  return (
    <section className="ft-ex-block ft-ex-block--active">
      <header className="ft-ex-block__head">
        <button
          type="button"
          className={`ft-ex-block__name${emptyName ? ' ft-ex-block__name--empty' : ''}`}
          onClick={() => setNameOpen(true)}
        >
          <span className="ft-ex-block__name-text">
            {displayName}
            <FaIcon icon={uiIcons.edit} className="ft-ex-block__name-edit" />
          </span>
          <span className="ft-ex-block__meta">
            {trackDone
              ? `${doneCount}/${sets.length} ${t('common.sets')}`
              : `${sets.length} ${t('common.sets')}`}
          </span>
        </button>
        <button
          type="button"
          className={`ft-ex-block__bw${bodyweight ? ' ft-ex-block__bw--on' : ''}`}
          onClick={toggleBodyweight}
          aria-pressed={bodyweight}
          title={t('journal.bodyweightHint')}
        >
          {t('journal.bodyweight')}
        </button>
        {canShowBest && (
          <button
            type="button"
            className="ft-ex-block__best"
            onClick={() => onShowBestWeight(exercise.name, bestRecord)}
            title={t('live.bestWeightTitle')}
          >
            <FaIcon icon={uiIcons.weightHanging} />
            <span>{t('live.bestWeightShow')}</span>
          </button>
        )}
        {canShowLast && (
          <button
            type="button"
            className="ft-ex-block__best ft-ex-block__best--last"
            onClick={() => onShowLastPerformance(lastRecord)}
            title={t('live.lastTitle')}
          >
            <FaIcon icon={uiIcons.history} />
            <span>{t('live.lastShow')}</span>
          </button>
        )}
        {hasMenu && (
          <button
            type="button"
            className={`ft-ex-block__more${menuOpen ? ' ft-ex-block__more--open' : ''}`}
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label={t('journal.exerciseActions')}
          >
            <FaIcon icon={uiIcons.more} />
          </button>
        )}
      </header>

      {hasMenu && menuOpen && (
        <div className="ft-ex-block__menu" role="group" aria-label={t('journal.exerciseActions')}>
          {onMoveUp && (
            <button type="button" className="ft-ex-block__menu-btn" onClick={() => runMenuAction(onMoveUp)}>
              <FaIcon icon={uiIcons.arrowUp} />
              {t('journal.moveUp')}
            </button>
          )}
          {onMoveDown && (
            <button type="button" className="ft-ex-block__menu-btn" onClick={() => runMenuAction(onMoveDown)}>
              <FaIcon icon={uiIcons.arrowDown} />
              {t('journal.moveDown')}
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              className="ft-ex-block__menu-btn ft-ex-block__menu-btn--danger"
              onClick={() => runMenuAction(onRemove)}
            >
              <FaIcon icon={uiIcons.trash} />
              {t('common.delete')}
            </button>
          )}
        </div>
      )}

      <div
        className={`ft-set-inline${trackDone ? ' ft-set-inline--track' : ''}`}
        role="list"
        aria-label={t('common.sets')}
      >
        <div className="ft-set-inline__head" aria-hidden="true">
          <span>{t('journal.setShort')}</span>
          <span>{bodyweight ? `${t('journal.bodyweight')} + ${t('common.kg')}` : t('common.kg')}</span>
          <span>{t('common.reps')}</span>
          {trackDone && <span />}
        </div>
        {canShowBest && (
          <button
            type="button"
            className="ft-set-inline__record"
            onClick={() => onShowBestWeight(exercise.name, bestRecord)}
          >
            {(bestRecord.date
              ? t('live.bestWeightBannerDated')
              : t('live.bestWeightBanner')
            )
              .replace('{weight}', formatSetWeight(bestRecord.weight, bodyweight, t))
              .replace('{reps}', bestRecord.reps > 0 ? bestRecord.reps : '—')
              .replace(
                '{date}',
                bestRecord.date
                  ? format(parseISO(bestRecord.date), 'd MMM', {
                      locale: locale === 'fr' ? fr : enUS,
                    })
                  : '',
              )}
          </button>
        )}
        {sets.map((set, i) => {
          const weight = set.weight === '' || set.weight == null ? 0 : Number(set.weight) || 0
          const reps = set.reps === '' || set.reps == null ? 0 : Number(set.reps) || 0
          const setLabel = `${t('journal.setIndex')} ${i + 1}`
          const done = trackDone && Boolean(set.done)
          return (
            <div
              key={i}
              className={`ft-set-inline__row${done ? ' ft-set-inline__row--done' : ''}`}
              role="listitem"
            >
              <div className="ft-set-inline__main">
                <span className="ft-set-inline__num">{i + 1}</span>
                <NumberStepper
                  value={weight}
                  onChange={(v) => updateSet(i, 'weight', v)}
                  step={WEIGHT_STEP}
                  min={0}
                  max={WEIGHT_MAX}
                  ariaLabel={`${setLabel} ${t('journal.weight')}`}
                  format={bodyweight ? (w, text) => (w > 0 ? `+${text}` : t('journal.bodyweight')) : undefined}
                  onBelowMin={bodyweight ? undefined : toggleBodyweight}
                  size="sm"
                />
                <NumberStepper
                  value={reps}
                  onChange={(v) => updateSet(i, 'reps', v)}
                  step={1}
                  min={0}
                  max={REPS_MAX}
                  ariaLabel={`${setLabel} ${t('common.reps')}`}
                  size="sm"
                />
                {trackDone && (
                  <button
                    type="button"
                    className={`ft-set-inline__check${done ? ' ft-set-inline__check--done' : ''}`}
                    onClick={() => toggleDone(i)}
                    aria-pressed={done}
                    aria-label={`${t('live.markSet')} ${i + 1}`}
                  >
                    <FaIcon icon={uiIcons.check} className="ft-set-inline__check-icon" />
                  </button>
                )}
              </div>

              {!done && (
                <div className="ft-set-inline__extra">
                  <span className="ft-set-inline__extra-label">{t('rpe.label')}</span>
                  <RpeFlames
                    value={set.rpe ?? 5}
                    onChange={(v) => updateSet(i, 'rpe', v)}
                    ariaLabel={`${setLabel} ${t('rpe.label')}`}
                  />
                  <button
                    type="button"
                    className="ft-set-inline__remove"
                    onClick={() => removeSetAt(i)}
                    disabled={sets.length <= 1}
                    aria-label={`${t('journal.removeSet')} ${i + 1}`}
                  >
                    <FaIcon icon={uiIcons.trash} className="ft-set-inline__remove-icon" />
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className={`ft-ex-block__set-actions${onStartRest ? '' : ' ft-ex-block__set-actions--single'}`}>
        <button type="button" className="ft-btn ft-ex-block__add-set" onClick={addSet}>
          <FaIcon icon={uiIcons.add} className="ft-ex-block__add-icon" />
          {t('journal.addSet')}
        </button>
        {onStartRest && (
          <button
            type="button"
            className="ft-btn ft-btn--secondary ft-ex-block__rest"
            onClick={onStartRest}
          >
            <FaIcon icon={uiIcons.timer} className="ft-ex-block__add-icon" />
            {t('live.rest')}
          </button>
        )}
      </div>

      <ExercisePicker
        open={nameOpen}
        onClose={() => setNameOpen(false)}
        value={exercise.name ?? ''}
        onPick={updateName}
      />
    </section>
  )
}

/**
 * Inline exercise list shared by live workout + journal detail.
 * `focusMode` collapses inactive exercises so the current one stays primary.
 */
export function ExerciseListEditor({
  exercises,
  onChange,
  focusMode = false,
  onStartRest,
  trackDone = false,
  onSetDone,
  onShowBestWeight,
  onShowLastPerformance,
  liveSessionId,
}) {
  const { t } = useLocale()
  const list = exercises?.length ? exercises : [createEmptyExercise()]
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    if (activeIndex > list.length - 1) {
      setActiveIndex(Math.max(0, list.length - 1))
    }
  }, [list.length, activeIndex])

  const updateAt = (idx, updated) => {
    onChange(list.map((ex, i) => (i === idx ? updated : ex)))
  }

  const removeAt = (idx) => {
    if (list.length <= 1) return
    onChange(list.filter((_, i) => i !== idx))
    // Keep the same exercise focused when one above it goes away.
    if (idx < activeIndex || activeIndex >= list.length - 1) setActiveIndex(Math.max(0, activeIndex - 1))
  }

  const addExercise = () => {
    const next = [...list, createEmptyExercise()]
    onChange(next)
    setActiveIndex(next.length - 1)
  }

  const handleSetDone = () => onSetDone?.()

  const moveAt = (idx, dir) => {
    const target = idx + dir
    if (target < 0 || target >= list.length) return
    const next = [...list]
    const [item] = next.splice(idx, 1)
    next.splice(target, 0, item)
    onChange(next)
    setActiveIndex(target)
  }

  return (
    <div className="ft-ex-list">
      <div className="ft-ex-list__blocks">
        {list.map((ex, i) => (
          <ExerciseBlock
            key={i}
            exercise={ex}
            onChange={(updated) => updateAt(i, updated)}
            onRemove={list.length > 1 ? () => removeAt(i) : undefined}
            collapsed={focusMode && list.length > 1 && i !== activeIndex}
            onExpand={() => setActiveIndex(i)}
            onStartRest={onStartRest}
            onMoveUp={list.length > 1 && i > 0 ? () => moveAt(i, -1) : undefined}
            onMoveDown={list.length > 1 && i < list.length - 1 ? () => moveAt(i, 1) : undefined}
            trackDone={trackDone}
            onSetDone={handleSetDone}
            onShowBestWeight={onShowBestWeight}
            onShowLastPerformance={onShowLastPerformance}
            liveSessionId={liveSessionId}
          />
        ))}
      </div>

      <button type="button" className="ft-btn ft-btn--secondary ft-ex-list__add" onClick={addExercise}>
        <FaIcon icon={uiIcons.add} className="ft-ex-block__add-icon" />
        {t('journal.addExercise')}
      </button>
    </div>
  )
}

/** @deprecated Prefer ExerciseBlock — kept for any stray imports. */
export function ExerciseEditor({ exercise, onChange, onRemove }) {
  return <ExerciseBlock exercise={exercise} onChange={onChange} onRemove={onRemove} />
}
