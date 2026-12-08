import { useEffect, useRef, useState } from 'react'
import { useLocale } from '../../contexts/LocaleContext'
import { NumberStepper } from '../NumberStepper'
import { RollingNumber } from '../RollingNumber'
import { RpeDial } from '../RpeDial'
import { ExercisePicker } from '../ExercisePicker'
import { FaIcon } from '../FaIcon'
import { uiIcons } from '../../lib/icons'
import { muscleLabel } from '../../lib/i18n'
import { getMuscleColor } from '../../lib/muscles'
import { formatNumber } from '../../lib/format'
import { formatSetWeight, hasPending, setsLine } from '../../lib/liveSession'
import { useLiveExercise } from './useLiveExercise'
import { SetChips } from './SetChips'

const WEIGHT_STEP = 2.5
/** A finger has to travel this far sideways before the card follows it. */
const SWIPE_START_PX = 10
/** …and this far for the swipe to change set on release. */
const SWIPE_COMMIT_PX = 56
/** Trackpad: sideways scroll needed to change set, then a pause before the next one. */
const WHEEL_COMMIT = 40
const WHEEL_IDLE_MS = 220

/** Big values roll their digits like a counter on every change. */
const renderRolling = (text) => <RollingNumber value={text} />

/**
 * Focus layout: one set at a time, big weight and reps, one big button to log it.
 * Swipe the card (or scroll sideways) to go through the sets; past the last one,
 * the card offers the next exercise or one more set. The strip on top jumps between exercises.
 */
