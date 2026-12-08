import { format } from 'date-fns'
import { useLocale } from '../../contexts/LocaleContext'
import { FaIcon } from '../FaIcon'
import { EmptyState } from '../EmptyState'
import { Sparkline } from '../charts/Sparkline'
import { uiIcons } from '../../lib/icons'
import { MuscleRadar } from './MuscleRadar'
import { dateLocaleOf, dayLabel, liftDelta, liftText, toneOf } from './dashFormat'

/** Signed change pill; `tone` is good / bad / neutral. */
export function Delta({ children, tone = 'neutral' }) {
  return <span className={`ft-delta ft-delta--${tone}`}>{children}</span>
}

export function SectionHead({ title, sub, aside }) {
  return (
    <div className="ft-dash-head">
      <div>
        <h2 className="ft-section__title">{title}</h2>
        {sub && <p className="ft-dash-head__sub">{sub}</p>}
      </div>
      {aside}
    </div>
  )
}

/** Start a workout, or get back to the one in progress. */
export function StartButton({ active, onGo }) {
  const { t } = useLocale()
  return (
    <button type="button" className="ft-quick__primary ft-dashboard-start" onClick={() => onGo?.(active ? 'resume' : undefined)}>
      <span className="ft-quick__primary-icon" aria-hidden="true">
        <FaIcon icon={uiIcons.play} />
      </span>
      <span className="ft-quick__primary-text">
        <span className="ft-quick__primary-title">{active ? t('dashboard.resumeWorkout') : t('dashboard.startWorkout')}</span>
        <span className="ft-quick__primary-meta">{active ? t('live.title') : t('templates.startHint')}</span>
      </span>
    </button>
  )
}

/** Monday to Sunday: done, in progress, planned or nothing; `small` drops the letters and checks. */
export function WeekDots({ days, small = false }) {
  const { t, locale } = useLocale()
  const dateLocale = dateLocaleOf(locale)
  const stateText = {
    done: t('dashboard.dayDone'),
    live: t('dashboard.dayLive'),
    planned: t('dashboard.dayPlanned'),
    rest: t('dashboard.dayRest'),
  }
  return (
    <ol className={`ft-week__days${small ? ' ft-week__days--sm' : ''}`}>
      {days.map((d) => (
        <li key={d.iso} className={`ft-week__day ft-week__day--${d.state}${d.today ? ' ft-week__day--today' : ''}`}>
          {!small && (
            <span className="ft-week__letter" aria-hidden="true">
              {format(d.date, 'EEEEE', { locale: dateLocale })}
            </span>
          )}
          <span className="ft-week__dot" aria-hidden="true">
            {!small && d.state === 'done' && <FaIcon icon={uiIcons.check} />}
          </span>
          <span className="ft-sr-only">{`${format(d.date, 'EEEE', { locale: dateLocale })} : ${stateText[d.state]}`}</span>
        </li>
      ))}
    </ol>
  )
}

/** The week against the sessions goal: the days, a progress bar, and the streak or what's left. */
export function WeekStrip({ data }) {
  const { t } = useLocale()
  const { days, goal, streak, thisWeek, liveCounted } = data
  const count = thisWeek.count
  const done = count - (liveCounted ? 1 : 0)
  const doneWidth = Math.min(100, (done / goal) * 100)
  const liveWidth = liveCounted ? Math.min(100 - doneWidth, 100 / goal) : 0
  const left = goal - count
  const note =
    streak >= 2
      ? t('dashboard.goalStreak').replace('{n}', streak)
      : left <= 0
        ? t('dashboard.goalReached')
        : left === 1
          ? t('dashboard.sessionsLeftOne')
          : t('dashboard.sessionsLeft').replace('{n}', left)
  return (
    <section className="ft-section ft-glass ft-glass--pad ft-week" aria-label={t('dashboard.thisWeek')}>
      <div className="ft-week__head">
        <h2 className="ft-section__title">
          {(count === 1 ? t('dashboard.weekGoalOne') : t('dashboard.weekGoal')).replace('{n}', count).replace('{goal}', goal)}
        </h2>
        {liveCounted && <span className="ft-week__sub">{t('dashboard.liveIncluded')}</span>}
      </div>
      <WeekDots days={days} />
      <div className="ft-week__bar" aria-hidden="true">
        <span className="ft-week__bar-done" style={{ width: `${doneWidth}%` }} />
        {liveWidth > 0 && <span className="ft-week__bar-live" style={{ width: `${liveWidth}%` }} />}
      </div>
      <p className="ft-week__note">
        {streak >= 2 && <FaIcon icon={uiIcons.rpe} className="ft-week__flame" />}
        {note}
      </p>
    </section>
  )
}

