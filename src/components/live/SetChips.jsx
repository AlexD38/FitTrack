import { useState } from 'react'
import { useLocale } from '../../contexts/LocaleContext'
import { FaIcon } from '../FaIcon'
import { uiIcons } from '../../lib/icons'
import { formatNumber } from '../../lib/format'
import { SetEditSheet } from './SetEditSheet'

/**
 * The sets of one exercise as pills (done ones show load × reps). Tapping any pill opens
 * the set editor to fix or delete it; "+" adds a set.
 */
export function SetChips({ exercise, currentIndex, bodyweight, onChange, onAdd, className = '' }) {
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
        {onAdd && (
          <button type="button" className="ft-lf__chip ft-lf__chip--add" onClick={onAdd} aria-label={t('liveLayout.addSet')}>
            <FaIcon icon={uiIcons.add} />
          </button>
        )}
      </div>
      <SetEditSheet
        exercise={exercise}
        index={editing != null && editing < sets.length ? editing : null}
        bodyweight={bodyweight}
        onChange={onChange}
        onClose={() => setEditing(null)}
      />
    </>
  )
}
