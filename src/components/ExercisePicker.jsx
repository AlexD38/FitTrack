import { useEffect, useMemo, useState } from 'react'
import {
  exerciseLabel,
  findLibraryExercise,
} from '../lib/exercises'
import { useLocale } from '../contexts/LocaleContext'
import { useFitness } from '../contexts/FitnessContext'
import { getAllExerciseNames, getRecentExerciseNames } from '../lib/stats'
import { BottomSheet } from './BottomSheet'
import { EquipmentChoice } from './EquipmentChoice'
import {
  ExerciseLibraryFilters,
  ExerciseLibraryList,
  filterLibraryGroups,
  getLibraryGroups,
  libraryGroupLabel,
} from './ExerciseLibraryList'

const LIBRARY_GROUPS = getLibraryGroups()

/** Same Exos catalogue as the library tab; equipment choice kept for multi-variant moves. */
export function ExercisePicker({ open, onClose, value, onPick }) {
  const { locale, t } = useLocale()
  const { sessions } = useFitness()
  const [muscleFilter, setMuscleFilter] = useState(null)
  const [query, setQuery] = useState('')
  const [choosing, setChoosing] = useState(null)
  const [listMode, setListMode] = useState('library') // library | recent | custom

  const history = useMemo(() => getAllExerciseNames(sessions), [sessions])
  const recent = useMemo(() => getRecentExerciseNames(sessions, 5), [sessions])
  const selected = findLibraryExercise(value)
  const selectedId = selected?.id ?? null
  const selectedBaseId = selected?.baseId ?? null

  const customNames = useMemo(
    () => history.filter((n) => n && !findLibraryExercise(n)),
    [history],
  )

  const q = query.trim().toLowerCase()
  const matchesQuery = (text) => !q || text.toLowerCase().includes(q)

  const visibleGroups = useMemo(() => {
    if (listMode === 'recent' || listMode === 'custom') return []
    return filterLibraryGroups(LIBRARY_GROUPS, {
      locale,
      muscleFilter: listMode === 'library' ? muscleFilter : null,
      query,
    })
  }, [locale, muscleFilter, query, listMode])

  const visibleCustom =
    listMode === 'custom' || (listMode === 'library' && muscleFilter == null)
      ? customNames.filter(matchesQuery)
      : []

  useEffect(() => {
    if (!open) {
      setMuscleFilter(null)
      setQuery('')
      setListMode('library')
      setChoosing(null)
    }
  }, [open])

  const pick = (name) => {
    onPick(name)
    onClose()
  }

  const pickGroup = (group) => {
    if (group.variants.length === 1) pick(exerciseLabel(group.variants[0], locale))
    else setChoosing(group)
  }

  const showRecentBlock =
    (listMode === 'library' && muscleFilter == null && !q && recent.length > 0) ||
    listMode === 'recent'

  const extraFilters = (
    <>
      {recent.length > 0 && (
        <button
          type="button"
          className={`ft-chip${listMode === 'recent' ? ' ft-chip--active' : ''}`}
          onClick={() => {
            setListMode('recent')
            setMuscleFilter(null)
          }}
        >
          {t('journal.recentExercises')}
        </button>
      )}
      {customNames.length > 0 && (
        <button
          type="button"
          className={`ft-chip${listMode === 'custom' ? ' ft-chip--active' : ''}`}
          onClick={() => {
            setListMode('custom')
            setMuscleFilter(null)
          }}
        >
          ★
        </button>
      )}
    </>
  )

  return (
    <>
      <BottomSheet open={open} onClose={onClose} title={t('dashboard.selectExercise')}>
        <input
          className="ft-input ft-exercise-picker__search"
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            if (listMode !== 'library') setListMode('library')
          }}
          placeholder={t('library.searchPlaceholder')}
          autoComplete="off"
          aria-label={t('library.search')}
        />

        <ExerciseLibraryFilters
          muscleFilter={listMode === 'library' ? muscleFilter : null}
          allActive={listMode === 'library' && muscleFilter == null}
          onChange={(id) => {
            setListMode('library')
            setMuscleFilter(id)
          }}
          extras={extraFilters}
        />

        <div className="ft-exercise-picker__scroll">
          {showRecentBlock && (
            <div className="ft-exercise-picker__recent">
              <p className="ft-exercise-picker__section-title">{t('journal.recentExercises')}</p>
              <div className="ft-exercise-picker__recent-chips">
                {recent.map((name) => (
                  <button
                    key={`recent-${name}`}
                    type="button"
                    className={`ft-chip ft-exercise-picker__recent-chip${value === name ? ' ft-chip--active' : ''}`}
                    onClick={() => pick(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {visibleCustom.length > 0 && (listMode === 'custom' || listMode === 'library') && (
            <ul className="ft-exercise-picker__list" role="listbox">
              {visibleCustom.map((name) => (
                <li key={`custom-${name}`}>
                  <button
                    type="button"
                    className={`ft-exercise-picker__item${value === name ? ' ft-exercise-picker__item--selected' : ''}`}
                    onClick={() => pick(name)}
                    role="option"
                    aria-selected={value === name}
                  >
                    <span>{name}</span>
                    <span className="ft-autocomplete__badge">★</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {listMode === 'library' && (
            <>
              {visibleGroups.length > 0 && muscleFilter == null && !q && (
                <p className="ft-exercise-picker__section-title">{t('library.title')}</p>
              )}
              <ExerciseLibraryList
                groups={visibleGroups}
                selectedBaseId={selectedBaseId}
                selectedVariantId={selectedId}
                onSelectGroup={pickGroup}
              />
            </>
          )}

          {listMode === 'recent' && recent.length === 0 && (
            <p className="ft-exercise-picker__empty">{t('library.empty')}</p>
          )}
          {listMode === 'custom' && visibleCustom.length === 0 && (
            <p className="ft-exercise-picker__empty">{t('library.empty')}</p>
          )}
        </div>
      </BottomSheet>

      {choosing && (
        <EquipmentChoice
          key={choosing.baseId}
          title={libraryGroupLabel(choosing, locale)}
          variants={choosing.variants}
          onPick={(variant) => {
            setChoosing(null)
            pick(exerciseLabel(variant, locale))
          }}
          onCancel={() => setChoosing(null)}
        />
      )}
    </>
  )
}
