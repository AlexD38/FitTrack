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
  libraryGroupLabel,
} from '../components/ExerciseLibraryList'
import { getFreeExerciseMedia } from '../lib/freeExerciseDb'
import { getMuscleColor } from '../lib/muscles'
import { muscleLabel } from '../lib/i18n'
import { useLocale } from '../contexts/LocaleContext'

const LIBRARY_GROUPS = getLibraryGroups()

export function LibraryPage({ onOpenSettings }) {
  const { locale, t } = useLocale()
  const [muscleFilter, setMuscleFilter] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [query, setQuery] = useState('')

  const exercises = useMemo(
    () => filterLibraryGroups(LIBRARY_GROUPS, { locale, muscleFilter, query }),
    [locale, muscleFilter, query],
  )

  const selected = selectedId ? LIBRARY_GROUPS.find((g) => g.baseId === selectedId) : null
  const activeMuscles = selected
    ? [selected.muscle]
    : muscleFilter
      ? [muscleFilter]
      : []

  const selectExercise = (group) => {
    setSelectedId(group.baseId)
    setMuscleFilter(group.muscle)
  }

  return (
    <>
      <PageHeader title={t('library.title')} actions={<SettingsButton onClick={onOpenSettings} />} />

      <section className="ft-section ft-glass ft-glass--pad ft-library__map">
        <p className="ft-library__map-hint">
          {selected
            ? `${libraryGroupLabel(selected, locale)} → ${muscleLabel(locale, selected.muscle)}`
            : muscleFilter
              ? t('library.filterHint')
              : t('library.pickHint')}
        </p>
        <BodyMuscleMap active={activeMuscles} size="md" />
        {selected && (
          <p className="ft-library__selected-muscle" style={{ color: getMuscleColor(selected.muscle) }}>
            {muscleLabel(locale, selected.muscle)}
          </p>
        )}
        {selected && getFreeExerciseMedia(selected.baseId) && (
          <ExerciseMedia key={selected.baseId} exerciseRef={selected.baseId} />
        )}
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
        emptyMessage={false}
      />

      {exercises.length === 0 && <EmptyState message={t('library.empty')} />}
    </>
  )
}
