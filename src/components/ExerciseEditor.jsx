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
import { estimateOneRepMax, exerciseHistory, exerciseRecords, suggestNextLoad } from '../lib/coach'
import { formatNumber } from '../lib/format'
import { formatRestTime } from './RestTimer'
import { PlateCalculatorSheet } from './PlateCalculatorSheet'
import { ExerciseDetailSheet } from './ExerciseDetailSheet'

const WEIGHT_STEP = 2.5
const WEIGHT_MAX = 500
const REPS_MAX = 100
const REST_CHOICES = [45, 60, 90, 120, 150, 180, 240]
const PLATE_LOADED = new Set(['barbell', 'smith', 'ez-bar', 'trap-bar'])

export function createEmptyExercise() {
  return { name: '', sets: [emptySet()] }
}

/** `PDC`, `PDC +10 kg` or `80 kg` (`77,5` in French). */
function formatSetWeight(weight, bodyweight, t, locale = 'fr') {
  const w = formatNumber(Number(weight) || 0, locale)
  if (!bodyweight) return `${w} ${t('common.kg')}`
  return Number(weight) > 0 ? `${t('journal.bodyweight')} +${w} ${t('common.kg')}` : t('journal.bodyweight')
}

function summarySample(sets) {
  const list = sets?.length ? sets : []
  const withReps = list.filter((s) => s.reps !== '' && s.reps != null)
  return withReps[withReps.length - 1] ?? list[list.length - 1]
}

