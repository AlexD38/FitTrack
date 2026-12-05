export const MUSCLE_GROUPS = [
  { id: 'chest', color: '#ff6b6b' },
  { id: 'back', color: '#4ecdc4' },
  { id: 'shoulders', color: '#ffd93d' },
  { id: 'biceps', color: '#6bcb77' },
  { id: 'triceps', color: '#4d96ff' },
  { id: 'quads', color: '#c084fc' },
  { id: 'hamstrings', color: '#818cf8' },
  { id: 'calves', color: '#a3e635' },
  { id: 'glutes', color: '#f472b6' },
  { id: 'core', color: '#fb923c' },
  { id: 'cardio', color: '#38bdf8' },
]

/** "Legs" was one group before quads / hamstrings / calves were split out. */
export const LEGACY_LEGS = 'legs'
export const LEG_GROUPS = ['quads', 'hamstrings', 'calves']

/** Muscle ids with the legacy `legs` id expanded to the three leg groups. */
export function expandMuscleIds(ids) {
  const out = []
  for (const id of ids ?? []) {
    for (const next of id === LEGACY_LEGS ? LEG_GROUPS : [id]) {
      if (!out.includes(next)) out.push(next)
    }
  }
  return out
}

export function getMuscleColor(id) {
  if (id === LEGACY_LEGS) return '#c084fc'
  return MUSCLE_GROUPS.find((m) => m.id === id)?.color ?? '#888'
}