/** One figure in a card: label, value (+ unit), then a change pill or a caption. Tappable with `onClick`. */
export function StatTile({ label, value, unit, delta, caption, onClick, className = '' }) {
  const body = (
    <>
      <span className="ft-tile__label">{label}</span>
      <span className="ft-tile__value">
        {value}
        {unit && <span className="ft-tile__unit">{unit}</span>}
      </span>
      {(delta || caption) && (
        <span className="ft-tile__caption">
          {delta}
          {caption}
        </span>
      )}
    </>
  )
  const cls = `ft-tile${onClick ? ' ft-tile--button' : ''}${className ? ` ${className}` : ''}`
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/** Weekly volume as plain bars, the current week highlighted. */
export function MiniBars({ weeks }) {
  const max = Math.max(1, ...weeks.map((w) => w.volume))
  return (
    <div className="ft-minibars" aria-hidden="true">
      {weeks.map((w, i) => (
        <span
          key={w.key}
          className={`ft-minibars__bar${i === weeks.length - 1 ? ' ft-minibars__bar--now' : ''}`}
          style={{ height: `${(w.volume / max) * 100}%` }}
        />
      ))}
    </div>
  )
}

/** Latest records; a tap opens the exercise. */
export function RecordList({ records, nf, onOpen, limit = 3 }) {
  const { t, locale } = useLocale()
  if (!records.length) return <p className="ft-dash-empty">{t('dashboard.noRecords')}</p>
  return (
    <ul className="ft-records">
      {records.slice(0, limit).map((r) => (
        <li key={r.key}>
          <button type="button" className="ft-records__row" onClick={() => onOpen(r.name)} aria-haspopup="dialog">
            <span className="ft-records__icon" aria-hidden="true">
              <FaIcon icon={uiIcons.trophy} />
            </span>
            <span className="ft-records__text">
              <span className="ft-records__name">{r.name}</span>
              <span className="ft-records__meta">
                {liftText(r, r.value, nf, t)} · {dayLabel(r.date, locale, t)}
              </span>
            </span>
            <Delta tone="good">{liftDelta(r, r.delta, nf, t)}</Delta>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Main exercises with their best-set line; a tap opens the exercise. */
export function TrendList({ trends, nf, onOpen, limit = 5 }) {
  const { t } = useLocale()
  if (!trends.length) return <EmptyState message={t('dashboard.noExercises')} />
  return (
    <ul className="ft-trend-list">
      {trends.slice(0, limit).map((trend) => (
        <li key={trend.key} className="ft-trend">
          <button type="button" className="ft-trend__row" onClick={() => onOpen(trend.name)} aria-haspopup="dialog">
            <span className="ft-trend__text">
              <span className="ft-trend__name">{trend.name}</span>
              <span className="ft-trend__meta">
                {liftText(trend, trend.current, nf, t)} · {trend.series.length} {t('dashboard.sessionsShort')}
              </span>
            </span>
            <Sparkline
              className="ft-trend__spark"
              values={trend.series.map((p) => p.value)}
              color={trend.delta < 0 ? 'var(--color-negative)' : 'var(--color-positive)'}
            />
            <Delta tone={toneOf(trend.delta)}>{liftDelta(trend, trend.delta, nf, t)}</Delta>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Sets per muscle as a spider chart, in its own card. */
export function RadarSection({ muscleSets, className = '' }) {
  const { t } = useLocale()
  const { current, previous } = muscleSets
  const hasSets = [...Object.values(current), ...Object.values(previous)].some((n) => n > 0)
  return (
    <section className={`ft-section ft-glass ft-glass--pad${className ? ` ${className}` : ''}`}>
      <SectionHead title={t('dashboard.balance')} sub={t('dashboard.balanceHint')} />
      {hasSets ? <MuscleRadar current={current} previous={previous} /> : <EmptyState message={t('dashboard.noMuscleSets')} />}
    </section>
  )
}

/** Strength goals: best lift so far against the target. */
export function ForceGoals({ goals, nf, onOpen }) {
  const { t } = useLocale()
  if (!goals.length) return null
  return (
    <section className="ft-section ft-glass ft-glass--pad">
      <div className="ft-section__head">
        <h2 className="ft-section__title">{t('dashboard.forceGoals')}</h2>
      </div>
      {goals.map((g) => (
        <button key={g.name} type="button" className="ft-force-goal ft-force-goal--button" onClick={() => onOpen(g.name)}>
          <div className="ft-force-goal__head">
            <span>{g.name}</span>
            <span>
              {nf.format(g.max)} / {nf.format(g.target)} kg
            </span>
          </div>
          <div className="ft-force-goal__bar">
            <div className="ft-force-goal__fill" style={{ width: `${g.pct}%` }} />
          </div>
        </button>
      ))}
    </section>
  )
}

const RING_R = 30
const RING_C = 2 * Math.PI * RING_R

/** A percentage in a ring (strength goal tile). */
export function GoalRing({ pct }) {
  return (
    <span className="ft-goal-ring">
      <svg viewBox="0 0 72 72" aria-hidden="true">
        <circle className="ft-goal-ring__track" cx="36" cy="36" r={RING_R} />
        <circle
          className="ft-goal-ring__fill"
          cx="36"
          cy="36"
          r={RING_R}
          strokeDasharray={`${(pct / 100) * RING_C} ${RING_C}`}
          transform="rotate(-90 36 36)"
        />
      </svg>
      <span className="ft-goal-ring__value">{pct} %</span>
    </span>
  )
}