export function LiveFocus(props) {
  const { t, locale } = useLocale()
  const live = useLiveExercise(props)
  const [picker, setPicker] = useState(null)
  const { list, index, exercise, name, sets, setIndex, bodyweight, muscle, last, best, suggestion } = live
  const doneCount = sets.filter((s) => s.done).length
  const fmt = (w) => formatSetWeight(w, bodyweight, t, locale)
  const n = sets.length

  // The card shows the next set to do, unless the user swiped to another one.
  // Position n is the "end of the sets" panel. A new exercise starts over.
  const [view, setView] = useState({ index, pos: null, dir: 0 })
  const own = view.index === index
  const shown = own && view.pos != null ? Math.min(Math.max(view.pos, 0), n) : setIndex >= 0 ? setIndex : n
  const dir = own ? view.dir : 0
  const shownSet = shown < n ? sets[shown] : null

  const go = (to) => {
    const target = Math.min(Math.max(to, 0), n)
    if (target === shown) return false
    setView({ index, pos: target, dir: Math.sign(target - shown) })
    return true
  }
  const goPrev = () => go(shown - 1)
  const goNextSet = () => go(shown + 1)

  const validate = () => {
    if (!shownSet || shownSet.done) return
    // Back to the next set still to do (or the end panel), sliding the right way.
    const nextPending = sets.findIndex((s, i) => i !== shown && !s.done)
    const target = nextPending >= 0 ? nextPending : n
    setView({ index, pos: null, dir: Math.sign(target - shown) || 1 })
    live.completeSet(shown)
  }

  const addSetHere = () => {
    live.addSet()
    // The new set takes the place of the end panel.
    setView({ index, pos: n, dir: 1 })
  }

  // ---- Swipe (finger or mouse drag) on the card ----
  const cardRef = useRef(null)
  const trackRef = useRef(null)
  const gestureRef = useRef(null)
  const swallowClickRef = useRef(false)

  const setTrack = (dx, animate) => {
    const el = trackRef.current
    if (!el) return
    el.style.transition = animate ? 'transform 0.22s cubic-bezier(0.2, 0, 0, 1)' : 'none'
    el.style.transform = dx ? `translateX(${dx}px)` : ''
  }

  const onPointerDown = (e) => {
    swallowClickRef.current = false
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (e.target.closest('input, textarea')) return
    gestureRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, active: false }
  }

  const onPointerMove = (e) => {
    const g = gestureRef.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.active) {
      // Mostly vertical: leave it to the page scroll.
      if (Math.abs(dy) > SWIPE_START_PX && Math.abs(dy) > Math.abs(dx)) {
        gestureRef.current = null
        return
      }
      if (Math.abs(dx) < SWIPE_START_PX) return
      g.active = true
      try {
        cardRef.current?.setPointerCapture(e.pointerId)
      } catch {
        // The pointer may already be gone; following it without capture still works.
      }
    }
    // Rubber band before the first set and after the end panel.
    const blocked = (dx > 0 && shown === 0) || (dx < 0 && shown === n)
    g.dx = blocked ? dx / 4 : dx
    setTrack(g.dx, false)
  }

  const onPointerEnd = (e) => {
    const g = gestureRef.current
    if (!g || g.id !== e.pointerId) return
    gestureRef.current = null
    if (!g.active) return
    // The release must not also press the button the swipe started on.
    swallowClickRef.current = true
    const moved = g.dx <= -SWIPE_COMMIT_PX ? goNextSet() : g.dx >= SWIPE_COMMIT_PX ? goPrev() : false
    setTrack(0, !moved)
  }

  const onClickCapture = (e) => {
    if (!swallowClickRef.current) return
    swallowClickRef.current = false
    e.preventDefault()
    e.stopPropagation()
  }

  const onKeyDown = (e) => {
    if (e.target.closest('input, textarea')) return
    if (e.key === 'ArrowLeft' && goPrev()) e.preventDefault()
    if (e.key === 'ArrowRight' && goNextSet()) e.preventDefault()
  }

  // ---- Trackpad: a sideways two-finger scroll changes set (one per gesture) ----
  const stepRef = useRef(null)
  useEffect(() => {
    stepRef.current = (d) => (d > 0 ? goNextSet() : goPrev())
  })
  const hasCard = Boolean(name)
  useEffect(() => {
    const el = cardRef.current
    if (!el) return undefined
    const wheel = { acc: 0, locked: false, timer: null }
    const onWheel = (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      // Keeps the browser from going back/forward in history on a sideways swipe.
      e.preventDefault()
      clearTimeout(wheel.timer)
      wheel.timer = setTimeout(() => {
        wheel.acc = 0
        wheel.locked = false
      }, WHEEL_IDLE_MS)
      if (wheel.locked) return
      wheel.acc += e.deltaX
      if (Math.abs(wheel.acc) < WHEEL_COMMIT) return
      const d = Math.sign(wheel.acc)
      wheel.acc = 0
      wheel.locked = true
      stepRef.current?.(d)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      clearTimeout(wheel.timer)
      el.removeEventListener('wheel', onWheel)
    }
  }, [hasCard])

  const slideClass = dir > 0 ? ' ft-lf__slide--from-right' : dir < 0 ? ' ft-lf__slide--from-left' : ''
  const pendingLeft = n - doneCount
  const nextExerciseButton = (className) =>
    live.nextIndex != null ? (
      <button type="button" className={className} onClick={live.goNext}>
        <FaIcon icon={uiIcons.skip} />
        {t('liveLayout.nextExercise')}
      </button>
    ) : (
      <button type="button" className={className} onClick={() => setPicker('add')}>
        <FaIcon icon={uiIcons.add} />
        {t('liveLayout.addExercise')}
      </button>
    )

  return (
    <div className="ft-lf">
      <div className="ft-lf__strip" role="tablist" aria-label={t('liveLayout.showAll')}>
        {list.map((ex, i) => {
          const total = ex.sets?.length || 1
          const done = (ex.sets ?? []).filter((s) => s.done).length
          return (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={ex.name?.trim() || t('liveLayout.pickExercise')}
              className={`ft-lf__seg${i === index ? ' ft-lf__seg--on' : ''}`}
              onClick={() => live.goTo(i)}
            >
              <span
                className={`ft-lf__seg-fill${!hasPending(ex) ? ' ft-lf__seg-fill--done' : ''}`}
                style={{ transform: `scaleX(${done / total})` }}
              />
            </button>
          )
        })}
      </div>

      {!name ? (
        <div className="ft-lf__empty">
          <button type="button" className="ft-btn ft-btn--primary ft-lf__cta" onClick={() => setPicker('name')}>
            <FaIcon icon={uiIcons.add} />
            {t('liveLayout.pickExercise')}
          </button>
        </div>
      ) : (
        <>
          <div className="ft-lf__head">
            {/* Muscle and position on the left, the name on the right: one line instead of two. */}
            <div className="ft-lf__title">
              <p className="ft-lf__eyebrow" style={muscle ? { color: getMuscleColor(muscle) } : undefined}>
                {/* Each part stays whole: if it must wrap, it breaks between muscle and position. */}
                {muscle && <span>{`${muscleLabel(locale, muscle)} ·`}</span>}
                <span>{t('liveLayout.exerciseOf').replace('{n}', index + 1).replace('{total}', list.length)}</span>
              </p>
              <h3 className="ft-lf__name">{name}</h3>
            </div>
            {(last || best) && (
              <button
                type="button"
                className="ft-lf__history"
                onClick={() => (last ? props.onShowLastPerformance?.(last, name) : props.onShowBestWeight?.(name, best))}
              >
                {last && last.level === 'exact' && t('liveLayout.lastTime').replace('{sets}', setsLine(last.sets, locale))}
                {last && last.level !== 'exact' && `${last.name} · ${setsLine(last.sets, locale)}`}
                {best?.weight > 0 && ` · ${t('liveLayout.max').replace('{value}', fmt(best.weight))}`}
              </button>
            )}
          </div>

          <div
            ref={cardRef}
            className="ft-lf__card"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onClickCapture={onClickCapture}
            onKeyDown={onKeyDown}
          >
            <div className="ft-lf__nav">
              <button
                type="button"
                className="ft-lf__arrow"
                onClick={goPrev}
                disabled={shown === 0}
                aria-label={t('liveLayout.prevSet')}
              >
                <FaIcon icon={uiIcons.chevronLeft} />
              </button>
              <div className="ft-lf__nav-mid">
                <p className="ft-lf__set-label" aria-live="polite">
                  {shownSet
                    ? t('liveLayout.setOf').replace('{n}', shown + 1).replace('{total}', n)
                    : t('liveLayout.endTitle')}
                </p>
                {shownSet?.done ? (
                  <span className="ft-lf__badge ft-lf__badge--done">
                    <FaIcon icon={uiIcons.check} /> {t('liveLayout.validated')}
                  </span>
                ) : (
                  shownSet &&
                  suggestion &&
                  doneCount === 0 &&
                  shown === setIndex && (
                    <button type="button" className="ft-lf__target" onClick={live.applySuggestion}>
                      {t('liveLayout.target').replace('{value}', `${fmt(suggestion.weight)} × ${suggestion.reps}`)}
                    </button>
                  )
                )}
              </div>
              <button
                type="button"
                className="ft-lf__arrow ft-lf__arrow--next"
                onClick={goNextSet}
                disabled={shown === n}
                aria-label={t('liveLayout.nextSetNav')}
              >
                <FaIcon icon={uiIcons.chevronRight} />
              </button>
            </div>

            <div className="ft-lf__viewport">
              <div ref={trackRef} className="ft-lf__track">
                <div key={`${index}:${shown}`} className={`ft-lf__slide${slideClass}`}>
                  {shownSet ? (
                    <>
                      <NumberStepper
                        size="xl"
                        className="ft-lf__stepper"
                        value={shownSet.weight}
                        onChange={(v) => live.setField('weight', v, shown)}
                        step={WEIGHT_STEP}
                        min={0}
                        max={500}
                        ariaLabel={bodyweight ? `${t('journal.bodyweight')} + ${t('common.kg')}` : t('common.kg')}
                        format={(v) => (bodyweight && v === 0 ? t('journal.bodyweight') : formatNumber(v, locale))}
                        renderValue={renderRolling}
                      />
                      <p className="ft-lf__unit">
                        {bodyweight ? `${t('journal.bodyweight')} + ${t('common.kg')}` : t('common.kg')}
                      </p>
                      <NumberStepper
                        size="xl"
                        className="ft-lf__stepper"
                        value={shownSet.reps}
                        onChange={(v) => live.setField('reps', v, shown)}
                        step={1}
                        min={0}
                        max={100}
                        ariaLabel={t('common.reps')}
                        renderValue={renderRolling}
                      />
                      <p className="ft-lf__unit">{t('common.reps')}</p>
                      <div className="ft-lf__rpe">
                        <RpeDial compact value={shownSet.rpe} onChange={(v) => live.setField('rpe', v, shown)} />
                      </div>
                    </>
                  ) : (
                    <div className="ft-lf__end">
                      {/* Fast-forward lives on the "Next exercise" button; the badge only celebrates a finished exercise. */}
                      {pendingLeft === 0 && (
                        <span className="ft-lf__end-icon ft-lf__end-icon--done">
                          <FaIcon icon={uiIcons.check} />
                        </span>
                      )}
                      <p className="ft-lf__end-title">
                        {pendingLeft === 0
                          ? t('liveLayout.allDone')
                          : t('liveLayout.remaining').replace('{n}', pendingLeft)}
                      </p>
                      {doneCount > 0 && (
                        <p className="ft-lf__end-summary">{setsLine(sets.filter((s) => s.done), locale)}</p>
                      )}
                      <div className="ft-lf__end-actions">
                        {nextExerciseButton('ft-btn ft-btn--primary ft-lf__end-btn')}
                        <button type="button" className="ft-btn ft-btn--secondary ft-lf__end-btn" onClick={addSetHere}>
                          <FaIcon icon={uiIcons.add} />
                          {t('liveLayout.addSet')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <SetChips
              exercise={{ ...exercise, sets }}
              currentIndex={shown}
              bodyweight={bodyweight}
              onChange={live.replaceCurrent}
            />
          </div>
        </>
      )}

      {/* Only the main button is pinned to the bottom, so it hides as little of the card as possible. */}
      {name && shownSet && (
        <div className="ft-lf__actions">
          {!shownSet.done ? (
            <button type="button" className="ft-btn ft-btn--primary ft-lf__cta" onClick={validate}>
              <FaIcon icon={uiIcons.check} />
              {t('liveLayout.validate').replace('{n}', shown + 1)}
            </button>
          ) : setIndex >= 0 ? (
            <button type="button" className="ft-btn ft-btn--primary ft-lf__cta" onClick={() => go(setIndex)}>
              {t('liveLayout.backToSet').replace('{n}', setIndex + 1)}
            </button>
          ) : (
            nextExerciseButton('ft-btn ft-btn--primary ft-lf__cta')
          )}
        </div>
      )}
      <div className="ft-lf__next">
        {live.nextIndex != null && live.nextName ? (
          <>
            <span className="ft-lf__next-name">{t('liveLayout.next').replace('{name}', live.nextName)}</span>
            {shownSet && setIndex >= 0 && (
              <button type="button" className="ft-lf__link" onClick={live.goNext}>
                {t('liveLayout.skip')}
              </button>
            )}
          </>
        ) : (
          name &&
          shownSet && (
            <button type="button" className="ft-lf__link" onClick={() => setPicker('add')}>
              + {t('liveLayout.addExercise')}
            </button>
          )
        )}
      </div>

      <ExercisePicker
        open={picker != null}
        onClose={() => setPicker(null)}
        value={picker === 'name' ? exercise?.name ?? '' : ''}
        onPick={(picked) => {
          if (picker === 'name') live.pickName(picked)
          else live.addExercise(picked)
          setPicker(null)
        }}
      />
    </div>
  )
}
