/**
 * Refresh slim media JSON from free-exercise-db using the existing FitTrack map.
 * Usage: node scripts/build-free-exercise-db.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const SOURCE =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json'
const IMAGE_BASE =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'

const res = await fetch(SOURCE)
if (!res.ok) throw new Error(`Failed to fetch free-exercise-db: ${res.status}`)
const full = await res.json()
const byId = Object.fromEntries(full.map((x) => [x.id, x]))

const mapPath = join(root, 'src/data/freeExerciseMap.json')
const mediaPath = join(root, 'src/data/freeExerciseMedia.json')
const existingMap = JSON.parse(readFileSync(mapPath, 'utf8'))

const slim = {}
for (const fid of new Set(Object.values(existingMap))) {
  const ex = byId[fid]
  if (!ex) {
    console.warn('missing id in upstream dataset:', fid)
    continue
  }
  slim[fid] = {
    id: fid,
    name: ex.name,
    equipment: ex.equipment,
    primaryMuscles: ex.primaryMuscles ?? [],
    secondaryMuscles: ex.secondaryMuscles ?? [],
    instructions: ex.instructions ?? [],
    level: ex.level,
    images: (ex.images ?? []).map((i) => IMAGE_BASE + i),
  }
}

mkdirSync(join(root, 'src/data'), { recursive: true })
writeFileSync(mediaPath, `${JSON.stringify(slim, null, 2)}\n`)
console.log(`Updated ${mediaPath} (${Object.keys(slim).length} exercises)`)