/** Glanceable set summary: `3× 80 kg · 8 reps` (RPE is shown alongside as flames). */
export function formatSetSummary(sets, t, bodyweight = false, locale = 'fr') {
  const list = sets?.length ? sets : []
  if (!list.length) return `0 ${t('common.sets')}`
  const sample = summarySample(list)
  const weight = sample?.weight === '' || sample?.weight == null ? 0 : sample.weight
  const reps = sample?.reps === '' || sample?.reps == null ? '—' : sample.reps
  return `${list.length}× ${formatSetWeight(weight, bodyweight, t, locale)} · ${reps} ${t('common.reps')}`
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
  onRecord,
  liveSessionId,
  superset = null,
  onLinkNext,
  onUnlink,
  restSeconds,
  onSetRest,
  onFinish,
}) {
  const { t, locale } = useLocale()
  const { sessions } = useFitness()
  const [platesFor, setPlatesFor] = useState(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [restPickerOpen, setRestPickerOpen] = useState(false)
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
      emptyName ? null : bestWeightRecord(sessions, exercise.name, { excludeSessionId: liveSessionId, related: true }),
    [emptyName, sessions, exercise.name, liveSessionId],
  )
  const lastRecord = useMemo(
    () =>
      emptyName
        ? null
        : lastPerformanceRecord(sessions, exercise.name, { excludeSessionId: liveSessionId, related: true }),
    [emptyName, sessions, exercise.name, liveSessionId],
  )
  const historyRecords = useMemo(
    () => (emptyName || !trackDone ? null : exerciseRecords(exerciseHistory(sessions, exercise.name))),
    [emptyName, trackDone, sessions, exercise.name],
  )
  const suggestion = useMemo(
    () =>
      emptyName || !trackDone
        ? null
        : suggestNextLoad(sessions, exercise.name, { excludeSessionId: liveSessionId }),
    [emptyName, trackDone, sessions, exercise.name, liveSessionId],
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

  /** A checked set that beats history and this session's earlier sets is a record. */
  const detectRecord = (idx) => {
    if (!historyRecords || !onRecord) return
    const set = sets[idx]
    const weight = Number(set.weight) || 0
    const reps = Number(set.reps) || 0
    if (weight <= 0 || reps <= 0) return
    const earlier = sets.filter((s, i) => i !== idx && s.done)
    const sessionMaxWeight = Math.max(0, ...earlier.map((s) => Number(s.weight) || 0))
    const sessionMaxE1rm = Math.max(0, ...earlier.map((s) => estimateOneRepMax(s.weight, s.reps)))
    const prevWeight = historyRecords.weight?.value ?? 0
    const prevE1rm = historyRecords.e1rm?.value ?? 0
    // First time on this exercise: every set would be a "record", so stay quiet.
    if (!prevWeight) return
    const e1rm = estimateOneRepMax(weight, reps)
    if (weight > prevWeight && weight > sessionMaxWeight) {
      onRecord({ kind: 'weight', name: exercise.name.trim(), weight, reps, previous: prevWeight, bodyweight })
    } else if (!bodyweight && e1rm > prevE1rm && e1rm > sessionMaxE1rm && prevE1rm > 0) {
      onRecord({ kind: 'e1rm', name: exercise.name.trim(), weight, reps, e1rm, previous: prevE1rm, bodyweight })
    }
  }

  const toggleDone = (idx) => {
    const nowDone = !sets[idx].done
    const nextSets = sets.map((s, i) => (i === idx ? { ...s, done: nowDone } : s))
    const updated = { ...exercise, sets: nextSets }
    onChange(updated)
    if (nowDone) {
      detectRecord(idx)
      onSetDone?.(updated, nextSets[idx])
    }
  }

  const applySuggestion = () => {
    if (!suggestion) return
    onChange({
      ...exercise,
      sets: sets.map((s) => (s.done ? s : { ...s, weight: suggestion.weight, reps: suggestion.reps })),
    })
  }

  const addSet = () => {
    onChange({ ...exercise, sets: [...sets, carryForwardSet(sets)] })
  }

  const removeSetAt = (idx) => {
    if (sets.length <= 1) return
    onChange({ ...exercise, sets: sets.filter((_, i) => i !== idx) })
  }

  const supersetClass = superset ? ` ft-ex-block--superset ft-ex-block--superset-${superset.position}` : ''

  if (collapsed) {
    const doneCount = trackDone ? sets.filter((s) => s.done).length : 0
    const allDone = trackDone && doneCount === sets.length
    return (
      <section
        className={`ft-ex-block ft-ex-block--collapsed${allDone ? ' ft-ex-block--complete' : ''}${supersetClass}`}
      >
        <button type="button" className="ft-ex-block__collapsed" onClick={onExpand}>
          <span className="ft-ex-block__collapsed-text">
            {superset?.position === 'first' && (
              <span className="ft-ex-block__superset-tag">{t('superset.label')}</span>
            )}
            <span className={`ft-ex-block__name-text${emptyName ? ' ft-ex-block__name--empty' : ''}`}>
              {displayName}
            </span>
            <span className="ft-ex-block__summary-line">
              <span className="ft-ex-block__summary">{formatSetSummary(sets, t, bodyweight, locale)}</span>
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
  // Plates only make sense on a loaded bar (custom names may be one too).
  const libEntry = findLibraryExercise(exercise.name)
  const canPlates =
    trackDone && !bodyweight && !emptyName && (!libEntry || PLATE_LOADED.has(libEntry.equipment))
  const canRest = trackDone && Boolean(onSetRest) && !emptyName
  const hasMenu = Boolean(
    onMoveUp || onMoveDown || onRemove || onLinkNext || onUnlink || canPlates || canRest || !emptyName,
  )
  const firstPending = sets.find((s) => !s.done) ?? sets[sets.length - 1]
  const noneDone = !sets.some((s) => s.done)
  const suggestionDiffers =
    suggestion &&
    sets.some((s) => !s.done && (Number(s.weight) !== suggestion.weight || Number(s.reps) !== suggestion.reps))
  // Blocks are keyed by index, so an open menu would otherwise stick to the slot, not the exercise.
  const runMenuAction = (action) => {
    setMenuOpen(false)
    setRestPickerOpen(false)
    action?.()
  }

  return (
    <section className={`ft-ex-block ft-ex-block--active${supersetClass}`}>
      {superset && (
        <p className="ft-ex-block__superset-tag ft-ex-block__superset-tag--active">
          {t('superset.label')} · {superset.index + 1}/{superset.size}
        </p>
      )}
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

      <div className="ft-ex-block__tools">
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
              onClick={() => onShowLastPerformance(lastRecord, exercise.name)}
              title={t('live.lastTitle')}
            >
              <FaIcon icon={uiIcons.history} />
              <span>{t('live.lastShow')}</span>
            </button>
          )}
      </div>

      {hasMenu && menuOpen && (
        <div className="ft-ex-block__menu" role="group" aria-label={t('journal.exerciseActions')}>
          {!emptyName && (
            <button type="button" className="ft-ex-block__menu-btn" onClick={() => runMenuAction(() => setDetailOpen(true))}>
              <FaIcon icon={uiIcons.chart} />
              {t('exerciseDetail.open')}
            </button>
          )}
          {canPlates && (
            <button
              type="button"
              className="ft-ex-block__menu-btn"
              onClick={() => runMenuAction(() => setPlatesFor(Number(firstPending?.weight) || 20))}
            >
              <FaIcon icon={uiIcons.plates} />
              {t('plates.title')}
            </button>
          )}
          {canRest && (
            <button
              type="button"
              className="ft-ex-block__menu-btn"
              onClick={() => setRestPickerOpen((v) => !v)}
              aria-expanded={restPickerOpen}
            >
              <FaIcon icon={uiIcons.timer} />
              {t('rest.perExercise').replace('{time}', formatRestTime(restSeconds?.value ?? 90))}
              {restSeconds?.custom ? '' : ` (${t('rest.default')})`}
            </button>
          )}
          {canRest && restPickerOpen && (
            <div className="ft-ex-block__rest-picker" role="radiogroup" aria-label={t('rest.title')}>
              <button
                type="button"
                role="radio"
                aria-checked={!restSeconds?.custom}
                className={`ft-chip${!restSeconds?.custom ? ' ft-chip--active' : ''}`}
                onClick={() => runMenuAction(() => onSetRest(exercise.name, null))}
              >
                {t('rest.default')}
              </button>
              {REST_CHOICES.map((sec) => {
                const on = restSeconds?.custom && restSeconds.value === sec
                return (
                  <button
                    key={sec}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`ft-chip${on ? ' ft-chip--active' : ''}`}
                    onClick={() => runMenuAction(() => onSetRest(exercise.name, sec))}
                  >
                    {formatRestTime(sec)}
                  </button>
                )
              })}
            </div>
          )}
          {onLinkNext && (
            <button type="button" className="ft-ex-block__menu-btn" onClick={() => runMenuAction(onLinkNext)}>
              <FaIcon icon={uiIcons.link} />
              {t('superset.link')}
            </button>
          )}
          {onUnlink && (
            <button type="button" className="ft-ex-block__menu-btn" onClick={() => runMenuAction(onUnlink)}>
              <FaIcon icon={uiIcons.unlink} />
              {t('superset.unlink')}
            </button>
          )}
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
            {bestRecord.level !== 'exact' && `${bestRecord.name} · `}
            {(bestRecord.date
              ? t('live.bestWeightBannerDated')
              : t('live.bestWeightBanner')
            )
              .replace('{weight}', formatSetWeight(bestRecord.weight, bodyweight, t, locale))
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
        {trackDone && suggestion && noneDone && (
          <div className={`ft-set-inline__suggest ft-set-inline__suggest--${suggestion.kind}`}>
            <span className="ft-set-inline__suggest-text">
              <span className="ft-set-inline__suggest-label">{t(`coach.${suggestion.kind}`)}</span>
              <strong>
                {formatSetWeight(suggestion.weight, bodyweight, t, locale)} × {suggestion.reps}
              </strong>
              <span className="ft-set-inline__suggest-why">
                {t('coach.from')
                  .replace('{weight}', formatSetWeight(suggestion.from.weight, bodyweight, t, locale))
                  .replace('{reps}', suggestion.from.reps)}
                {suggestion.from.rpe != null ? ` · ${t('rpe.label')} ${formatNumber(suggestion.from.rpe, locale)}` : ''}
              </span>
            </span>
            {suggestionDiffers ? (
              <button type="button" className="ft-set-inline__suggest-apply" onClick={applySuggestion}>
                {t('coach.apply')}
              </button>
            ) : (
              <FaIcon icon={uiIcons.check} className="ft-set-inline__suggest-ok" />
            )}
          </div>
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

      {onFinish && (
        <button
          type="button"
          className={`ft-btn ft-ex-block__finish ${sets.some((st) => !st.done) ? 'ft-btn--secondary' : 'ft-btn--primary'}`}
          onClick={onFinish}
        >
          <FaIcon icon={uiIcons.check} className="ft-ex-block__add-icon" />
          {t('live.finishExercise')}
        </button>
      )}

      <ExercisePicker
        open={nameOpen}
        onClose={() => setNameOpen(false)}
        value={exercise.name ?? ''}
        onPick={updateName}
      />
      <PlateCalculatorSheet
        open={platesFor != null}
        onClose={() => setPlatesFor(null)}
        initialWeight={platesFor ?? 20}
      />
      {!emptyName && (
        <ExerciseDetailSheet open={detailOpen} onClose={() => setDetailOpen(false)} name={exercise.name.trim()} />
      )}
    </section>
  )
}

/**
 * Superset ids only hold on contiguous runs of 2+ exercises; anything else
 * (after a move or a delete) is dropped so groups never jump around the list.
 */
function normalizeSupersets(list) {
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
function supersetRange(list, idx) {
  const id = list[idx]?.supersetId
  if (!id) return null
  let start = idx
  let end = idx
  while (start > 0 && list[start - 1]?.supersetId === id) start -= 1
  while (end < list.length - 1 && list[end + 1]?.supersetId === id) end += 1
  return end > start ? [start, end] : null
}

const hasPending = (ex) => (ex?.sets ?? []).some((s) => !s.done)

/**
 * Inline exercise list shared by live workout + journal detail.
 * `focusMode` collapses inactive exercises so the current one stays primary.
 * Live (`trackDone`): checking a set moves on by itself — through a superset round,
 * then to the next unfinished exercise — and asks for rest only between rounds.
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
  onRecord,
  liveSessionId,
  restFor,
  onSetRest,
}) {
  const { t } = useLocale()
  const list = exercises?.length ? exercises : [createEmptyExercise()]
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    if (activeIndex > list.length - 1) {
      setActiveIndex(Math.max(0, list.length - 1))
    }
  }, [list.length, activeIndex])

  const commit = (next) => onChange(normalizeSupersets(next))

  const updateAt = (idx, updated) => {
    commit(list.map((ex, i) => (i === idx ? updated : ex)))
  }

  const removeAt = (idx) => {
    if (list.length <= 1) return
    commit(list.filter((_, i) => i !== idx))
    // Keep the same exercise focused when one above it goes away.
    if (idx < activeIndex || activeIndex >= list.length - 1) setActiveIndex(Math.max(0, activeIndex - 1))
  }

  const addExercise = () => {
    const next = [...list, createEmptyExercise()]
    commit(next)
    setActiveIndex(next.length - 1)
  }

  const linkWithNext = (idx) => {
    const next = list[idx + 1]
    if (!next) return
    const id = list[idx].supersetId ?? next.supersetId ?? `ss-${Date.now().toString(36)}`
    const oldNextId = next.supersetId
    commit(
      list.map((ex, i) => {
        if (i === idx || i === idx + 1) return { ...ex, supersetId: id }
        // Linking into another group merges both groups.
        if (oldNextId && ex.supersetId === oldNextId) return { ...ex, supersetId: id }
        return ex
      }),
    )
  }

  const unlink = (idx) => {
    const range = supersetRange(list, idx)
    if (!range) return
    const [start, end] = range
    const fresh = `ss-${Date.now().toString(36)}`
    commit(
      list.map((ex, i) => {
        if (i === idx) {
          const rest = { ...ex }
          delete rest.supersetId
          return rest
        }
        // Exercises below the removed one form their own group (if still 2+).
        if (i > idx && i <= end && idx > start) return { ...ex, supersetId: fresh }
        return ex
      }),
    )
  }

  const handleSetDone = (idx, updated, set) => {
    const next = list.map((ex, i) => (i === idx ? updated : ex))
    const range = supersetRange(next, idx)
    if (range && focusMode) {
      const [start, end] = range
      // Rest after a round follows its hardest set (latest checked set of each exercise).
      const roundSets = next
        .slice(start, end + 1)
        .map((ex) => [...(ex.sets ?? [])].reverse().find((s) => s.done))
        .filter(Boolean)
      const rated = roundSets.filter((s) => s.rpe != null && Number(s.rpe) !== 5)
      const hardest = rated.length ? rated.reduce((a, b) => (Number(b.rpe) > Number(a.rpe) ? b : a)) : set
      // Mid-round: go straight to the next exercise of the superset, no rest.
      for (let i = idx + 1; i <= end; i += 1) {
        if (hasPending(next[i])) {
          setActiveIndex(i)
          return
        }
      }
      onSetDone?.(updated, hardest)
      // Round over: back to the first exercise of the group that still has sets.
      for (let i = start; i <= end; i += 1) {
        if (hasPending(next[i])) {
          setActiveIndex(i)
          return
        }
      }
      // Whole group done: stay on it; "Finish this exercise" moves on.
      return
    }
    // Checking a set never leaves the exercise: more sets may follow, "Finish this exercise" moves on.
    onSetDone?.(updated, set)
  }

  /** Where "Finish this exercise" goes: the next exercise still to do, else the next one in the list. */
  const finishTarget = (idx) => {
    const [start, end] = supersetRange(list, idx) ?? [idx, idx]
    const todo = (ex, i) => (i < start || i > end) && ex.name?.trim() && hasPending(ex)
    const after = list.findIndex((ex, i) => i > end && todo(ex, i))
    if (after >= 0) return after
    const before = list.findIndex(todo)
    if (before >= 0) return before
    return end + 1 < list.length ? end + 1 : null
  }

  const moveAt = (idx, dir) => {
    const target = idx + dir
    if (target < 0 || target >= list.length) return
    const next = [...list]
    const [item] = next.splice(idx, 1)
    next.splice(target, 0, item)
    commit(next)
    setActiveIndex(target)
  }

  const supersetInfo = (idx) => {
    const range = supersetRange(list, idx)
    if (!range) return null
    const [start, end] = range
    const position = idx === start ? 'first' : idx === end ? 'last' : 'middle'
    return { position, index: idx - start, size: end - start + 1 }
  }

  return (
    <div className="ft-ex-list">
      <div className="ft-ex-list__blocks">
        {list.map((ex, i) => {
          const superset = supersetInfo(i)
          const canLink = trackDone && i < list.length - 1 && !(superset && superset.position !== 'last')
          const finishTo = focusMode && trackDone && list.length > 1 && i === activeIndex ? finishTarget(i) : null
          return (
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
              onSetDone={(updated, set) => handleSetDone(i, updated, set)}
              onShowBestWeight={onShowBestWeight}
              onShowLastPerformance={onShowLastPerformance}
              onRecord={onRecord}
              liveSessionId={liveSessionId}
              superset={superset}
              onLinkNext={canLink ? () => linkWithNext(i) : undefined}
              onUnlink={trackDone && superset ? () => unlink(i) : undefined}
              restSeconds={restFor ? restFor(ex) : undefined}
              onSetRest={onSetRest}
              onFinish={finishTo != null ? () => setActiveIndex(finishTo) : undefined}
            />
          )
        })}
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
