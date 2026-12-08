import { useState } from 'react'
import { useLocale } from '../../contexts/LocaleContext'
import { formatNumber } from '../../lib/format'
import { SetEditSheet } from './SetEditSheet'

/**
 * The sets of one exercise as pills (done ones show load × reps). Tapping any pill opens
 * the set editor to fix or delete it. New sets come from swiping past the last one.
 */
export function SetChips({ exercise, currentIndex, bodyweight, onChange, className = '' }) {
  const { t, locale } = useLocale()
  const [editing, setEditing] = useState(null)
  const sets = exercise?.sets ?? []

  return (
    <>
      <div className={`ft-lf__chips${className ? ` ${className}` : ''}`}>
        {sets.map((s, i) => (
          <button
            key={i}
            type="button"
            className={`ft-lf__chip${s.done ? ' ft-lf__chip--done' : ''}${i === currentIndex ? ' ft-lf__chip--now' : ''}`}
            onClick={() => setEditing(i)}
            aria-label={t('setEdit.open').replace('{n}', i + 1)}
          >
            {i + 1}
            {s.done && ` · ${formatNumber(s.weight, locale)}×${s.reps}`}
          </button>
        ))}
      </div>
      <SetEditSheet
        exercise={exercise}
        index={editing != null && editing < sets.length ? editing : null}
        bodyweight={bodyweight}
        onChange={onChange}
        onClose={() => setEditing(null)}
        canUncheck={false}
      />
    </>
  )
}
