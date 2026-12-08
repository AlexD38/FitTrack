import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { animate } from 'animejs'
import { useLocale } from '../contexts/LocaleContext'
import { useFitness } from '../contexts/FitnessContext'
import { playRestDoneBeep } from '../lib/timerSound'
import { lockBodyScroll, unlockBodyScroll } from '../lib/bodyScrollLock'

const RING_R = 110
const CIRCUMFERENCE = 2 * Math.PI * RING_R

export function formatRestTime(seconds) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function TimerRing({ remaining, duration, done, timeRef, ringRef, large }) {
  const progress = duration > 0 ? (duration - remaining) / duration : 0
  const offset = CIRCUMFERENCE * (1 - progress)

  return (
    <div
      className={`ft-timer__ring-wrap${large ? ' ft-timer__ring-wrap--large' : ''}`}
      ref={ringRef}
    >
      <svg className="ft-timer__ring" viewBox="0 0 240 240">
        <defs>
          <linearGradient id="ft-timer-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" />
            <stop offset="100%" stopColor="var(--color-accent-2)" />
          </linearGradient>
        </defs>
        <circle className="ft-timer__ring-bg" cx="120" cy="120" r={RING_R} />
        <circle
          className="ft-timer__ring-progress"
          cx="120"
          cy="120"
          r={RING_R}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="ft-timer__display">
        <span className="ft-timer__time" ref={timeRef}>
          {done ? '✓' : formatRestTime(remaining)}
        </span>
      </div>
    </div>
  )
}

function TimerControls({ running, done, onReset, onStart, onPause, onAdd15, t }) {
  return (
    <div className="ft-timer__controls">
      <button type="button" className="ft-btn ft-btn--secondary" onClick={onReset}>
        {t('timer.reset')}
      </button>
      {running ? (
        <button type="button" className="ft-btn ft-btn--primary" onClick={onPause}>
          {t('timer.pause')}
        </button>
      ) : (
        <button type="button" className="ft-btn ft-btn--primary" onClick={onStart}>
          {done ? t('timer.restart') : t('timer.start')}
        </button>
      )}
      <button type="button" className="ft-btn ft-btn--secondary" onClick={onAdd15}>
        {t('timer.add15')}
      </button>
    </div>
  )
}

export function RestTimerModal({
  open,
  remaining,
  duration,
  running,
  done,
  onReset,
  onStart,
  onPause,
  onAdd15,
  onClose,
  onMinimize,
  timeRef,
  ringRef,
}) {
  const { t } = useLocale()
  const modalRef = useRef(null)

  useEffect(() => {
    if (!open) return
    lockBodyScroll()
    return () => unlockBodyScroll()
  }, [open])

  useEffect(() => {
    if (!open || !modalRef.current) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return
    animate(modalRef.current, {
      opacity: [0, 1],
      scale: [0.96, 1],
      duration: 380,
      ease: 'outExpo',
    })
  }, [open])

  if (!open) return null

  return (
    <div
      className={`ft-timer-modal${done ? ' ft-timer--done' : ''}`}
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('timer.title')}
      onClick={
        onMinimize
          ? (e) => {
              // In a workout, a tap anywhere but the controls goes back to the session.
              if (!e.target.closest('button')) onMinimize()
            }
          : undefined
      }
    >
      <div className="ft-timer-modal__content">
        <p className="ft-timer-modal__status">
          {done ? t('timer.done') : running ? t('timer.rest') : t('timer.paused')}
        </p>

        <TimerRing
          remaining={remaining}
          duration={duration}
          done={done}
          timeRef={timeRef}
          ringRef={ringRef}
          large
        />

        <TimerControls
          running={running}
          done={done}
          onReset={onReset}
          onStart={onStart}
          onPause={onPause}
          onAdd15={onAdd15}
          t={t}
        />

        {onMinimize ? (
          <button type="button" className="ft-timer-modal__close" onClick={onMinimize}>
            {t('live.restTapBack')}
          </button>
        ) : (
          !running && (
            <button type="button" className="ft-timer-modal__close" onClick={onClose}>
              {t('timer.close')}
            </button>
          )
        )}
      </div>
    </div>
  )
}

const REST_DONE_MS = 3000

/**
 * Full-screen "rest over" confirmation: a big green check drawn inside a circle,
 * shown for 3 s each time the countdown reaches zero. Tap anywhere to dismiss early.
 */
export function RestDoneOverlay({ done }) {
  const { t } = useLocale()
  const [visible, setVisible] = useState(false)
  const [prevDone, setPrevDone] = useState(done)

  // Only the moment rest ends shows it, not a timer that was already done on mount.
  if (done !== prevDone) {
    setPrevDone(done)
    setVisible(done)
  }

  useEffect(() => {
    if (!visible) return undefined
    const id = window.setTimeout(() => setVisible(false), REST_DONE_MS)
    return () => window.clearTimeout(id)
  }, [visible])

  if (!visible) return null

  return createPortal(
    <div
      className="ft-rest-done"
      role="alertdialog"
      aria-live="assertive"
      aria-label={t('timer.done')}
      style={{ '--rest-done-ms': `${REST_DONE_MS}ms` }}
      onClick={() => setVisible(false)}
    >
      <svg className="ft-rest-done__icon" viewBox="0 0 120 120" aria-hidden="true">
        <circle className="ft-rest-done__circle" cx="60" cy="60" r="52" pathLength="1" />
        <path className="ft-rest-done__check" d="M36 62 L53 78 L85 44" pathLength="1" />
      </svg>
      <p className="ft-rest-done__label">{t('timer.done')}</p>
      <span className="ft-rest-done__timer" aria-hidden="true" />
    </div>,
    document.body,
  )
}

