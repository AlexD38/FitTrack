import { useLocale } from '../../contexts/LocaleContext'
import { MUSCLE_GROUPS } from '../../lib/muscles'
import { muscleLabel } from '../../lib/i18n'

/** Every muscle group but cardio, clockwise from the top. */
const AXES = MUSCLE_GROUPS.filter((m) => m.id !== 'cardio')
const W = 330
const H = 240
const CX = W / 2
const CY = H / 2
const R = 86
const LABEL_R = R + 14
const RINGS = [0.25, 0.5, 0.75, 1]

function pointAt(i, r) {
  const angle = ((-90 + (i * 360) / AXES.length) * Math.PI) / 180
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)]
}

const polygon = (radii) => radii.map((r, i) => pointAt(i, r).map((n) => n.toFixed(1)).join(',')).join(' ')

/**
 * Spider chart of the sets per muscle: this week filled, last week dashed. The scale grows by
 * steps of 4 sets so a light week doesn't look like a full one.
 */
export function MuscleRadar({ current, previous }) {
  const { t, locale } = useLocale()
  const rows = AXES.map((m) => ({ ...m, now: current[m.id] ?? 0, before: previous[m.id] ?? 0 }))
  const top = Math.max(4, ...rows.map((r) => Math.max(r.now, r.before)))
  const max = Math.ceil(top / 4) * 4
  const scale = (v) => (R * v) / max
  const summary = rows.map((r) => `${muscleLabel(locale, r.id)} ${r.now} (${r.before})`).join(', ')

  return (
    <figure className="ft-radar">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${t('dashboard.balanceHint')} : ${summary}`}>
        {RINGS.map((k) => (
          <polygon key={k} className="ft-radar__ring" points={polygon(AXES.map(() => R * k))} />
        ))}
        {AXES.map((m, i) => {
          const [x, y] = pointAt(i, R)
          return <line key={m.id} className="ft-radar__spoke" x1={CX} y1={CY} x2={x} y2={y} />
        })}
        <polygon className="ft-radar__before" points={polygon(rows.map((r) => scale(r.before)))} />
        <polygon className="ft-radar__now" points={polygon(rows.map((r) => scale(r.now)))} />
        {rows.map((r, i) => {
          if (!r.now) return null
          const [x, y] = pointAt(i, scale(r.now))
          return <circle key={r.id} className="ft-radar__dot" cx={x} cy={y} r="3.5" style={{ fill: r.color }} />
        })}
        {rows.map((r, i) => {
          const [x, y] = pointAt(i, LABEL_R)
          const dx = x - CX
          return (
            <text
              key={r.id}
              x={x.toFixed(1)}
              y={y.toFixed(1)}
              textAnchor={Math.abs(dx) < 4 ? 'middle' : dx > 0 ? 'start' : 'end'}
              dominantBaseline="middle"
              className={`ft-radar__label${r.now ? '' : ' ft-radar__label--off'}`}
            >
              {muscleLabel(locale, r.id)}
            </text>
          )
        })}
      </svg>
      <figcaption className="ft-radar__legend">
        <span>
          <span className="ft-radar__key ft-radar__key--now" aria-hidden="true" />
          {t('dashboard.legendNow')}
        </span>
        <span>
          <span className="ft-radar__key ft-radar__key--before" aria-hidden="true" />
          {t('dashboard.legendBefore')}
        </span>
      </figcaption>
    </figure>
  )
}
