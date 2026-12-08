import { useState } from 'react'
import { useLocale } from '../../contexts/LocaleContext'
import { NumberStepper } from '../NumberStepper'
import { RpeFlames } from '../RpeGauge'
import { ExercisePicker } from '../ExercisePicker'
import { FaIcon } from '../FaIcon'
import { uiIcons } from '../../lib/icons'
import { muscleLabel } from '../../lib/i18n'
import { getMuscleColor } from '../../lib/muscles'
import { formatNumber } from '../../lib/format'
import { formatSetWeight, hasPending } from '../../lib/liveSession'
import { useLiveExercise } from './useLiveExercise'

const WEIGHT_STEP = 2.5

/** "40 × 10 / 40 × 10 / 40 × 9" from a record's sets. */
export function setsLine(sets, locale) {
  return (sets ?? []).map((s) => `${formatNumber(s.weight, locale)} × ${s.reps}`).join(' · ')
}

/**
 * Focus layout: one set at a time, big weight and reps, one big button to log it.
 * The exercise strip on top jumps between exercises.
 */
export function LiveFocus(props) {
  const { t, locale } = useLocale()
  const live = useLiveExercise(props)
  const [picker, setPicker] = useState(null)
  const { list, index, exercise, name, sets, setIndex, current, bodyweight, muscle, last, best, suggestion } = live
  const doneCount = sets.filter((s) => s.done).length
  const fmt = (w) => formatSetWeight(w, bodyweight, t, locale)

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
            <p className="ft-lf__eyebrow" style={muscle ? { color: getMuscleColor(muscle) } : undefined}>
              {muscle ? `${muscleLabel(locale, muscle)} · ` : ''}
              {t('liveLayout.exerciseOf').replace('{n}', index + 1).replace('{total}', list.length)}
            </p>
            <h3 className="ft-lf__name">{name}</h3>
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

          <div className="ft-lf__card">
            {current ? (
              <>
                <div className="ft-lf__card-head">
                  <p className="ft-lf__set-label">
                    {t('liveLayout.setOf').replace('{n}', setIndex + 1).replace('{total}', sets.length)}
                  </p>
                  {suggestion && doneCount === 0 && (
                    <button type="button" className="ft-lf__target" onClick={live.applySuggestion}>
                      {t('liveLayout.target').replace('{value}', `${fmt(suggestion.weight)} × ${suggestion.reps}`)}
                    </button>
                  )}
                </div>
                <NumberStepper
                  size="xl"
                  className="ft-lf__stepper"
                  value={current.weight}
                  onChange={(v) => live.setField('weight', v)}
                  step={WEIGHT_STEP}
                  min={0}
                  max={500}
                  ariaLabel={bodyweight ? `${t('journal.bodyweight')} + ${t('common.kg')}` : t('common.kg')}
                  format={(n) => (bodyweight && n === 0 ? t('journal.bodyweight') : formatNumber(n, locale))}
                />
                <p className="ft-lf__unit">{bodyweight ? `${t('journal.bodyweight')} + ${t('common.kg')}` : t('common.kg')}</p>
                <NumberStepper
                  size="xl"
                  className="ft-lf__stepper"
                  value={current.reps}
                  onChange={(v) => live.setField('reps', v)}
                  step={1}
                  min={0}
                  max={100}
                  ariaLabel={t('common.reps')}
                />
                <p className="ft-lf__unit">{t('common.reps')}</p>
                <div className="ft-lf__rpe">
                  <RpeFlames value={current.rpe} onChange={(v) => live.setField('rpe', v)} />
                </div>
              </>
            ) : (
              <p className="ft-lf__all-done">
                <FaIcon icon={uiIcons.check} /> {t('liveLayout.allDone')}
              </p>
            )}
            <div className="ft-lf__chips">
              {sets.map((s, i) => (
                <span
                  key={i}
                  className={`ft-lf__chip${s.done ? ' ft-lf__chip--done' : ''}${i === setIndex ? ' ft-lf__chip--now' : ''}`}
                >
                  {i + 1}
                  {s.done && ` · ${formatNumber(s.weight, locale)}×${s.reps}`}
                </span>
              ))}
              <button type="button" className="ft-lf__chip ft-lf__chip--add" onClick={live.addSet} aria-label={t('liveLayout.addSet')}>
                <FaIcon icon={uiIcons.add} />
              </button>
            </div>
            {doneCount > 0 && (
              <button type="button" className="ft-lf__undo" onClick={live.undoLastSet}>
                <FaIcon icon={uiIcons.redo} /> {t('liveLayout.undo')}
              </button>
            )}
          </div>
        </>
      )}

      <div className="ft-lf__actions">
        {name && current ? (
          <button type="button" className="ft-btn ft-btn--primary ft-lf__cta" onClick={live.completeSet}>
            <FaIcon icon={uiIcons.check} />
            {t('liveLayout.validate').replace('{n}', setIndex + 1)}
          </button>
        ) : name && live.nextIndex != null ? (
          <button type="button" className="ft-btn ft-btn--primary ft-lf__cta" onClick={live.goNext}>
            {t('liveLayout.nextExercise')}
          </button>
        ) : name ? (
          <button type="button" className="ft-btn ft-btn--primary ft-lf__cta" onClick={() => setPicker('add')}>
            <FaIcon icon={uiIcons.add} />
            {t('liveLayout.addExercise')}
          </button>
        ) : null}
        <div className="ft-lf__next">
          {live.nextIndex != null && live.nextName ? (
            <>
              <span className="ft-lf__next-name">
                {t('liveLayout.next').replace('{name}', live.nextName)}
              </span>
              {current && (
                <button type="button" className="ft-lf__link" onClick={live.goNext}>
                  {t('liveLayout.skip')}
                </button>
              )}
            </>
          ) : (
            name && (
              <button type="button" className="ft-lf__link" onClick={() => setPicker('add')}>
                + {t('liveLayout.addExercise')}
              </button>
            )
          )}
        </div>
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
