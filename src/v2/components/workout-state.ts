import type { WorkoutMutation, WorkoutSession } from '../data/workout'

type LoggedExercise = WorkoutSession['exercises'][number]

export function exerciseIsSettled(exercise: LoggedExercise) {
  return exercise.status === 'completed' || exercise.status === 'skipped'
}

/** The set to do now: the first one not logged yet. */
export function openSet(exercise: LoggedExercise) {
  return exercise.sets.find((set) => set.status === 'planned') ?? null
}

export function currentExercise(session: WorkoutSession) {
  return session.exercises.find((exercise) => !exerciseIsSettled(exercise)) ?? null
}

export function loggedSetCount(session: WorkoutSession) {
  return session.exercises.reduce((sum, exercise) => sum + exercise.sets.filter((set) => set.status === 'completed').length, 0)
}

export type PlannedDose =
  | { kind: 'reps'; reps: number }
  /** Held or done for a time: there is nothing to count. */
  | { kind: 'time' }

/** "8", "8-10" and "8/side" count from the first number; "4 min", "30s" and "۳۰ ثانیه" are held. */
export function plannedDose(reps: string): PlannedDose {
  const latin = reps.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  if (/\d\s*(s|sec|secs|seconds?|m|min|mins|minutes?)\b/i.test(latin) || /ثانیه|دقیقه/.test(latin)) return { kind: 'time' }
  const count = /\d+/.exec(latin)
  return count ? { kind: 'reps', reps: Number(count[0]) } : { kind: 'time' }
}

/** The sample account has no server, so its session changes here by the same rules. */
export function applyPreviewMutation(session: WorkoutSession, mutation: WorkoutMutation): WorkoutSession {
  const next = structuredClone(session)
  const exercise = 'exerciseKey' in mutation
    ? next.exercises.find((item) => item.exercise_key === mutation.exerciseKey)
    : undefined
  if (mutation.action === 'update_set' && exercise) {
    const set = exercise.sets.find((item) => item.set_number === mutation.setNumber)
    if (set) {
      set.status = mutation.values.completed ? 'completed' : 'planned'
      set.completed_at = mutation.values.completed ? new Date().toISOString() : null
      set.weight_kg = mutation.values.weight_kg ?? null
      set.reps = mutation.values.reps ?? null
      set.rpe = mutation.values.rpe ?? null
      set.rest_seconds = mutation.values.rest_seconds ?? null
      if (mutation.values.completed && exercise.status === 'planned') exercise.status = 'in_progress'
      if (!mutation.values.completed && exercise.status === 'completed') exercise.status = 'in_progress'
    }
  } else if (mutation.action === 'complete_exercise' && exercise) exercise.status = 'completed'
  else if (mutation.action === 'skip_exercise' && exercise) {
    exercise.status = 'skipped'; exercise.skip_reason = mutation.values.reason
    exercise.sets.forEach((set) => { if (set.status === 'planned') set.status = 'skipped' })
  } else if (mutation.action === 'substitute_exercise' && exercise) {
    exercise.status = 'in_progress'; exercise.substitute_name = mutation.values.name
    exercise.substitute_exercise_id = mutation.values.exercise_id ?? null
  } else if (mutation.action === 'exercise_notes' && exercise) exercise.notes = mutation.values.notes || null
  else if (mutation.action === 'session_notes') next.notes = mutation.values.notes || null
  else if (mutation.action === 'report_pain') {
    next.pain_reported = true; next.pain_area = mutation.values.area; next.pain_severity = mutation.values.severity
    if (mutation.values.severity >= 4) { next.status = 'stopped'; next.ended_at = new Date().toISOString(); next.stop_reason = 'pain_reported' }
  } else if (mutation.action === 'pause') next.status = 'paused'
  else if (mutation.action === 'resume') next.status = 'in_progress'
  else if (mutation.action === 'stop') {
    next.status = 'stopped'; next.ended_at = new Date().toISOString(); next.stop_reason = mutation.values.reason
  } else if (mutation.action === 'finish') { next.status = 'completed'; next.ended_at = new Date().toISOString() }
  return next
}
