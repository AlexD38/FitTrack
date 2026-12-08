import { useState } from 'react'
import { useLocale } from '../contexts/LocaleContext'
import { formatSetSummary } from './ExerciseEditor'
import { isBodyweightExercise } from '../lib/exercises'
import { formatDuration } from '../lib/duration'
import { FaIcon } from './FaIcon'
import { uiIcons } from '../lib/icons'
import { RpeRing, isRpeRated } from './RpeDial'

/** Compact read-only exercise list — folded by default with count + duration. */
export function SessionExercisesView({ exercises, durationSeconds = 0, onExpand }) {
  const { t, locale } = useLocale()
  const [open, setOpen] = useState(false)
  const list = (exercises ?? []).filter((ex) => ex.name?.trim())
  const count = list.length

  if (!count && !(durationSeconds > 0)) return null

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev
      if (next) onExpand?.()
      return next
    })
  }

  const summaryParts = []
  if (count > 0) summaryParts.push(`${count} ${t('common.exercises')}`)
  if (durationSeconds > 0) summaryParts.push(formatDuration(durationSeconds))

  return (
    <div className={`ft-ex-summary${open ? ' ft-ex-summary--open' : ''}`}>
      <button
        type="button"
        className="ft-ex-summary__toggle"
        onClick={toggle}
        aria-expanded={open}
      >
        <span className="ft-ex-summary__toggle-text">
          {open ? t('journal.exercises') : summaryParts.join(' · ') || t('journal.exercises')}
        </span>
        <FaIcon
          icon={uiIcons.chevronDown}
          className={`ft-ex-summary__chevron${open ? ' ft-ex-summary__chevron--open' : ''}`}
        />
      </button>

      {open && count > 0 && (
        <ul className="ft-ex-summary__list">
          {list.map((ex, i) => {
            const sets = ex.sets?.length ? ex.sets : []
            const withReps = sets.filter((s) => s.reps !== '' && s.reps != null)
            const sample = withReps[withReps.length - 1] ?? sets[sets.length - 1]
            const bodyweight = isBodyweightExercise(ex)
            return (
              <li key={`${ex.name}-${i}`} className="ft-ex-summary__row">
                <div className="ft-ex-summary__main">
                  <span className="ft-ex-summary__name">{ex.name}</span>
                  <span className="ft-ex-summary__stats">
                    {formatSetSummary(sets, t, bodyweight, locale)}
                  </span>
                </div>
                {isRpeRated(sample?.rpe) && <RpeRing value={sample.rpe} small />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
