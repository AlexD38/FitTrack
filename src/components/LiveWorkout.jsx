import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { format, parseISO } from 'date-fns'
import { fr, enUS } from 'date-fns/locale'
import { useFitness } from '../contexts/FitnessContext'
import { useLocale } from '../contexts/LocaleContext'
import { ExerciseListEditor, createEmptyExercise } from './ExerciseEditor'
import { LiveFocus } from './live/LiveFocus'
import { LiveCoach } from './live/LiveCoach'
import { LiveNotebook } from './live/LiveNotebook'
import { RestBar, RestDoneOverlay, RestTimerModal, formatRestTime, useRestTimer } from './RestTimer'
import { FaIcon } from './FaIcon'
import { exerciseKey, findLibraryExercise, isBodyweightExercise, musclesFromExerciseNames } from '../lib/exercises'
import { muscleLabel } from '../lib/i18n'
import { normalizeSetsForSave } from '../lib/sets'
import { SESSION_STATUS, todayIsoDate } from '../lib/sessionStatus'
import { durationBetween, formatDuration } from '../lib/duration'
import { lockBodyScroll, unlockBodyScroll } from '../lib/bodyScrollLock'
import { uiIcons } from '../lib/icons'
import { formatNumber } from '../lib/format'
import { restForRpe } from '../lib/coach'

/** Idle time during a rest before the timer goes full screen. */
const REST_IDLE_FULLSCREEN_MS = 3000
const IDLE_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll']

const RPE_HINT_KEY = 'ft-rpe-hint-seen'

function buildLiveState(payload) {
  return {
    date: payload.date ?? todayIsoDate(),
    muscles: [...(payload.muscles ?? [])],
    notes: payload.notes ?? '',
    startedAt: payload.startedAt ?? null,
    exercises: (payload.exercises ?? []).map((ex) => ({
      name: ex.name,
      ...(typeof ex.bodyweight === 'boolean' ? { bodyweight: ex.bodyweight } : {}),
      ...(ex.supersetId ? { supersetId: ex.supersetId } : {}),
      sets: (ex.sets ?? []).map((s) => ({
        weight: s.weight === '' || s.weight == null ? 0 : s.weight,
        reps: s.reps ?? '',
        rpe: s.rpe ?? 5,
        ...(s.done ? { done: true } : {}),
      })),
    })),
  }
}

function countSets(exercises) {
  let total = 0
  let done = 0
  for (const ex of exercises ?? []) {
    for (const s of ex.sets ?? []) {
      total += 1
      if (s.done) done += 1
    }
  }
  return { total, done }
}

function toPersistPayload(workout, { requireSets }) {
  const exercisePayload = (workout.exercises ?? [])
    .filter((ex) => ex.name?.trim())
    .map((ex) => ({
      name: ex.name.trim(),
      ...(typeof ex.bodyweight === 'boolean' ? { bodyweight: ex.bodyweight } : {}),
      ...(ex.supersetId ? { supersetId: ex.supersetId } : {}),
      sets: requireSets
        ? normalizeSetsForSave(ex.sets)
        : (ex.sets ?? []).map((s) => ({
            weight: s.weight === '' || s.weight == null ? 0 : s.weight,
            reps: s.reps ?? '',
            rpe: s.rpe === '' || s.rpe == null ? 5 : s.rpe,
            ...(s.done ? { done: true } : {}),
          })),
    }))
    .filter((ex) => (requireSets ? ex.sets.length > 0 : true))

  const fromEx = musclesFromExerciseNames(exercisePayload.map((e) => e.name))
  return {
    date: workout.date,
    muscles: fromEx.length ? fromEx : workout.muscles,
    notes: workout.notes ?? '',
    startedAt: workout.startedAt ?? null,
    exercises: exercisePayload,
  }
}

