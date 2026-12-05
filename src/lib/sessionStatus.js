export const SESSION_STATUS = {
  PAST: 'past',
  ACTIVE: 'active',
  UPCOMING: 'upcoming',
}

/** Local calendar date as `yyyy-MM-dd` (toISOString would give the UTC date, off by one around midnight). */
export function localIsoDate(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function todayIsoDate() {
  return localIsoDate()
}

export function normalizeSessionStatus(status) {
  if (status === SESSION_STATUS.ACTIVE || status === SESSION_STATUS.UPCOMING) return status
  return SESSION_STATUS.PAST
}

/**
 * Resolve past / upcoming from the session date.
 * `#encours` is never auto-changed (only finish / explicit start).
 * Same calendar day: keeps `#avenir` if already scheduled, otherwise `#passée`.
 */
export function resolveSessionStatus(session) {
  const current = normalizeSessionStatus(session?.status)
  if (current === SESSION_STATUS.ACTIVE) return SESSION_STATUS.ACTIVE

  const today = todayIsoDate()
  const date = session?.date
  if (!date) return SESSION_STATUS.PAST
  if (date > today) return SESSION_STATUS.UPCOMING
  if (date < today) return SESSION_STATUS.PAST
  // date === today
  return current === SESSION_STATUS.UPCOMING ? SESSION_STATUS.UPCOMING : SESSION_STATUS.PAST
}

export function withSessionStatus(session) {
  if (!session) return session
  return { ...session, status: resolveSessionStatus(session) }
}

export function isPastSession(session) {
  return resolveSessionStatus(session) === SESSION_STATUS.PAST
}

export function isActiveSession(session) {
  return resolveSessionStatus(session) === SESSION_STATUS.ACTIVE
}

export function isUpcomingSession(session) {
  return resolveSessionStatus(session) === SESSION_STATUS.UPCOMING
}

export function pastSessionsOnly(sessions) {
  return (sessions ?? []).filter(isPastSession)
}

/** A session finished today is continued in place rather than copied. */
export function isReopenableToday(session) {
  return isPastSession(session) && session?.date === todayIsoDate()
}

/**
 * Live payload to continue a finished session: restores the unfinished plan
 * (or marks logged sets done) and shifts startedAt so elapsed time resumes where it stopped.
 */
export function reopenPayload(session) {
  const exercises = session.liveDraft?.length
    ? session.liveDraft
    : (session.exercises ?? []).map((ex) => ({
        ...ex,
        sets: (ex.sets ?? []).map((s) => ({ ...s, done: true })),
      }))
  const elapsedMs = (Number(session.durationSeconds) || 0) * 1000
  return {
    date: session.date,
    muscles: [...(session.muscles ?? [])],
    notes: session.notes ?? '',
    exercises,
    startedAt: new Date(Date.now() - elapsedMs).toISOString(),
    endedAt: null,
    durationSeconds: null,
    liveDraft: null,
    pausedAt: null,
  }
}

/**
 * What a session has really logged so far. An in-progress session holds prefilled targets,
 * so only its checked (✓) sets count; past sessions are returned as-is.
 */
export function loggedSessionView(session) {
  if (!isActiveSession(session)) return session
  const exercises = (session.exercises ?? [])
    .map((ex) => ({ ...ex, sets: (ex.sets ?? []).filter((set) => set.done) }))
    .filter((ex) => ex.sets.length > 0)
  return { ...session, exercises }
}

/**
 * Past + in-progress — for dashboard stats (excludes upcoming).
 * In-progress sessions only bring their checked sets, and count once at least one is checked.
 */
export function statsSessionsOnly(sessions) {
  return (sessions ?? [])
    .filter((s) => !isUpcomingSession(s))
    .map(loggedSessionView)
    .filter((s) => !isActiveSession(s) || s.exercises.length > 0)
}

export function findActiveSession(sessions) {
  return (sessions ?? []).find(isActiveSession) ?? null
}

/** active first, then upcoming (date asc), then past (date desc). */
export function sortSessionsByStatus(sessions) {
  const active = []
  const upcoming = []
  const past = []
  for (const s of sessions ?? []) {
    const status = resolveSessionStatus(s)
    if (status === SESSION_STATUS.ACTIVE) active.push(s)
    else if (status === SESSION_STATUS.UPCOMING) upcoming.push(s)
    else past.push(s)
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date))
  past.sort((a, b) => b.date.localeCompare(a.date))
  return [...active, ...upcoming, ...past]
}

export function statusTagKey(status) {
  return `journal.status.${normalizeSessionStatus(status)}`
}
