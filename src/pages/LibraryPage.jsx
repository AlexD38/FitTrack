import { useMemo, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { SettingsButton } from '../components/SettingsMenu'
import { BodyMuscleMap } from '../components/BodyMuscleMap'
import { ExerciseMedia } from '../components/ExerciseMedia'
import { EmptyState } from '../components/EmptyState'
import {
  ExerciseLibraryFilters,
  ExerciseLibraryList,
  filterLibraryGroups,
  getLibraryGroups,
} from '../components/ExerciseLibraryList'
import { getFreeExerciseMedia } from '../lib/freeExerciseDb'
import { getMuscleColor } from '../lib/muscles'
import { muscleLabel } from '../lib/i18n'
import { useLocale } from '../contexts/LocaleContext'
import { useFitness } from '../contexts/FitnessContext'
import { ExerciseDetailSheet } from '../components/ExerciseDetailSheet'
import { FaIcon } from '../components/FaIcon'
import { exerciseHistory } from '../lib/coach'
import { exerciseLabel } from '../lib/exercises'
import { uiIcons } from '../lib/icons'

const LIBRARY_GROUPS = getLibraryGroups()

export function LibraryPage({ onOpenSettings }) {
  const { locale, t } = useLocale()
  const [muscleFilter, setMuscleFilter] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [query, setQuery] = useState('')
  const [detailName, setDetailName] = useState(null)
  const { sessions } = useFitness()

  const exercises = useMemo(
    () => filterLibraryGroups(LIBRARY_GROUPS, { locale, muscleFilter, query }),
    [locale, muscleFilter, query],
  )

  const selected = selectedId ? LIBRARY_GROUPS.find((g) => g.baseId === selectedId) : null
  const activeMuscles = muscleFilter ? [muscleFilter] : []

  // Variants of the selected movement you've already logged, with how many sessions.
  const practiced = useMemo(() => {
    if (!selected) return []
    return selected.variants
      .map((v) => {
        const name = exerciseLabel(v, locale)
        return { id: v.id, name, count: exerciseHistory(sessions, name).length }
      })
      .filter((v) => v.count > 0)
  }, [selected, sessions, locale])

  // Tapping an exercise unfolds its details right under it; tapping it again folds them back.
  const selectExercise = (group) => {
    if (selectedId === group.baseId) {
      setSelectedId(null)
      return
    }
    setSelectedId(group.baseId)
    // The panel above may fold at the same time, so bring the tapped row back into view.
    requestAnimationFrame(() => {
      const row = document.getElementById(`ft-lib-${group.baseId}`)
      if (row && row.getBoundingClientRect().top < 0) row.scrollIntoView({ block: 'start', behavior: 'smooth' })
    })
  }

  const renderDetails = (group) => (
    <div className="ft-library__details">
      <div className="ft-library__details-map">
        <BodyMuscleMap active={[group.muscle]} size="sm" />
        <p className="ft-library__selected-muscle" style={{ color: getMuscleColor(group.muscle) }}>
          {muscleLabel(locale, group.muscle)}
        </p>
      </div>
      {getFreeExerciseMedia(group.baseId) && <ExerciseMedia key={group.baseId} exerciseRef={group.baseId} />}
      {practiced.length > 0 && (
        <div className="ft-library__history">
          {practiced.map((v) => (
            <button
              key={v.id}
              type="button"
              className="ft-btn ft-btn--secondary ft-library__history-btn"
              onClick={() => setDetailName(v.name)}
            >
              <FaIcon icon={uiIcons.chart} />
              <span className="ft-library__history-name">{v.name}</span>
              <span className="ft-library__history-count">
                {v.count} {t('dashboard.sessionsShort')}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )

  return (
    <>
      <PageHeader title={t('library.title')} actions={<SettingsButton onClick={onOpenSettings} />} />

      <section className="ft-section ft-glass ft-glass--pad ft-library__map">
        <p className="ft-library__map-hint">
          {muscleFilter ? t('library.filterHint') : t('library.pickHint')}
        </p>
        <BodyMuscleMap active={activeMuscles} size="md" />
      </section>

      <div className="ft-field">
        <label className="ft-field__label" htmlFor="ft-library-search">
          {t('library.search')}
        </label>
        <input
          id="ft-library-search"
          className="ft-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('library.searchPlaceholder')}
          autoComplete="off"
        />
      </div>

      <ExerciseLibraryFilters
        muscleFilter={muscleFilter}
        onChange={(id) => {
          setMuscleFilter(id)
          setSelectedId(null)
        }}
      />

      <ExerciseLibraryList
        groups={exercises}
        selectedBaseId={selectedId}
        onSelectGroup={selectExercise}
        renderExpanded={renderDetails}
        emptyMessage={false}
      />

      {exercises.length === 0 && <EmptyState message={t('library.empty')} />}

      <ExerciseDetailSheet open={Boolean(detailName)} onClose={() => setDetailName(null)} name={detailName ?? ''} />
    </>
  )
}
