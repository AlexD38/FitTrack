import { useLocale } from '../contexts/LocaleContext'
import { RollingNumber } from './RollingNumber'
import { restForRpe } from '../lib/coach'

/** The five rated levels, from 4+ reps in reserve (6) to none left (10). */
export const RPE_LEVELS = [
  { rpe: 6, key: 'easy', color: '#4ecdc4' },
  { rpe: 7, key: 'moderate', color: '#a3d977' },
  { rpe: 8, key: 'hard', color: '#f5c451' },
  { rpe: 9, key: 'veryHard', color: '#ff9a5c' },
  { rpe: 10, key: 'max', color: '#ff6b6b' },
]

/** 5 is the untouched default: the set isn't rated (and keeps the base rest). */
export const RPE_UNRATED = 5

/** Dial arc: five segments of a half circle (viewBox 0 0 280 150, centre 140,140, radius 110). */
const ARC_PATHS = [
  'M 30.07 136.16 A 110 110 0 0 1 48.81 78.49',
  'M 53.32 72.28 A 110 110 0 0 1 102.38 36.63',
  'M 109.68 34.26 A 110 110 0 0 1 170.32 34.26',
  'M 177.62 36.63 A 110 110 0 0 1 226.68 72.28',
  'M 231.19 78.49 A 110 110 0 0 1 249.93 136.16',
]

const RING_R = 13
const RING_C = 2 * Math.PI * RING_R

function toRpe(value) {
  if (value === '' || value == null) return RPE_UNRATED
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(10, Math.max(1, Math.round(n))) : RPE_UNRATED
}

export function isRpeRated(value) {
  return toRpe(value) !== RPE_UNRATED
}

/** Older sets may hold 1–4: they read as "easy". */
function levelOf(n) {
  if (n === RPE_UNRATED) return null
  return RPE_LEVELS.find((l) => l.rpe === n) ?? (n < 6 ? RPE_LEVELS[0] : RPE_LEVELS[4])
}

/** How many of the five segments are lit (6 → 1 … 10 → 5). */
const litCount = (n) => Math.max(0, Math.min(5, n - RPE_UNRATED))

function wordFor(t, n) {
  const level = levelOf(n)
  return level ? t(`rpe.levels.${level.key}`) : t('rpe.unrated')
}

function reserveFor(t, n) {
  if (n === RPE_UNRATED) return t('rpe.pickHint')
  if (n >= 10) return t('rpe.reserve.none')
  if (n === 9) return t('rpe.reserve.one')
  if (n <= 6) return t('rpe.reserve.many')
  return t('rpe.reserve.n').replace('{n}', 10 - n)
}

function restLabel(t, n) {
  const { delta } = restForRpe(90, n)
  if (!delta) return t('rpe.restSame')
  return t('rpe.restDelta').replace('{delta}', `${delta > 0 ? '+' : '−'}${Math.abs(delta)} s`)
}

/** 6 to 10 as round buttons; tapping the chosen one again clears the rating. */
function RpeButtons({ value, onChange, ariaLabel, small = false }) {
  const { t } = useLocale()
  return (
    <div className={`ft-rpe-btns${small ? ' ft-rpe-btns--sm' : ''}`} role="radiogroup" aria-label={ariaLabel ?? t('rpe.label')}>
      {RPE_LEVELS.map((level) => {
        const on = value === level.rpe
        return (
          <button
            key={level.rpe}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`${t('rpe.label')} ${level.rpe}, ${t(`rpe.levels.${level.key}`)}`}
            className={`ft-rpe-btn${on ? ' ft-rpe-btn--on' : ''}`}
            style={{ '--rpe-color': level.color }}
            onClick={() => onChange(on ? RPE_UNRATED : level.rpe)}
          >
            {level.rpe}
          </button>
        )
      })}
    </div>
  )
}

/**
 * RPE as a dial: a half circle that fills with the effort, the number and its word in the
 * middle, 6–10 underneath, and what it means (reps in reserve, effect on the rest).
 * `compact` shrinks it to fit a card (Focus) under the weight and reps.
 */
export function RpeDial({ value, onChange, ariaLabel, compact = false }) {
  const { t } = useLocale()
  const n = toRpe(value)
  const rated = n !== RPE_UNRATED
  const lit = litCount(n)
  return (
    <div
      className={`ft-rpe-dial${compact ? ' ft-rpe-dial--compact' : ''}`}
      style={{ '--rpe-color': levelOf(n)?.color ?? 'var(--color-ink-muted)' }}
    >
      <div className="ft-rpe-dial__gauge">
        <svg className="ft-rpe-dial__arc" viewBox="0 0 280 150" aria-hidden="true">
          {ARC_PATHS.map((d, i) => (
            <path
              key={i}
              d={d}
              className={`ft-rpe-dial__seg${i < lit ? ' ft-rpe-dial__seg--on' : ''}`}
              style={{ '--seg-color': RPE_LEVELS[i].color, '--seg-delay': `${i * 45}ms` }}
            />
          ))}
        </svg>
        <div className="ft-rpe-dial__center" aria-live="polite">
          <span className="ft-rpe-dial__value">{rated ? <RollingNumber value={String(n)} /> : '–'}</span>
          <span className="ft-rpe-dial__word">{wordFor(t, n)}</span>
        </div>
      </div>
      <RpeButtons value={n} onChange={onChange} ariaLabel={ariaLabel} small={compact} />
      <p className="ft-rpe-dial__info">
        <span>{reserveFor(t, n)}</span>
        {rated && <span className="ft-rpe-dial__rest">{restLabel(t, n)}</span>}
      </p>
    </div>
  )
}

/** Read-only: the number inside a ring that fills with the effort. */
export function RpeRing({ value, small = false }) {
  const { t } = useLocale()
  const n = toRpe(value)
  const rated = n !== RPE_UNRATED
  const fill = (litCount(n) / 5) * RING_C
  return (
    <span
      className={`ft-rpe-ring${small ? ' ft-rpe-ring--sm' : ''}`}
      role="img"
      aria-label={rated ? `${t('rpe.label')} ${n}, ${wordFor(t, n)}` : `${t('rpe.label')} : ${t('rpe.unrated')}`}
      style={{ '--rpe-color': levelOf(n)?.color ?? 'transparent' }}
    >
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle className="ft-rpe-ring__track" cx="16" cy="16" r={RING_R} />
        {/* Always mounted so the fill animates; hidden at zero (a round cap would draw a dot). */}
        <circle
          className={`ft-rpe-ring__fill${fill > 0 ? '' : ' ft-rpe-ring__fill--empty'}`}
          cx="16"
          cy="16"
          r={RING_R}
          strokeDasharray={`${fill} ${RING_C}`}
          transform="rotate(-90 16 16)"
        />
      </svg>
      <span className="ft-rpe-ring__value">{rated ? n : '–'}</span>
    </span>
  )
}

/** Compact dial for tight rows (Focus, Notebook, set rows): the ring, then 6–10. */
export function RpePicker({ value, onChange, ariaLabel }) {
  const n = toRpe(value)
  return (
    <div className="ft-rpe-picker">
      <RpeRing value={n} />
      <RpeButtons value={n} onChange={onChange} ariaLabel={ariaLabel} small />
    </div>
  )
}
