import { useLocale } from '../../contexts/LocaleContext'
import { EmptyState } from '../EmptyState'
import { VolumeChart } from '../charts/VolumeChart'
import { Delta, ForceGoals, RadarSection, RecordList, SectionHead, StartButton, StatTile, WeekStrip } from './DashParts'
import { signed, toneOf } from './dashFormat'

/** "Week" layout: the days and the sessions goal first, then the numbers, the volume and the balance. */
export function DashboardWeek({ data, onOpen, onGoJournal, onGoWeight }) {
  const { t } = useLocale()
  const { nf, thisWeek, weekVolumePct, volumeTrend, weeks, weight } = data
  return (
    <>
      <WeekStrip data={data} />
      <StartButton active={Boolean(data.activeSession)} onGo={onGoJournal} />

      <div className="ft-tiles" role="group" aria-label={t('dashboard.thisWeek')}>
        <StatTile
          label={t('dashboard.weekVolume')}
          value={nf.format(Math.round(thisWeek.volume))}
          unit="kg"
          delta={weekVolumePct != null && <Delta tone={toneOf(weekVolumePct)}>{`${signed(weekVolumePct, nf)} %`}</Delta>}
        />
        <StatTile label={t('dashboard.records')} value={data.records.length} caption={t('dashboard.last30Days')} />
        <StatTile
          label={t('dashboard.kindWeight')}
          value={weight.current == null ? '–' : nf.format(weight.current)}
          unit={weight.current == null ? null : weight.unit}
          delta={
            weight.current != null && (
              <Delta tone={weight.tone}>{`${signed(weight.change, nf)} · ${t('dashboard.days30Short')}`}</Delta>
            )
          }
          onClick={onGoWeight}
        />
      </div>

      <section className="ft-section ft-glass ft-glass--pad">
        <SectionHead
          title={t('dashboard.volumeTrend')}
          sub={t('dashboard.last12Weeks')}
          aside={
            volumeTrend != null && (
              <Delta tone={toneOf(volumeTrend)}>
                {signed(volumeTrend, nf)} % · {t('dashboard.fourWeeks')}
              </Delta>
            )
          }
        />
        {weeks.some((w) => w.volume > 0) ? <VolumeChart data={weeks} /> : <EmptyState message={t('dashboard.noVolume')} />}
      </section>

      <RadarSection muscleSets={data.muscleSets} />

      <section className="ft-section ft-glass ft-glass--pad">
        <SectionHead title={t('dashboard.lastRecords')} sub={t('dashboard.last30Days')} />
        <RecordList records={data.records} nf={nf} onOpen={onOpen} />
      </section>

      <ForceGoals goals={data.forceGoals} nf={nf} onOpen={onOpen} />
    </>
  )
}