/** Inline rest countdown that leaves the workout usable underneath. */
export function RestBar({ timer }) {
  const { t } = useLocale()
  const { remaining, duration, running, done } = timer
  if (!running && !done) return null
  const progress = duration > 0 ? Math.min(1, Math.max(0, (duration - remaining) / duration)) : 0

  return (
    <div
      className={`ft-rest-bar${done ? ' ft-rest-bar--done' : ''}`}
      role="timer"
      aria-label={t('timer.title')}
    >
      <span className="ft-rest-bar__fill" style={{ transform: `scaleX(${done ? 1 : progress})` }} />
      <button
        type="button"
        className="ft-rest-bar__time"
        onClick={() => timer.setFocused(true)}
        aria-label={t('live.restExpand')}
      >
        <span className="ft-rest-bar__label">
          {done ? t('timer.done') : t('timer.rest')}
          {!done && timer.note && <span className="ft-rest-bar__note"> · {timer.note}</span>}
        </span>
        <span className="ft-rest-bar__value">{done ? '✓' : formatRestTime(remaining)}</span>
      </button>
      {done ? (
        <button type="button" className="ft-rest-bar__btn ft-rest-bar__btn--wide" onClick={timer.handleReset}>
          {t('common.close')}
        </button>
      ) : (
        <>
          <button type="button" className="ft-rest-bar__btn" onClick={timer.handleSub15}>
            −15
          </button>
          <button type="button" className="ft-rest-bar__btn" onClick={timer.handleAdd15}>
            +15
          </button>
          <button type="button" className="ft-rest-bar__btn ft-rest-bar__btn--wide" onClick={timer.handleReset}>
            {t('live.skip')}
          </button>
        </>
      )}
    </div>
  )
}

/** Shared rest-timer state for Timer page + Live workout. */
export function useRestTimer(defaultSeconds = 90) {
  const { settings } = useFitness()
  const initial = Math.max(5, defaultSeconds || 90)
  const [duration, setDuration] = useState(initial)
  const [remaining, setRemaining] = useState(initial)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)
  const [focused, setFocused] = useState(false)
  // Why this duration (e.g. "RPE 9 (+30 s)"); cleared by any start without one.
  const [note, setNote] = useState(null)
  const timeRef = useRef(null)
  const ringRef = useRef(null)
  const alertedRef = useRef(false)

  useEffect(() => {
    if (!running || remaining <= 0) return
    const id = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          setRunning(false)
          setDone(true)
          return 0
        }
        return r - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [running, remaining])

  useEffect(() => {
    if (!done) {
      alertedRef.current = false
      return
    }
    if (alertedRef.current) return
    alertedRef.current = true
    if (settings.timerVibrate !== false && navigator.vibrate) {
      navigator.vibrate([200, 100, 200])
    }
    if (settings.timerSound !== false) {
      playRestDoneBeep()
    }
  }, [done, settings.timerSound, settings.timerVibrate])

  useEffect(() => {
    const el = timeRef.current
    if (!el || !focused) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return
    animate(el, { scale: [1.06, 1], duration: 300, ease: 'outExpo' })
  }, [remaining, focused])

  useEffect(() => {
    if (!done || !ringRef.current || !focused) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return
    animate(ringRef.current, {
      scale: [1, 1.08, 1],
      duration: 600,
      ease: 'outExpo',
    })
  }, [done, focused])

  const applyDuration = useCallback((seconds) => {
    const clamped = Math.max(5, Math.min(seconds, 330))
    setDuration(clamped)
    setRemaining(clamped)
    setRunning(false)
    setDone(false)
    setFocused(false)
  }, [])

  const start = useCallback(
    (seconds, { focus = true, note: reason = null } = {}) => {
      const next = Math.max(5, Math.min(seconds ?? duration, 330))
      setNote(reason)
      setDuration(next)
      setRemaining(next)
      setDone(false)
      setFocused(focus)
      setRunning(true)
    },
    [duration],
  )

  const handleStart = useCallback(() => {
    if (done) {
      setRemaining(duration)
      setDone(false)
    }
    setFocused(true)
    setRunning(true)
  }, [done, duration])

  const handleReset = useCallback(() => {
    setRunning(false)
    setDone(false)
    setFocused(false)
    setRemaining(duration)
  }, [duration])

  const handleClose = useCallback(() => {
    setRunning(false)
    setFocused(false)
  }, [])

  const handleAdd15 = useCallback(() => setRemaining((r) => r + 15), [])

  const handleSub15 = useCallback(() => setRemaining((r) => Math.max(1, r - 15)), [])

  return {
    duration,
    note,
    remaining,
    running,
    done,
    focused,
    timeRef,
    ringRef,
    applyDuration,
    start,
    handleStart,
    handleReset,
    handleClose,
    handleAdd15,
    handleSub15,
    setRunning,
    setFocused,
  }
}

export { TimerRing }
