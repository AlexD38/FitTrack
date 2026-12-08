import { useLocale } from '../../contexts/LocaleContext'
import { FaIcon } from '../FaIcon'
import { Sparkline } from '../charts/Sparkline'
import { uiIcons } from '../../lib/icons'
import { Delta, GoalRing, MiniBars, RadarSection, StartButton, TrendList, WeekDots } from './DashParts'
import { liftText, signed, toneOf } from './dashFormat'

/** "Bento" layout: every figure in a tile of its own size, to take it all in at a glance. */
export function DashboardBento({ data, onOpen, onGoJournal, onGoWeight }) {
  const { t } = useLocale()
  const { nf, thisWeek, weekVolumePct, weeks, weight, records, forceGoals } = data
  const latest = records[0]
  const goal = forceGoals[0]
  return (
    <>
      <StartButton active={Boolean(data.activeSession)} onGo={onGoJournal} />

      <div className="ft-bento">
        <section className="ft-bento__tile ft-bento__tile--wide" aria-label={t('dashboard.volumeWeek')}>
          <div className="ft-bento__top">
            <div>
              <p className="ft-tile__label">{t('dashboard.volumeWeek')}</p>
              <p className="ft-bento__value">
                {nf.format(Math.round(thisWeek.volume))}
                <span className="ft-tile__unit">kg</span>
              </p>
            </div>
            {weekVolumePct != null && (
              <Delta tone={toneOf(weekVolumePct)}>{`${signed(weekVolumePct, nf)} % ${t('dashboard.vsLastWeek')}`}</Delta>
            )}
          </div>
          <MiniBars weeks={weeks} />
        </section>

        <section className="ft-bento__tile" aria-label={t('dashboard.sessionsWeek')}>
          <p className="ft-tile__label">{t('dashboard.sessionsWeek')}</p>
          <p className="ft-bento__value">
            {thisWeek.count}
            <span className="ft-tile__unit">/ {data.goal}</span>
          </p>
          <WeekDots days={data.days} small />
        </section>

        <section className="ft-bento__tile ft-bento__tile--records" aria-label={t('dashboard.records')}>
          <p className="ft-tile__label ft-bento__label-row">
            {t('dashboard.records')}
            <FaIcon icon={uiIcons.trophy} />
          </p>
          <p className="ft-bento__value">{records.length}</p>
          <p className="ft-bento__caption">
            {latest ? `${latest.name} · ${liftText(latest, latest.value, nf, t)}` : t('dashboard.last30Days')}
          </p>
        </section>

        <RadarSection muscleSets={data.muscleSets} className="ft-bento__tile ft-bento__tile--wide" />

        <button
          type="button"
          className={`ft-bento__tile ft-bento__tile--button${goal ? '' : ' ft-bento__tile--wide'}`}
          onClick={onGoWeight}
        >
          <span className="ft-tile__label">{t('dashboard.kindWeight')}</span>
          <span className="ft-bento__value ft-bento__value--sm">
            {weight.current == null ? '–' : nf.format(weight.current)}
            {weight.current != null && <span className="ft-tile__unit">{weight.unit}</span>}
          </span>
          {weight.series.length >= 2 && (
            <Sparkline
              className="ft-bento__spark"
              values={weight.series.map((p) => p.weight)}
              color={
                weight.tone === 'good'
                  ? 'var(--color-positive)'
                  : weight.tone === 'bad'
                    ? 'var(--color-negative)'
                    : 'var(--color-accent-2)'
              }
            />
          )}
          {weight.current != null ? (
            <Delta tone={weight.tone}>{`${signed(weight.change, nf)} ${weight.unit} · ${t('dashboard.days30Short')}`}</Delta>
          ) : (
            <span className="ft-bento__caption">{t('dashboard.noWeight')}</span>
          )}
        </button>

        {goal && (
          <button type="button" className="ft-bento__tile ft-bento__tile--button ft-bento__tile--center" onClick={() => onOpen(goal.name)}>
            <span className="ft-tile__label">{t('dashboard.goal')}</span>
            <GoalRing pct={goal.pct} />
            <span className="ft-bento__caption">
              {goal.name} {nf.format(goal.max)} / {nf.format(goal.target)} kg
            </span>
          </button>
        )}

        <section className="ft-bento__tile ft-bento__tile--wide" aria-label={t('dashboard.progress90')}>
          <p className="ft-tile__label">{t('dashboard.progress90')}</p>
          <TrendList trends={data.trends} nf={nf} onOpen={onOpen} limit={3} />
        </section>
      </div>
    </>
  )
}
