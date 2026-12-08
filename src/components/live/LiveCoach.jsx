import { useState } from 'react'
import { useLocale } from '../../contexts/LocaleContext'
import { NumberStepper } from '../NumberStepper'
import { ExercisePicker } from '../ExercisePicker'
import { FaIcon } from '../FaIcon'
import { uiIcons } from '../../lib/icons'
import { formatNumber } from '../../lib/format'
import { formatSetWeight, setsLine } from '../../lib/liveSession'
import { useLiveExercise } from './useLiveExercise'
import { SetChips } from './SetChips'

/** Four plain-word feelings instead of flames; each sets the RPE (and so the rest). */
const FEELINGS = [
  { id: 'feelEasy', rpe: 6 },
  { id: 'feelGood', rpe: 8 },
  { id: 'feelHard', rpe: 9 },
  { id: 'feelMax', rpe: 10 },
]

/**
 * Coach layout: the app says what to do now (exercise, set, load × reps and why),
 * one big round button logs it, and the next step is always in view.
 */
export function LiveCoach(props) {
  const { t, locale } = useLocale()
  const live = useLiveExercise(props)
  const [editing, setEditing] = useState(false)
  const [picker, setPicker] = useState(null)
  const { name, sets, setIndex, current, bodyweight, last, suggestion } = live
  const doneCount = sets.filter((s) => s.done).length
  const fmt = (w) => formatSetWeight(w, bodyweight, t, locale)

  const why = (() => {
    if (!suggestion || doneCount > 0 || !current) return null
    const matches = Number(current.weight) === suggestion.weight && Number(current.reps) === suggestion.reps
    return { text: t(`coach.${suggestion.kind}`), matches }
  })()

  const upNext = (() => {
    if (setIndex >= 0 && setIndex + 1 < sets.length) {
      const nextSet = t('liveLayout.nextSet').replace('{n}', setIndex + 2)
      return live.nextName ? `${nextSet} · ${t('liveLayout.thenExercise').replace('{name}', live.nextName)}` : nextSet
    }
    return live.nextName || null
  })()

  if (!name) {
    return (
      <div className="ft-lc ft-lc--empty">
        <button type="button" className="ft-btn ft-btn--primary ft-lc__wide" onClick={() => setPicker('name')}>
          <FaIcon icon={uiIcons.add} />
          {t('liveLayout.pickExercise')}
        </button>
        <ExercisePicker open={picker != null} onClose={() => setPicker(null)} value="" onPick={live.pickName} />
      </div>
    )
  }

  return (
    <div className="ft-lc">
      <div className="ft-lc__head">
        <p className="ft-lc__eyebrow">{current ? t('liveLayout.now') : t('liveLayout.exerciseDone')}</p>
        <h3 className="ft-lc__name">{name}</h3>
        {current && (
          <p className="ft-lc__set">{t('liveLayout.setOf').replace('{n}', setIndex + 1).replace('{total}', sets.length)}</p>
        )}
      </div>

      {/* Every set stays reachable: tap one to fix or delete it. */}
      <SetChips
        className="ft-lc__chips"
        exercise={{ ...live.exercise, sets }}
        currentIndex={setIndex}
        bodyweight={bodyweight}
        onChange={live.replaceCurrent}
        onAdd={live.addSet}
      />

      {current ? (
        <>
          <button
            type="button"
            className="ft-lc__target"
            onClick={() => setEditing((v) => !v)}
            aria-expanded={editing}
            aria-label={t('liveLayout.edit')}
          >
            <span className="ft-lc__big">
              {bodyweight && Number(current.weight) === 0 ? t('journal.bodyweight') : formatNumber(current.weight, locale)}
            </span>
            {!(bodyweight && Number(current.weight) === 0) && <span className="ft-lc__unit">{t('common.kg')}</span>}
            <span className="ft-lc__times">×</span>
            <span className="ft-lc__big">{current.reps}</span>
            <FaIcon icon={uiIcons.edit} className="ft-lc__edit-icon" />
          </button>

          {editing ? (
            <div className="ft-lc__editor">
              <NumberStepper
                value={current.weight}
                onChange={(v) => live.setField('weight', v)}
                step={2.5}
                min={0}
                max={500}
                ariaLabel={t('common.kg')}
              />
              <NumberStepper
                value={current.reps}
                onChange={(v) => live.setField('reps', v)}
                step={1}
                min={0}
                max={100}
                ariaLabel={t('common.reps')}
              />
            </div>
          ) : why ? (
            why.matches ? (
              <p className="ft-lc__why">{why.text}</p>
            ) : (
              <button type="button" className="ft-lc__why ft-lc__why--apply" onClick={live.applySuggestion}>
                {why.text} : {fmt(suggestion.weight)} × {suggestion.reps} · {t('liveLayout.apply')}
              </button>
            )
          ) : (
            last && <p className="ft-lc__why ft-lc__why--muted">{t('liveLayout.lastTime').replace('{sets}', setsLine(last.sets, locale))}</p>
          )}

          <div className="ft-lc__stage">
            <button type="button" className="ft-lc__done" onClick={() => live.completeSet()}>
              <svg viewBox="0 0 48 48" className="ft-lc__done-icon" aria-hidden="true">
                <path d="M11 25l9 9 17-19" />
              </svg>
              <span>{t('liveLayout.setDone')}</span>
            </button>
          </div>

          <div className="ft-lc__feel">
            <p className="ft-lc__feel-label">{t('liveLayout.feel')}</p>
            <div className="ft-lc__feel-row" role="radiogroup" aria-label={t('rpe.label')}>
              {FEELINGS.map((f) => {
                const on = Number(current.rpe) === f.rpe
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`ft-lc__feel-btn${on ? ' ft-lc__feel-btn--on' : ''}`}
                    onClick={() => live.setField('rpe', on ? 5 : f.rpe)}
                  >
                    {t(`liveLayout.${f.id}`)}
                  </button>
                )
              })}
            </div>
          </div>
        </>
      ) : (
        <div className="ft-lc__stage ft-lc__stage--done">
          <p className="ft-lc__summary">{setsLine(sets.filter((s) => s.done), locale)}</p>
          <div className="ft-lc__done-actions">
            <button type="button" className="ft-btn ft-btn--secondary" onClick={live.addSet}>
              <FaIcon icon={uiIcons.add} />
              {t('liveLayout.addSet')}
            </button>
            {live.nextIndex != null ? (
              <button type="button" className="ft-btn ft-btn--primary" onClick={live.goNext}>
                {t('liveLayout.nextExercise')}
              </button>
            ) : (
              <button type="button" className="ft-btn ft-btn--primary" onClick={() => setPicker('add')}>
                <FaIcon icon={uiIcons.add} />
                {t('liveLayout.addExercise')}
              </button>
            )}
          </div>
        </div>
      )}

      {current && (
        <div className="ft-lc__next">
          <div className="ft-lc__next-text">
            <p className="ft-lc__next-label">{t('liveLayout.upNext')}</p>
            <p className="ft-lc__next-value">{upNext ?? t('liveLayout.exerciseDone')}</p>
          </div>
          {live.nextIndex != null ? (
            <button type="button" className="ft-lc__pass" onClick={live.goNext}>
              {t('liveLayout.pass')}
            </button>
          ) : (
            <button type="button" className="ft-lc__pass" onClick={() => setPicker('add')} aria-label={t('liveLayout.addExercise')}>
              <FaIcon icon={uiIcons.add} />
            </button>
          )}
        </div>
      )}

      {doneCount > 0 && current && (
        <button type="button" className="ft-lc__undo" onClick={live.undoLastSet}>
          {t('liveLayout.undo')}
        </button>
      )}

      <ExercisePicker open={picker != null} onClose={() => setPicker(null)} value="" onPick={live.addExercise} />
    </div>
  )
}
