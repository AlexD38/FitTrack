import { useEffect, useMemo, useState } from 'react'
import { useLocale } from '../contexts/LocaleContext'
import { getFreeExerciseMedia } from '../lib/freeExerciseDb'

const FLIP_MS = 1400

/** free-exercise-db photo flip (1↔2) + form cues. */
export function ExerciseMedia({ exerciseRef, compact = false }) {
  const { t } = useLocale()
  const media = getFreeExerciseMedia(exerciseRef)
  const [imgIndex, setImgIndex] = useState(0)
  const [failedUrls, setFailedUrls] = useState(() => new Set())

  useEffect(() => {
    setImgIndex(0)
    setFailedUrls(new Set())
  }, [exerciseRef])

  const images = useMemo(
    () => (media?.images ?? []).filter((src) => !failedUrls.has(src)),
    [media, failedUrls],
  )
  const steps = media?.instructions ?? []

  useEffect(() => {
    if (images.length < 2) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const id = window.setInterval(() => {
      setImgIndex((i) => (i + 1) % images.length)
    }, FLIP_MS)
    return () => window.clearInterval(id)
  }, [images.length, exerciseRef])

  useEffect(() => {
    if (images.length === 0) return
    if (imgIndex >= images.length) setImgIndex(0)
  }, [images.length, imgIndex])

  if (!media) return null

  return (
    <div className={`ft-ex-media${compact ? ' ft-ex-media--compact' : ''}`}>
      {images.length > 0 && (
        <div className="ft-ex-media__photos">
          {images.map((src, i) => (
            <img
              key={src}
              className={`ft-ex-media__img${i === imgIndex ? ' ft-ex-media__img--on' : ''}`}
              src={src}
              alt={i === imgIndex ? media.name : ''}
              loading={i === 0 ? 'eager' : 'lazy'}
              decoding="async"
              aria-hidden={i !== imgIndex}
              onError={() => setFailedUrls((prev) => new Set(prev).add(src))}
            />
          ))}
          {images.length > 1 && (
            <div className="ft-ex-media__dots" aria-hidden="true">
              {images.map((_, i) => (
                <span
                  key={i}
                  className={`ft-ex-media__dot${i === imgIndex ? ' ft-ex-media__dot--on' : ''}`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {steps.length > 0 && (
        <div className="ft-ex-media__steps">
          <p className="ft-ex-media__steps-title">{t('library.formCues')}</p>
          <ol className="ft-ex-media__list">
            {(compact ? steps.slice(0, 3) : steps).map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          {compact && steps.length > 3 && (
            <p className="ft-ex-media__more">
              {t('library.formCuesMore').replace('{n}', String(steps.length - 3))}
            </p>
          )}
        </div>
      )}

      <p className="ft-ex-media__credit">{t('library.mediaCredit')}</p>
    </div>
  )
}
