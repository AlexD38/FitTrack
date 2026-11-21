import freeExerciseMap from '../data/freeExerciseMap.json'
import freeExerciseMedia from '../data/freeExerciseMedia.json'
import { findLibraryExercise } from './exercises'

/**
 * Resolve free-exercise-db media for a FitTrack library id, base id, or logged name.
 * Images are hosted on GitHub raw (Unlicense dataset); instructions ship in-app.
 */
export function getFreeExerciseMedia(ref) {
  if (!ref) return null

  let key = typeof ref === 'string' ? ref.trim() : ''
  if (!key && ref?.id) key = ref.id
  if (!key && ref?.baseId) key = ref.baseId
  if (!key && ref?.name) {
    const hit = findLibraryExercise(ref.name)
    key = hit?.id ?? ''
  }

  if (!key) return null

  const direct = freeExerciseMap[key]
  if (direct && freeExerciseMedia[direct]) return freeExerciseMedia[direct]

  const lib = findLibraryExercise(key)
  if (lib) {
    const byVariant = freeExerciseMap[lib.id]
    if (byVariant && freeExerciseMedia[byVariant]) return freeExerciseMedia[byVariant]
    const byBase = freeExerciseMap[lib.baseId]
    if (byBase && freeExerciseMedia[byBase]) return freeExerciseMedia[byBase]
  }

  // baseId without equipment suffix
  if (key.includes('--')) {
    const base = key.split('--')[0]
    const byBase = freeExerciseMap[base]
    if (byBase && freeExerciseMedia[byBase]) return freeExerciseMedia[byBase]
  }

  return null
}

export function freeExerciseImage(ref, index = 0) {
  const media = getFreeExerciseMedia(ref)
  const images = media?.images ?? []
  return images[index] ?? images[0] ?? null
}
