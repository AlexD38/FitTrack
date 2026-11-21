import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale } from '../contexts/LocaleContext'
import { BodyMuscleMap } from './BodyMuscleMap'
import { SessionExercisesView } from './SessionExercisesView'
import { FaIcon } from './FaIcon'
import { uiIcons } from '../lib/icons'
import { lockBodyScroll, unlockBodyScroll } from '../lib/bodyScrollLock'

const DETAIL_MS = 10_000

/** Glanceable session detail modal — auto-dismisses after 10s unless the user engages. */
export function SessionDetailModal({
  open,
  session,
  onClose,
  onPatch,
  onPrimary,
  primaryLabel,
  onDelete,
}) {
  const { t } = useLocale()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const [shownAt, setShownAt] = useState(0)
  const [holdClose, setHoldClose] = useState(false)

  useEffect(() => {
    if (!open || !session) return
    setShownAt(Date.now())
    setHoldClose(false)
  }, [open, session?.id])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.()
    }
    document.addEventListener('keydown', onKey)
    lockBodyScroll()
    return () => {
      document.removeEventListener('keydown', onKey)
      unlockBodyScroll()
    }
  }, [open])

  useEffect(() => {
    if (!open || !shownAt || holdClose) return
    const id = window.setTimeout(() => onCloseRef.current?.(), DETAIL_MS)
    return () => window.clearTimeout(id)
  }, [open, shownAt, holdClose])

  if (!open || !session || typeof document === 'undefined') return null

  const hold = () => setHoldClose(true)

  return createPortal(
    <div className="ft-session-modal" role="presentation">
      <button
        type="button"
        className="ft-session-modal__backdrop"
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <div
        key={shownAt}
        className="ft-session-modal__card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ft-session-modal-title"
        style={{ '--session-detail-ms': `${DETAIL_MS}ms` }}
        onPointerDown={hold}
      >
        <div className="ft-session-modal__head">
          <h2 id="ft-session-modal-title" className="ft-session-modal__title">
            {t('journal.sessionDetail')}
          </h2>
          <button
            type="button"
            className="ft-session-modal__close"
            onClick={onClose}
            aria-label={t('common.close')}
          >
            <FaIcon icon={uiIcons.close} />
          </button>
        </div>

        <div className="ft-session-detail ft-session-detail--modal">
          <div className="ft-session-detail__hero">
            <div className="ft-session-detail__meta">
              <label className="ft-session-detail__date">
                <span className="ft-session-detail__label">{t('journal.date')}</span>
                <input
                  className="ft-input ft-session-detail__date-input"
                  type="date"
                  value={session.date}
                  onChange={(e) => onPatch({ date: e.target.value })}
                  onFocus={hold}
                />
              </label>
              <label className="ft-session-detail__notes">
                <span className="ft-session-detail__label">{t('journal.notes')}</span>
                <textarea
                  className="ft-input ft-session-detail__notes-input"
                  rows={2}
                  value={session.notes ?? ''}
                  onChange={(e) => onPatch({ notes: e.target.value })}
                  onFocus={hold}
                  placeholder={t('journal.notes')}
                />
              </label>
            </div>
            {(session.muscles?.length ?? 0) > 0 && (
              <BodyMuscleMap
                active={session.muscles}
                size="xs"
                className="ft-session-detail__map"
              />
            )}
          </div>

          <button type="button" className="ft-btn ft-btn--primary ft-session-detail__cta" onClick={onPrimary}>
            <FaIcon icon={uiIcons.play} className="ft-session-card__action-icon" />
            {primaryLabel}
          </button>

          <SessionExercisesView
            exercises={session.exercises}
            durationSeconds={session.durationSeconds}
            onExpand={hold}
          />

          <button
            type="button"
            className="ft-btn ft-btn--danger ft-session-detail__delete"
            onClick={onDelete}
          >
            <FaIcon icon={uiIcons.trash} className="ft-session-card__delete-icon" />
            {t('common.delete')}
          </button>
        </div>

        {!holdClose && <span className="ft-session-modal__timer" aria-hidden="true" />}
      </div>
    </div>,
    document.body,
  )
}
