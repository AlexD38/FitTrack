import { useLocale } from '../../contexts/LocaleContext'
import { BottomSheet } from '../BottomSheet'
import { NumberStepper } from '../NumberStepper'
import { RollingNumber } from '../RollingNumber'
import { RpeDial } from '../RpeDial'
import { FaIcon } from '../FaIcon'
import { uiIcons } from '../../lib/icons'
import { formatNumber } from '../../lib/format'
import { withSetDone, withSetField, withoutSet } from '../../lib/liveSession'

/**
 * Edit any set of an exercise after the fact, in every live layout: load, reps, RPE,
 * un-check it (unless `canUncheck` is off, as in Focus), or delete it. Changes apply as you go;
 * "OK" just closes.
 * Editing a set already done never drags the following sets along (it's a correction).
 */
/** Values roll their digits like a counter on every change (same as Focus). */
const renderRolling = (text) => <RollingNumber value={text} />

export function SetEditSheet({ exercise, index, onChange, onClose, bodyweight = false, canUncheck = true }) {
  const { t, locale } = useLocale()
  const sets = exercise?.sets ?? []
  const set = index != null ? sets[index] : null
  const open = Boolean(set)

  const update = (field, value) => onChange(withSetField(exercise, index, field, value, { follow: !set.done }))

  const remove = () => {
    onChange(withoutSet(exercise, index))
    onClose()
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={open ? `${t('liveLayout.set')} ${index + 1} · ${exercise.name?.trim() ?? ''}` : ''}
    >
      {open && (
        <div className="ft-set-edit">
          {set.done && <p className="ft-set-edit__status">{t('setEdit.doneHint')}</p>}
          <div className="ft-set-edit__field">
            <span className="ft-field__label">
              {bodyweight ? `${t('journal.bodyweight')} + ${t('common.kg')}` : t('common.kg')}
            </span>
            <NumberStepper
              size="lg"
              value={set.weight}
              onChange={(v) => update('weight', v)}
              step={2.5}
              min={0}
              max={500}
              ariaLabel={t('common.kg')}
              format={(v) => formatNumber(v, locale)}
              renderValue={renderRolling}
            />
          </div>
          <div className="ft-set-edit__field">
            <span className="ft-field__label">{t('common.reps')}</span>
            <NumberStepper
              size="lg"
              value={set.reps}
              onChange={(v) => update('reps', v)}
              step={1}
              min={0}
              max={100}
              ariaLabel={t('common.reps')}
              renderValue={renderRolling}
            />
          </div>
          <div className="ft-set-edit__field ft-set-edit__field--rpe">
            <span className="ft-field__label">{t('rpe.label')}</span>
            <RpeDial value={set.rpe} onChange={(v) => update('rpe', v)} />
          </div>

          <div className="ft-set-edit__actions">
            <button
              type="button"
              className="ft-btn ft-btn--secondary ft-set-edit__danger"
              onClick={remove}
              disabled={sets.length <= 1}
            >
              <FaIcon icon={uiIcons.trash} />
              {t('setEdit.delete')}
            </button>
            {canUncheck && set.done && (
              <button
                type="button"
                className="ft-btn ft-btn--secondary"
                onClick={() => onChange(withSetDone(exercise, index, false))}
              >
                <FaIcon icon={uiIcons.redo} />
                {t('setEdit.undo')}
              </button>
            )}
          </div>
          <button type="button" className="ft-btn ft-btn--primary ft-set-edit__ok" onClick={onClose}>
            {t('setEdit.ok')}
          </button>
        </div>
      )}
    </BottomSheet>
  )
}
