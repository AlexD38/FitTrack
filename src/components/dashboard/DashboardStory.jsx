import { format, parseISO } from 'date-fns'
import { useLocale } from '../../contexts/LocaleContext'
import { FaIcon } from '../FaIcon'
import { EmptyState } from '../EmptyState'
import { uiIcons } from '../../lib/icons'
import { muscleLabel } from '../../lib/i18n'
import { StartButton } from './DashParts'
import { countText, dateLocaleOf, dayLabel, liftAmount, liftDelta, liftText, signed } from './dashFormat'

/** The week in one sentence: the volume lifted, then how it compares with last week. */
function Hero({ data }) {
  const { t } = useLocale()
  const { nf, thisWeek, lastWeek, weekVolumePct, liveCounted } = data
  const kg = `${nf.format(Math.round(thisWeek.volume))} kg`
  const [before, after] = t('dashboard.heroLifted').split('{kg}')
  let sub = ''
  if (thisWeek.volume > 0 && weekVolumePct != null) {
    sub =
      weekVolumePct > 0
        ? t('dashboard.heroMore').replace('{n}', weekVolumePct)
        : weekVolumePct < 0
          ? t('dashboard.heroLess').replace('{n}', Math.abs(weekVolumePct))
          : t('dashboard.heroSame')
  } else if (thisWeek.volume === 0 && lastWeek.count > 0) {
    sub = t('dashboard.heroLastWeek')
      .replace('{kg}', `${nf.format(Math.round(lastWeek.volume))} kg`)
      .replace('{sessions}', countText(t, 'chipSessions', lastWeek.count))
  }
  if (liveCounted) sub = `${sub} ${t('dashboard.heroLive')}`.trim()

  return (
    <section className="ft-section ft-glass ft-glass--pad ft-story" aria-label={t('dashboard.thisWeek')}>
      <p className="ft-story__lead">
        {thisWeek.volume > 0 ? (
          <>
            {before}
            <strong className="ft-story__kg">{kg}</strong>
            {after}
          </>
        ) : (
          t('dashboard.heroEmpty')
        )}
      </p>
      {sub && <p className="ft-story__sub">{sub}</p>}
      {thisWeek.count > 0 && (
        <ul className="ft-story__chips">
          <li>{countText(t, 'chipSessions', thisWeek.count)}</li>
          {data.setsThisWeek > 0 && <li>{countText(t, 'chipSets', data.setsThisWeek)}</li>}
          {data.recordsThisWeek > 0 && <li>{countText(t, 'chipRecords', data.recordsThisWeek)}</li>}
        </ul>
      )}
    </section>
  )
}

/** What changed lately, newest kinds first: records, progress, muscles left aside, body weight. */
function feedEvents(data, { t, locale, onOpen, onGoWeight }) {
  const { nf, records, trends, stale, weight } = data
  const events = []
  for (const r of records.slice(0, 2)) {
    events.push({
      id: `record:${r.key}`,
      kind: 'record',
      icon: uiIcons.trophy,
      label: t('dashboard.kindRecord'),
      when: dayLabel(r.date, locale, t),
      title: `${r.name} · ${liftText(r, r.value, nf, t)}`,
      body: t('dashboard.recordBody').replace('{delta}', liftAmount(r, r.delta, nf, t)),
      onClick: () => onOpen(r.name),
    })
  }
  const shown = new Set(records.slice(0, 2).map((r) => r.name))
  const rising = trends.find((tr) => tr.delta > 0 && !shown.has(tr.name))
  if (rising) {
    events.push({
      id: `progress:${rising.key}`,
      kind: 'progress',
      icon: uiIcons.arrowUp,
      label: t('dashboard.kindProgress'),
      when: dayLabel(rising.lastDate, locale, t),
      title: `${rising.name} ${liftDelta(rising, rising.delta, nf, t)}`,
      body: t('dashboard.progressBody').replace('{n}', rising.series.length),
      onClick: () => onOpen(rising.name),
    })
  }
  for (const m of stale.slice(0, 2)) {
    events.push({
      id: `stale:${m.muscle}`,
      kind: 'stale',
      icon: uiIcons.warning,
      label: t('dashboard.kindStale'),
      when: '',
      title: t('dashboard.staleTitle').replace('{muscle}', muscleLabel(locale, m.muscle)).replace('{n}', m.daysAgo),
      body: t('dashboard.staleBody').replace('{date}', format(parseISO(m.date), 'd MMMM', { locale: dateLocaleOf(locale) })),
    })
  }
  if (weight.current != null) {
    events.push({
      id: 'weight',
      kind: 'weight',
      icon: uiIcons.weight,
      label: t('dashboard.kindWeight'),
      when: t('dashboard.days30Short'),
      title: `${nf.format(weight.current)} ${weight.unit}, ${signed(weight.change, nf)} ${weight.unit}`,
      body:
        weight.goal != null
          ? t('dashboard.goalLeft')
              .replace('{goal}', `${nf.format(weight.goal)} ${weight.unit}`)
              .replace('{left}', `${nf.format(weight.left)} ${weight.unit}`)
          : t('dashboard.weightBody'),
      onClick: onGoWeight,
    })
  }
  return events
}

/** "Story" layout: the week told in a sentence, then a feed of what moved. */
export function DashboardStory({ data, onOpen, onGoJournal, onGoWeight }) {
  const { t, locale } = useLocale()
  const events = feedEvents(data, { t, locale, onOpen, onGoWeight })
  return (
    <>
      <Hero data={data} />
      <StartButton active={Boolean(data.activeSession)} onGo={onGoJournal} />

      <section className="ft-feed" aria-labelledby="ft-feed-title">
        <div className="ft-feed__head">
          <h2 id="ft-feed-title" className="ft-feed__heading">
            {t('dashboard.feedTitle')}
          </h2>
          <button type="button" className="ft-feed__more" onClick={() => onGoJournal?.()}>
            {t('dashboard.feedHistory')}
          </button>
        </div>
        {events.length === 0 ? (
          <EmptyState message={t('dashboard.feedEmpty')} />
        ) : (
          <ol className={`ft-feed__list${events.length > 1 ? ' ft-feed__list--line' : ''}`}>
            {events.map((e) => {
              const body = (
                <>
                  <span className="ft-feed__kind">
                    {e.label}
                    {e.when && <span className="ft-feed__when">{e.when}</span>}
                  </span>
                  <span className="ft-feed__title">{e.title}</span>
                  <span className="ft-feed__body">{e.body}</span>
                </>
              )
              return (
                <li key={e.id} className={`ft-feed__item ft-feed__item--${e.kind}`}>
                  <span className="ft-feed__icon" aria-hidden="true">
                    <FaIcon icon={e.icon} />
                  </span>
                  {e.onClick ? (
                    <button type="button" className="ft-feed__card ft-feed__card--button" onClick={e.onClick}>
                      {body}
                    </button>
                  ) : (
                    <div className="ft-feed__card">{body}</div>
                  )}
                </li>
              )
            })}
          </ol>
        )}
      </section>
    </>
  )
}
