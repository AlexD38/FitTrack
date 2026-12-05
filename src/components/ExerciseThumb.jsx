import { useEffect, useMemo, useState } from 'react'
import { getMuscleColor } from '../lib/muscles'
import { getFreeExerciseMedia } from '../lib/freeExerciseDb'

const FLIP_MS = 1400

/** free-exercise-db photo flip when available, else muscle glyph. */
export function ExerciseThumb({ muscle, size = 'md', className = '', exerciseRef }) {
  const color = getMuscleColor(muscle)
  const glyph = GLYPHS[muscle] ?? GLYPHS.default
  const media = getFreeExerciseMedia(exerciseRef)
  const [failedUrls, setFailedUrls] = useState(() => new Set())
  const [imgIndex, setImgIndex] = useState(0)

  useEffect(() => {
    setImgIndex(0)
    setFailedUrls(new Set())
  }, [exerciseRef])

  const images = useMemo(
    () => (media?.images ?? []).filter((src) => !failedUrls.has(src)),
    [media, failedUrls],
  )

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

  if (images.length > 0) {
    return (
      <span
        className={`ft-ex-thumb ft-ex-thumb--photo ft-ex-thumb--${size}${className ? ` ${className}` : ''}`}
        style={{ '--ft-thumb': color }}
        aria-hidden="true"
      >
        {images.map((src, i) => (
          <img
            key={src}
            className={`ft-ex-thumb__photo${i === imgIndex ? ' ft-ex-thumb__photo--on' : ''}`}
            src={src}
            alt=""
            loading={i === 0 ? 'eager' : 'lazy'}
            decoding="async"
            onError={() => setFailedUrls((prev) => new Set(prev).add(src))}
          />
        ))}
      </span>
    )
  }

  return (
    <span
      className={`ft-ex-thumb ft-ex-thumb--${size}${className ? ` ${className}` : ''}`}
      style={{ '--ft-thumb': color }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 48 48" className="ft-ex-thumb__svg">
        <rect x="2" y="2" width="44" height="44" rx="12" className="ft-ex-thumb__bg" />
        {glyph}
      </svg>
    </span>
  )
}

const GLYPHS = {
  chest: (
    <g fill="currentColor">
      <ellipse cx="18" cy="24" rx="8" ry="10" opacity="0.9" />
      <ellipse cx="30" cy="24" rx="8" ry="10" opacity="0.9" />
    </g>
  ),
  back: (
    <g fill="currentColor">
      <path d="M24 10 L34 38 H28 L24 24 L20 38 H14 Z" opacity="0.95" />
    </g>
  ),
  shoulders: (
    <g fill="currentColor">
      <circle cx="14" cy="20" r="7" />
      <circle cx="34" cy="20" r="7" />
      <rect x="18" y="18" width="12" height="6" rx="3" opacity="0.7" />
    </g>
  ),
  biceps: (
    <g fill="currentColor">
      <path d="M16 34 V18 c0-6 5-10 10-8 3 1 5 4 5 8 v6 c2 1 3 3 3 5 v5 H16 Z" />
    </g>
  ),
  triceps: (
    <g fill="currentColor">
      <path d="M18 12 h8 c6 0 10 6 10 12 v12 H18 V12 Z" opacity="0.95" />
      <path d="M14 22 h6 v14 H14 Z" opacity="0.7" />
    </g>
  ),
  legs: (
    <g fill="currentColor">
      <rect x="14" y="10" width="8" height="28" rx="4" />
      <rect x="26" y="10" width="8" height="28" rx="4" />
    </g>
  ),
  quads: (
    <g fill="currentColor">
      <path d="M13 9 h10 l-1 20 c0 5-2 9-4 10 c-2-1-5-5-5-10 Z" />
      <path d="M25 9 h10 l0 20 c0 5-3 9-5 10 c-2-1-4-5-4-10 Z" />
    </g>
  ),
  hamstrings: (
    <g fill="currentColor">
      <rect x="14" y="8" width="8" height="22" rx="4" />
      <rect x="26" y="8" width="8" height="22" rx="4" />
      <rect x="15" y="32" width="6" height="8" rx="3" opacity="0.45" />
      <rect x="27" y="32" width="6" height="8" rx="3" opacity="0.45" />
    </g>
  ),
  calves: (
    <g fill="currentColor">
      <rect x="15" y="8" width="6" height="10" rx="3" opacity="0.45" />
      <rect x="27" y="8" width="6" height="10" rx="3" opacity="0.45" />
      <path d="M14 20 c0-2 8-2 8 0 c1 6 0 14-2 20 h-4 c-2-6-3-14-2-20 Z" />
      <path d="M26 20 c0-2 8-2 8 0 c1 6 0 14-2 20 h-4 c-2-6-3-14-2-20 Z" />
    </g>
  ),
  glutes: (
    <g fill="currentColor">
      <circle cx="18" cy="26" r="9" />
      <circle cx="30" cy="26" r="9" />
    </g>
  ),
  core: (
    <g fill="currentColor">
      <rect x="16" y="12" width="16" height="24" rx="5" />
      <rect x="19" y="18" width="10" height="2" rx="1" fill="var(--color-surface)" opacity="0.5" />
      <rect x="19" y="24" width="10" height="2" rx="1" fill="var(--color-surface)" opacity="0.5" />
      <rect x="19" y="30" width="10" height="2" rx="1" fill="var(--color-surface)" opacity="0.5" />
    </g>
  ),
  cardio: (
    <g fill="currentColor">
      <path
        d="M8 24 h8 l3-10 5 20 4-12 3 6 h9"
        stroke="currentColor"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  ),
  default: (
    <g fill="currentColor">
      <circle cx="24" cy="24" r="10" />
    </g>
  ),
}
