import { useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { fr, enUS } from 'date-fns/locale'
import { BottomSheet } from './BottomSheet'
import { EmptyState } from './EmptyState'
import { NumberStepper } from './NumberStepper'
import { ExerciseProgressChart } from './charts/ExerciseProgressChart'
import { useFitness } from '../contexts/FitnessContext'
import { useLocale } from '../contexts/LocaleContext'
import { exerciseHistory, exerciseRecords } from '../lib/coach'
import { canonicalExerciseName, exerciseKey, isBodyweightExercise } from '../lib/exercises'
import { formatNumber } from '../lib/format'

const RECENT_LIMIT = 5

/** Goal stored under any spelling of the same exercise (FR/EN label, legacy name). */
export function findExerciseGoal(goals, name) {
  const key = exerciseKey(name)
  const hit = Object.entries(goals ?? {}).find(([goalName]) => exerciseKey(goalName) === key)
  return hit ? { name: hit[0], target: Number(hit[1]) || 0 } : null
}

/** Records, progression chart, recent sessions and strength goal for one exercise. */
export function ExerciseDetailSheet({ open, onClose, name }) {
  const { sessions, settings, setExerciseGoal } = useFitness()
  const { t, locale } = useLocale()
  const dateLocale = locale === 'fr' ? fr : enUS
  const [metric, setMetric] = useState('weight')
  const [goalDraft, setGoalDraft] = useState(null)

  const history = useMemo(() => (open ? exerciseHistory(sessions, name) : []), [open, sessions, name])
  const records = useMemo(() => exerciseRecords(history), [history])
  const bodyweight = isBodyweightExercise({ name, ...(typeof history[0]?.bodyweight === 'boolean' ? { bodyweight: history[0].bodyweight } : {}) })
  const goal = findExerciseGoal(settings.exerciseGoals, name)

  const num = (n) => formatNumber(n, locale)
  const kg = (n) =>
    bodyweight
      ? n > 0
        ? `${t('journal.bodyweight')} +${num(n)} ${t('common.kg')}`
        : t('journal.bodyweight')
      : `${num(n)} ${t('common.kg')}`
  const day = (iso) => (iso ? format(parseISO(iso), 'd MMM yyyy', { locale: dateLocale }) : '')

  const chartData = useMemo(() => {
    // One point per day (best of the day), oldest first.
    const byDate = new Map()
    for (const e of history) {
      const value = metric === 'e1rm' ? e.e1rm : e.topWeight
      if (value > 0) byDate.set(e.date, Math.max(byDate.get(e.date) ?? 0, value))
    }
    return [...byDate.entries()]
      .map(([date, weight]) => ({ date, weight }))
      .sort((a, b) => a.date.localeCompare(b.date))
  }, [history, metric])

  const bestWeight = records.weight?.value ?? 0
  const goalTarget = goal?.target ?? 0
  const goalPct = goalTarget ? Math.min(100, Math.round((bestWeight / goalTarget) * 100)) : 0
  const editingGoal = goalDraft != null

  const saveGoal = () => {
    // Replace any other spelling so the exercise keeps a single goal.
    if (goal && goal.name !== canonicalExerciseName(name)) setExerciseGoal(goal.name, null)
    setExerciseGoal(canonicalExerciseName(name), goalDraft)
    setGoalDraft(null)
  }

  const removeGoal = () => {
    if (goal) setExerciseGoal(goal.name, null)
    setGoalDraft(null)
  }

  const close = () => {
    setGoalDraft(null)
    onClose?.()
  }

  return (
    <BottomSheet open={open} onClose={close} title={name}>
      {history.length === 0 ? (
        <EmptyState message={t('exerciseDetail.empty')} />
      ) : (
        <div className="ft-exdetail">
          <div className="ft-exdetail__records">
            {records.weight && (
              <div className="ft-exdetail__record">
                <span className="ft-exdetail__record-label">{t('exerciseDetail.maxWeight')}</span>
                <span className="ft-exdetail__record-value">{kg(records.weight.value)}</span>
                <span className="ft-exdetail__record-meta">
                  × {records.weight.reps} · {day(records.weight.date)}
                </span>
              </div>
            )}
            {records.e1rm && !bodyweight && (
              <div className="ft-exdetail__record">
                <span className="ft-exdetail__record-label">{t('exerciseDetail.e1rm')}</span>
                <span className="ft-exdetail__record-value">{kg(records.e1rm.value)}</span>
                <span className="ft-exdetail__record-meta">
                  {num(records.e1rm.weight)} × {records.e1rm.reps} · {day(records.e1rm.date)}
                </span>
              </div>
            )}
            {records.reps && (
              <div className="ft-exdetail__record">
                <span className="ft-exdetail__record-label">{t('exerciseDetail.maxReps')}</span>
                <span className="ft-exdetail__record-value">
                  {records.reps.value} {t('common.reps')}
                </span>
                <span className="ft-exdetail__record-meta">{day(records.reps.date)}</span>
              </div>
            )}
            {records.volume && (
              <div className="ft-exdetail__record">
                <span className="ft-exdetail__record-label">{t('exerciseDetail.bestVolume')}</span>
                <span className="ft-exdetail__record-value">
                  {num(Math.round(records.volume.value))} {t('common.kg')}
                </span>
                <span className="ft-exdetail__record-meta">{day(records.volume.date)}</span>
              </div>
            )}
          </div>

          {chartData.length >= 2 && (
            <section className="ft-exdetail__section">
              <div className="ft-exdetail__tabs" role="tablist">
                {['weight', ...(bodyweight ? [] : ['e1rm'])].map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={metric === m}
                    className={`ft-chip${metric === m ? ' ft-chip--active' : ''}`}
                    onClick={() => setMetric(m)}
                  >
                    {t(m === 'e1rm' ? 'exerciseDetail.e1rm' : 'exerciseDetail.maxWeight')}
                  </button>
                ))}
              </div>
              <ExerciseProgressChart data={chartData} unit={t('common.kg')} />
            </section>
          )}

          {!bodyweight && (
            <section className="ft-exdetail__section">
              <h3 className="ft-exdetail__title">{t('exerciseDetail.goal')}</h3>
              {editingGoal ? (
                <div className="ft-exdetail__goal-edit">
                  <NumberStepper
                    value={goalDraft}
                    onChange={(v) => setGoalDraft(Number(v) || 0)}
                    step={2.5}
                    min={0}
                    max={500}
                    ariaLabel={t('exerciseDetail.goal')}
                  />
                  <div className="ft-exdetail__goal-actions">
                    {goal && (
                      <button type="button" className="ft-btn ft-btn--secondary" onClick={removeGoal}>
                        {t('common.delete')}
                      </button>
                    )}
                    <button type="button" className="ft-btn ft-btn--secondary" onClick={() => setGoalDraft(null)}>
                      {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      className="ft-btn ft-btn--primary"
                      onClick={saveGoal}
                      disabled={!(goalDraft > 0)}
                    >
                      {t('common.save')}
                    </button>
                  </div>
                </div>
              ) : goal ? (
                <button
                  type="button"
                  className="ft-force-goal ft-exdetail__goal"
                  onClick={() => setGoalDraft(goalTarget)}
                >
                  <div className="ft-force-goal__head">
                    <span>
                      {num(bestWeight)} / {num(goalTarget)} {t('common.kg')}
                    </span>
                    <span>{goalPct >= 100 ? t('exerciseDetail.goalReached') : `${goalPct} %`}</span>
                  </div>
                  <div className="ft-force-goal__bar">
                    <div className="ft-force-goal__fill" style={{ width: `${goalPct}%` }} />
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  className="ft-btn ft-btn--secondary ft-exdetail__goal-add"
                  onClick={() => setGoalDraft(Math.ceil((bestWeight + 5) / 2.5) * 2.5)}
                >
                  {t('exerciseDetail.setGoal')}
                </button>
              )}
            </section>
          )}

          <section className="ft-exdetail__section">
            <h3 className="ft-exdetail__title">{t('exerciseDetail.recent')}</h3>
            <ul className="ft-exdetail__recent">
              {history.slice(0, RECENT_LIMIT).map((e) => (
                <li key={`${e.sessionId}-${e.date}`} className="ft-exdetail__recent-item">
                  <span className="ft-exdetail__recent-date">{day(e.date)}</span>
                  <span className="ft-exdetail__recent-sets">
                    {e.sets
                      .map((s) => `${s.weight > 0 ? num(s.weight) : t('journal.bodyweight')} × ${s.reps}`)
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </BottomSheet>
  )
}
