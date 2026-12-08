import { equipmentLabel, exerciseLabel, groupedLibrary } from '../lib/exercises'
import { MUSCLE_GROUPS, getMuscleColor } from '../lib/muscles'
import { muscleLabel } from '../lib/i18n'
import { useLocale } from '../contexts/LocaleContext'
import { ExerciseThumb } from './ExerciseThumb'

const LIBRARY_GROUPS = groupedLibrary()

export function libraryGroupLabel(group, locale) {
  return locale === 'en' ? group.baseEn : group.baseFr
}

export function libraryEquipmentList(group, locale) {
  const labels = group.variants
    .map((v) => v.equipment)
    .filter(Boolean)
    .map((e) => equipmentLabel(e, locale))
  return labels.map((l) => l.charAt(0).toUpperCase() + l.slice(1)).join(' · ')
}

/** Same catalogue as Exos — base movements with equipment variants. */
export function getLibraryGroups() {
  return LIBRARY_GROUPS
}

/**
 * Muscle filter chips shared by Exos + exercise picker.
 * `allActive` defaults to muscleFilter == null; picker can override when Recent/★ is selected.
 */
export function ExerciseLibraryFilters({
  muscleFilter,
  onChange,
  extras = null,
  allActive = undefined,
}) {
  const { locale, t } = useLocale()
  const showAllActive = allActive !== undefined ? allActive : muscleFilter == null
  return (
    <div className="ft-library__filters" role="tablist" aria-label={t('journal.muscles')}>
      <button
        type="button"
        className={`ft-chip${showAllActive ? ' ft-chip--active' : ''}`}
        onClick={() => onChange(null)}
      >
        {t('common.all')}
      </button>
      {extras}
      {MUSCLE_GROUPS.map((m) => (
        <button
          key={m.id}
          type="button"
          className={`ft-chip${muscleFilter === m.id ? ' ft-chip--active' : ''}`}
          onClick={() => onChange(m.id)}
          style={muscleFilter === m.id ? { borderColor: m.color, color: m.color } : undefined}
        >
          {muscleLabel(locale, m.id)}
        </button>
      ))}
    </div>
  )
}

/**
 * Canonical exercise list UI (Exos + live/journal picker).
 * `onSelectGroup(group)` — caller decides browse vs pick + equipment modal.
 */
export function ExerciseLibraryList({
  groups,
  selectedBaseId = null,
  selectedVariantId = null,
  onSelectGroup,
  emptyMessage,
  renderExpanded = null,
}) {
  const { locale, t } = useLocale()
  const list = groups ?? []

  if (list.length === 0) {
    if (emptyMessage === false) return null
    return <p className="ft-library__empty">{emptyMessage ?? t('library.empty')}</p>
  }

  return (
    <ul className="ft-library__list">
      {list.map((ex) => {
        const name = libraryGroupLabel(ex, locale)
        const equipment = libraryEquipmentList(ex, locale)
        const active =
          selectedBaseId === ex.baseId ||
          ex.variants.some((v) => v.id === selectedVariantId)
        const expanded = active && renderExpanded ? renderExpanded(ex) : null
        return (
          <li key={ex.baseId} id={`ft-lib-${ex.baseId}`} className={expanded ? 'ft-library__entry--open' : undefined}>
            <button
              type="button"
              className={`ft-library__item${active ? ' ft-library__item--active' : ''}`}
              onClick={() => onSelectGroup(ex)}
              aria-expanded={renderExpanded ? Boolean(expanded) : undefined}
            >
              <ExerciseThumb muscle={ex.muscle} size="md" exerciseRef={ex.baseId} />
              <span className="ft-library__item-text">
                <span className="ft-library__item-name">{name}</span>
                <span
                  className="ft-library__item-muscle"
                  style={{ color: getMuscleColor(ex.muscle) }}
                >
                  {muscleLabel(locale, ex.muscle)}
                </span>
                {equipment && <span className="ft-library__item-equip">{equipment}</span>}
              </span>
            </button>
            {expanded && (
              <div className="ft-library__unfold">
                <div className="ft-library__unfold-inner">{expanded}</div>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Filter + sort the shared catalogue (search + muscle). */
export function filterLibraryGroups(groups, { locale, muscleFilter, query }) {
  const collator = new Intl.Collator(locale === 'en' ? 'en' : 'fr', { sensitivity: 'base' })
  const q = (query ?? '').trim().toLowerCase()
  return groups
    .filter((g) => {
      if (muscleFilter && g.muscle !== muscleFilter) return false
      if (!q) return true
      return (
        libraryGroupLabel(g, locale).toLowerCase().includes(q) ||
        g.variants.some((v) => exerciseLabel(v, locale).toLowerCase().includes(q))
      )
    })
    .sort((a, b) => collator.compare(libraryGroupLabel(a, locale), libraryGroupLabel(b, locale)))
}