function formatHintWeight(weight, exerciseName, exercises, t, loggedBodyweight, locale = 'fr') {
  const key = exerciseKey(exerciseName)
  const match = (exercises ?? []).find((ex) => ex.name?.trim() && exerciseKey(ex.name) === key)
  const bodyweight = isBodyweightExercise(
    match ?? { name: exerciseName, ...(typeof loggedBodyweight === 'boolean' ? { bodyweight: loggedBodyweight } : {}) },
  )
  const w = Number(weight) || 0
  const text = formatNumber(w, locale)
  if (!bodyweight) return `${text} ${t('common.kg')}`
  return w > 0 ? `${t('journal.bodyweight')} +${text} ${t('common.kg')}` : t('journal.bodyweight')
}

const BEST_WEIGHT_MS = 3000
// A list of sets takes longer to read than one number.
const LAST_PERFORMANCE_MS = 5000
const RECORD_TOAST_MS = 3500

export function LiveWorkout({ open, initial, sessionId, onClose, onSaved }) {
  const { updateSession, deleteSession, settings, updateSettings } = useFitness()
  const { t, locale } = useLocale()
  const [workout, setWorkout] = useState(null)
  const [elapsed, setElapsed] = useState(0)
  const [infoModal, setInfoModal] = useState(null)
  // Focus / Coach / Notebook can drop to the classic editor for everything else (menu, supersets…).
  const [showAll, setShowAll] = useState(false)
  const [recordToast, setRecordToast] = useState(null)
  const recordTimerRef = useRef(null)
  const [showRpeHint, setShowRpeHint] = useState(() => {
    try {
      return localStorage.getItem(RPE_HINT_KEY) !== '1'
    } catch {
      return true
    }
  })
  const workoutRef = useRef(null)
  const sessionIdRef = useRef(sessionId)
  const finishingRef = useRef(false)
  const infoModalTimerRef = useRef(null)
  const restSeconds = settings.defaultRestSeconds ?? 90
  const timer = useRestTimer(restSeconds)
  const { running: restRunning, focused: restFocused, done: restDone, setFocused: setRestFocused } = timer
  // Set when the timer went full screen on its own, so it can step back once the rest is over.
  const autoFullscreenRef = useRef(false)

  // During a rest, 3 s without touching the screen brings the timer full screen.
  useEffect(() => {
    if (!restRunning || restFocused) return undefined
    let id
    const arm = () => {
      window.clearTimeout(id)
      id = window.setTimeout(() => {
        autoFullscreenRef.current = true
        setRestFocused(true)
      }, REST_IDLE_FULLSCREEN_MS)
    }
    // Capture phase so scrolls inside the workout (which don't bubble) count as activity too.
    const opts = { capture: true, passive: true }
    IDLE_EVENTS.forEach((type) => window.addEventListener(type, arm, opts))
    arm()
    return () => {
      window.clearTimeout(id)
      IDLE_EVENTS.forEach((type) => window.removeEventListener(type, arm, opts))
    }
  }, [restRunning, restFocused, setRestFocused])

  // Rest over: an automatic full screen hands back to the workout (the "rest over" screen takes over).
  useEffect(() => {
    if (restDone && autoFullscreenRef.current) {
      autoFullscreenRef.current = false
      setRestFocused(false)
    }
  }, [restDone, setRestFocused])

  const minimizeRest = useCallback(() => {
    autoFullscreenRef.current = false
    setRestFocused(false)
  }, [setRestFocused])

  const dismissInfoModal = useCallback(() => {
    if (infoModalTimerRef.current) {
      clearTimeout(infoModalTimerRef.current)
      infoModalTimerRef.current = null
    }
    setInfoModal(null)
  }, [])

  /** Flash a self-dismissing card; `shownAt` busts React reuse so the countdown border restarts. */
  const flashInfoModal = useCallback(
    (modal) => {
      dismissInfoModal()
      setInfoModal({ ...modal, shownAt: Date.now() })
      infoModalTimerRef.current = setTimeout(() => {
        setInfoModal(null)
        infoModalTimerRef.current = null
      }, modal.durationMs)
    },
    [dismissInfoModal],
  )

  const showBestWeight = useCallback(
    (name, record) => {
      if (!name?.trim() || !(record?.weight > 0)) {
        dismissInfoModal()
        return false
      }
      flashInfoModal({
        kind: 'best',
        durationMs: BEST_WEIGHT_MS,
        name: record.name || name.trim(),
        level: record.level,
        forName: name.trim(),
        weight: record.weight,
        reps: Number(record.reps) || 0,
        date: record.date || '',
      })
      return true
    },
    [dismissInfoModal, flashInfoModal],
  )

  const showLastPerformance = useCallback(
    (record, forName) => {
      if (!record?.sets?.length) {
        dismissInfoModal()
        return false
      }
      flashInfoModal({ kind: 'last', durationMs: LAST_PERFORMANCE_MS, ...record, forName: forName?.trim() })
      return true
    },
    [dismissInfoModal, flashInfoModal],
  )

  useEffect(() => {
    return () => {
      if (infoModalTimerRef.current) clearTimeout(infoModalTimerRef.current)
      if (recordTimerRef.current) clearTimeout(recordTimerRef.current)
    }
  }, [])

  /** Non-blocking: the toast sits above the header so the next set stays reachable. */
  const celebrateRecord = useCallback(
    (record) => {
      if (recordTimerRef.current) clearTimeout(recordTimerRef.current)
      setRecordToast({ ...record, shownAt: Date.now() })
      if (settings.timerVibrate !== false && navigator.vibrate) navigator.vibrate([60, 40, 60, 40, 120])
      recordTimerRef.current = setTimeout(() => {
        setRecordToast(null)
        recordTimerRef.current = null
      }, RECORD_TOAST_MS)
    },
    [settings.timerVibrate],
  )

  const exerciseRest = settings.exerciseRest
  const restFor = useCallback(
    (exercise) => {
      const custom = exerciseRest?.[exerciseKey(exercise?.name)]
      return custom ? { value: custom, custom: true } : { value: restSeconds, custom: false }
    },
    [exerciseRest, restSeconds],
  )

  const setExerciseRest = useCallback(
    (name, seconds) => {
      const key = exerciseKey(name)
      if (!key) return
      const next = { ...(exerciseRest ?? {}) }
      if (seconds) next[key] = seconds
      else delete next[key]
      updateSettings({ exerciseRest: next })
    },
    [exerciseRest, updateSettings],
  )

  useEffect(() => {
    sessionIdRef.current = sessionId
  }, [sessionId])

  useEffect(() => {
    workoutRef.current = workout
  }, [workout])

  useEffect(() => {
    if (!open || !initial || !sessionId) return
    finishingRef.current = false
    const now = Date.now()
    let startedAt = initial.startedAt || new Date(now).toISOString()
    const pausedAt = initial.pausedAt ? Date.parse(initial.pausedAt) : NaN
    // Time spent closed (paused) doesn't count towards the workout duration.
    if (initial.startedAt && !Number.isNaN(pausedAt) && pausedAt <= now) {
      startedAt = new Date(Date.parse(initial.startedAt) + (now - pausedAt)).toISOString()
    }
    const next = buildLiveState({ ...initial, startedAt })
    setWorkout(next)
    if (startedAt !== initial.startedAt || initial.pausedAt) {
      updateSession(sessionId, { startedAt, pausedAt: null, status: SESSION_STATUS.ACTIVE })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [open, sessionId])

  useEffect(() => {
    if (!open || !workout?.startedAt) return
    const tick = () => setElapsed(durationBetween(workout.startedAt))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [open, workout?.startedAt])

  useEffect(() => {
    if (!open) return
    lockBodyScroll()
    return () => unlockBodyScroll()
  }, [open])

  const persistActive = useCallback(() => {
    const id = sessionIdRef.current
    const current = workoutRef.current
    if (!id || !current) return
    const payload = toPersistPayload(current, { requireSets: false })
    updateSession(id, { ...payload, status: SESSION_STATUS.ACTIVE, pausedAt: new Date().toISOString() })
  }, [updateSession])

  // Save as you go: a reload or a killed tab must not lose checked sets.
  // (Not paused: the clock keeps running, unlike an explicit close.)
  const saveProgress = useCallback(() => {
    const id = sessionIdRef.current
    const current = workoutRef.current
    if (!id || !current || finishingRef.current) return
    updateSession(id, { ...toPersistPayload(current, { requireSets: false }), status: SESSION_STATUS.ACTIVE })
  }, [updateSession])

  useEffect(() => {
    if (!open || !workout) return undefined
    const id = window.setTimeout(saveProgress, 400)
    return () => window.clearTimeout(id)
  }, [open, workout, saveProgress])

  useEffect(() => {
    if (!open) return undefined
    // Flush synchronously: the page may be gone before a normal render and the storage effect.
    const flush = () => flushSync(saveProgress)
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [open, saveProgress])

  const handleClose = useCallback(() => {
    // Don't re-persist as #encours after a successful finish.
    if (finishingRef.current) {
      onClose?.()
      return
    }
    timer.handleClose()
    persistActive()
    onClose?.()
  }, [persistActive, onClose, timer])

  const setExercises = (next) => {
    setWorkout((prev) => {
      if (!prev) return prev
      const fromEx = musclesFromExerciseNames(next.map((ex) => ex.name))
      const hasNamed = next.some((ex) => ex.name?.trim())
      return {
        ...prev,
        exercises: next.length ? next : [createEmptyExercise()],
        muscles: fromEx.length ? fromEx : hasNamed ? prev.muscles : [],
      }
    })
  }

  const handleFinish = useCallback(() => {
    if (!workout || !sessionId || finishingRef.current) return
    const named = (workout.exercises ?? []).filter((ex) => ex.name?.trim())
    const usesChecks = named.some((ex) => (ex.sets ?? []).some((s) => s.done))
    const pendingCount = usesChecks
      ? named.reduce((n, ex) => n + (ex.sets ?? []).filter((s) => !s.done).length, 0)
      : 0
    if (pendingCount > 0 && !window.confirm(t('journal.finishPending').replace('{n}', pendingCount))) {
      return
    }
    finishingRef.current = true
    timer.handleClose()
    // Once ✓ is used, only checked sets are real; the rest stays in liveDraft so the session can be resumed.
    const logged = usesChecks
      ? {
          ...workout,
          exercises: workout.exercises.map((ex) => ({
            ...ex,
            sets: (ex.sets ?? []).filter((s) => s.done),
          })),
        }
      : workout
    const cleaned = toPersistPayload(logged, { requireSets: true })
    if (cleaned.exercises.length === 0) {
      deleteSession(sessionId)
      onClose?.()
      return
    }
    const endedAt = new Date().toISOString()
    const durationSeconds = durationBetween(workout.startedAt || endedAt, endedAt)
    const finished = {
      ...cleaned,
      status: SESSION_STATUS.PAST,
      endedAt,
      durationSeconds,
      pausedAt: null,
      liveDraft: pendingCount > 0 ? toPersistPayload(workout, { requireSets: false }).exercises : null,
    }
    updateSession(sessionId, finished)
    onSaved?.({ ...finished, id: sessionId })
    onClose?.()
  }, [workout, sessionId, updateSession, deleteSession, onClose, onSaved, timer, t])

  const dismissRpeHint = () => {
    setShowRpeHint(false)
    try {
      localStorage.setItem(RPE_HINT_KEY, '1')
    } catch {
      /* ignore */
    }
  }

  const startRest = () => timer.start(restSeconds, { focus: false })
  const startRestAfter = (exercise, set) => {
    const base = restFor(exercise).value
    if (settings.restByRpe === false) {
      timer.start(base, { focus: false })
      return
    }
    const { seconds, delta, rpe } = restForRpe(base, set?.rpe)
    const note =
      rpe != null && delta !== 0
        ? `${t('rpe.label')} ${formatNumber(rpe, locale)} (${delta > 0 ? '+' : '−'}${Math.abs(delta)} s)`
        : null
    timer.start(seconds, { focus: false, note })
  }

  if (!open || !workout) return null

  const progress = countSets(workout.exercises)
  const layout = ['focus', 'notebook', 'coach'].includes(settings.liveLayout) ? settings.liveLayout : 'classic'
  const view = showAll ? 'classic' : layout
  const layoutProps = {
    exercises: workout.exercises,
    onChange: setExercises,
    sessionId,
    onSetDone: startRestAfter,
    onRecord: celebrateRecord,
    onShowBestWeight: showBestWeight,
    onShowLastPerformance: showLastPerformance,
  }

  return (
    <div className="ft-live" role="dialog" aria-modal="true" aria-label={t('live.title')}>
      <header className="ft-live__header">
        <div className="ft-live__header-main">
          <div className="ft-live__header-row">
            <div className="ft-live__title-wrap">
              <h2 className="ft-live__title">{t('live.title')}</h2>
              <p className="ft-live__elapsed">
                {formatDuration(elapsed)}
                {progress.total > 0 && (
                  <span className="ft-live__progress">
                    {' · '}
                    {progress.done}/{progress.total} {t('common.sets')}
                  </span>
                )}
              </p>
            </div>
            <div className="ft-live__header-actions">
              {layout !== 'classic' && (
                <button
                  type="button"
                  className={`ft-live__view${showAll ? ' ft-live__view--on' : ''}`}
                  onClick={() => setShowAll((v) => !v)}
                  aria-pressed={showAll}
                  aria-label={
                    showAll
                      ? t('liveLayout.backTo').replace('{name}', t(`liveLayout.${layout}`))
                      : t('liveLayout.showAll')
                  }
                >
                  <FaIcon icon={showAll ? uiIcons.expand : uiIcons.list} />
                </button>
              )}
              <button
                type="button"
                className="ft-live__rest"
                onClick={startRest}
                aria-label={t('live.rest')}
              >
                <FaIcon icon={uiIcons.timer} className="ft-live__rest-icon" />
                <span>{formatRestTime(restSeconds)}</span>
              </button>
              <button
                type="button"
                className="ft-live__close"
                onClick={handleClose}
                aria-label={t('common.close')}
              >
                <FaIcon icon={uiIcons.close} className="ft-live__close-icon" />
              </button>
            </div>
          </div>
        </div>
        <div className="ft-live__bar" aria-hidden="true">
          <span
            className="ft-live__bar-fill"
            style={{ transform: `scaleX(${progress.total ? progress.done / progress.total : 0})` }}
          />
        </div>
      </header>

      <div className={`ft-live__body ft-live__body--${view}`}>
        {view === 'classic' && showRpeHint && (
          <div className="ft-live__rpe-hint" role="note">
            <p className="ft-live__rpe-hint-text">
              <strong>{t('rpe.label')}</strong> — {t('rpe.hint')}
            </p>
            <button type="button" className="ft-live__rpe-hint-close" onClick={dismissRpeHint}>
              {t('common.close')}
            </button>
          </div>
        )}

        {view === 'focus' && <LiveFocus {...layoutProps} />}
        {view === 'coach' && <LiveCoach {...layoutProps} />}
        {view === 'notebook' && <LiveNotebook {...layoutProps} />}
        {view === 'classic' && (
        <ExerciseListEditor
          exercises={workout.exercises}
          onChange={setExercises}
          focusMode
          trackDone
          onSetDone={startRestAfter}
          onShowBestWeight={showBestWeight}
          onShowLastPerformance={showLastPerformance}
          onRecord={celebrateRecord}
          restFor={restFor}
          onSetRest={setExerciseRest}
          liveSessionId={sessionId}
        />
        )}
      </div>

      <footer className="ft-live__footer">
        <RestBar timer={timer} />
        <button
          type="button"
          // Focus and Coach already have a big primary button: finishing the workout steps back.
          className={`ft-btn ${view === 'focus' || view === 'coach' ? 'ft-btn--secondary' : 'ft-btn--primary'}`}
          style={{ width: '100%' }}
          onClick={handleFinish}
        >
          {t('live.finish')}
        </button>
      </footer>

      <RestDoneOverlay done={timer.done} />

      <RestTimerModal
        open={timer.focused}
        remaining={timer.remaining}
        duration={timer.duration}
        running={timer.running}
        done={timer.done}
        onReset={timer.handleReset}
        onStart={timer.handleStart}
        onPause={() => timer.setRunning(false)}
        onAdd15={timer.handleAdd15}
        onClose={timer.handleClose}
        onMinimize={minimizeRest}
        timeRef={timer.timeRef}
        ringRef={timer.ringRef}
      />

      {recordToast &&
        createPortal(
          <div key={recordToast.shownAt} className="ft-record-toast" role="status" aria-live="polite">
            <span className="ft-record-toast__icon" aria-hidden="true">
              <FaIcon icon={uiIcons.trophy} />
            </span>
            <span className="ft-record-toast__text">
              <span className="ft-record-toast__title">
                {t(recordToast.kind === 'e1rm' ? 'records.newE1rm' : 'records.newWeight')}
              </span>
              <span className="ft-record-toast__meta">
                {recordToast.name} ·{' '}
                {recordToast.kind === 'e1rm'
                  ? t('records.e1rmDetail')
                      .replace('{value}', formatNumber(recordToast.e1rm, locale))
                      .replace('{previous}', formatNumber(recordToast.previous, locale))
                  : t('records.weightDetail')
                      .replace('{weight}', formatHintWeight(recordToast.weight, recordToast.name, workout.exercises, t, recordToast.bodyweight, locale))
                      .replace('{reps}', recordToast.reps)
                      .replace('{previous}', formatNumber(recordToast.previous, locale))}
              </span>
            </span>
          </div>,
          document.body,
        )}

      {infoModal &&
        createPortal(
          <div className="ft-best-weight" role="presentation">
            <button
              type="button"
              className="ft-best-weight__backdrop"
              aria-label={t('common.close')}
              onClick={dismissInfoModal}
            />
            <div
              key={infoModal.shownAt}
              className={`ft-best-weight__card ft-best-weight__card--${infoModal.kind}`}
              role="dialog"
              aria-modal="true"
              aria-labelledby="ft-best-weight-title"
              style={{ '--best-weight-ms': `${infoModal.durationMs}ms` }}
            >
              <p className="ft-best-weight__eyebrow">
                {t(infoModal.kind === 'last' ? 'live.lastTitle' : 'live.bestWeightTitle')}
              </p>
              <h2 id="ft-best-weight-title" className="ft-best-weight__name">
                {infoModal.name}
              </h2>
              {infoModal.level && infoModal.level !== 'exact' && (
                <p className="ft-best-weight__related">
                  {infoModal.level === 'movement'
                    ? t('live.relatedMovement')
                    : t('live.relatedMuscle').replace(
                        '{muscle}',
                        muscleLabel(locale, findLibraryExercise(infoModal.forName)?.muscle),
                      )}
                </p>
              )}
              {infoModal.kind === 'best' ? (
                <>
                  <p className="ft-best-weight__value">
                    {formatHintWeight(infoModal.weight, infoModal.name, workout.exercises, t, undefined, locale)}
                  </p>
                  {infoModal.reps > 0 && (
                    <p className="ft-best-weight__reps">
                      {t('live.bestWeightReps').replace('{reps}', infoModal.reps)}
                    </p>
                  )}
                </>
              ) : (
                <ol className="ft-best-weight__sets">
                  {infoModal.sets.map((set, i) => (
                    <li key={i} className="ft-best-weight__set">
                      <span className="ft-best-weight__set-num">{i + 1}</span>
                      <span className="ft-best-weight__set-value">
                        {formatHintWeight(set.weight, infoModal.name, workout.exercises, t, infoModal.bodyweight, locale)}
                        {' × '}
                        {set.reps > 0 ? set.reps : '—'}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              {infoModal.date && (
                <p className="ft-best-weight__date">
                  {t('live.bestWeightDate').replace(
                    '{date}',
                    format(parseISO(infoModal.date), 'd MMM', {
                      locale: locale === 'fr' ? fr : enUS,
                    }),
                  )}
                </p>
              )}
              <span className="ft-best-weight__timer" aria-hidden="true" />
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
