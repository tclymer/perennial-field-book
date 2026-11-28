/**
 * Crew time (DESIGN.md §3.11): an estimate is how long a job takes and how many people it
 * takes, and its size is the product, in person-minutes. Logged hours are person-hours too
 * (`hoursOf`), so an estimate and the time it really took compare directly.
 */
import type { FarmMeta, FarmState, Task } from '@/model/types'
import { live } from '@/events/reduce'
import { workDaysOf } from './plan'

export const DEFAULT_DAY_HOURS = 8

/** Hours in the farm's working day, which turns "2 days" into hours. */
export function dayHoursOf(farm: FarmMeta | null | undefined): number {
  return farm?.dayHours && farm.dayHours > 0 ? farm.dayHours : DEFAULT_DAY_HOURS
}

/** Person-minutes: the duration times the crew, or nothing when there is no estimate. */
export function sizeOf(task: Pick<Task, 'estimatedMinutes' | 'crew'>): number | undefined {
  if (!task.estimatedMinutes) return undefined
  return task.estimatedMinutes * Math.max(1, task.crew ?? 1)
}

export interface ProjectSize {
  /** Person-minutes for the whole project, steps done and open, when anything is sized. */
  total?: number
  /** Person-minutes still to do. */
  left?: number
  /** Open steps with no estimate, which count as nothing until they have one. */
  unsized: number
  /** True when the size comes from the steps rather than the project's own rough estimate. */
  fromSteps: boolean
}

/**
 * A project's size is its steps' sizes once any step has an estimate, and its own rough
 * estimate until then, so it can be sized before it is broken down.
 */
export function projectSize(state: FarmState, project: Task): ProjectSize {
  const steps = live.tasks(state).filter((t) => t.projectId === project.id)
  const sized = steps.filter((t) => sizeOf(t) !== undefined)
  if (sized.length === 0) {
    const own = sizeOf(project)
    return {
      total: own,
      left: own === undefined ? undefined : project.done ? 0 : own,
      unsized: 0,
      fromSteps: false,
    }
  }
  const sum = (ts: Task[]) => ts.reduce((n, t) => n + (sizeOf(t) ?? 0), 0)
  const open = steps.filter((t) => !t.done)
  return {
    total: sum(steps),
    left: sum(open),
    unsized: open.filter((t) => sizeOf(t) === undefined).length,
    fromSteps: true,
  }
}

const half = (n: number) => Math.round(n * 2) / 2
const withHalf = (n: number) => {
  const whole = Math.floor(n)
  if (n === whole) return String(whole)
  return whole === 0 ? '½' : `${whole}½`
}

/**
 * A duration as said aloud: "30 min", "4 h", "1½ h", "1 day", "2½ days". Days are working
 * days, used from a full day up when the time comes to a whole or half day.
 */
export function formatDuration(minutes: number, dayHours: number): string {
  const day = dayHours * 60
  if (minutes >= day && Number.isInteger((minutes / day) * 2)) {
    const d = minutes / day
    return `${withHalf(d)} ${d === 1 ? 'day' : 'days'}`
  }
  if (minutes < 60) return `${Math.round(minutes)} min`
  const h = minutes / 60
  return Number.isInteger(h * 2) ? `${withHalf(h)} h` : `${h.toFixed(1)} h`
}

/** A size, rounded as an estimate should be: "~6 h" under a working day, "~3½ days" above. */
export function formatSize(minutes: number, dayHours: number): string {
  if (minutes <= 0) return '0 h'
  if (minutes < 60) return `~${Math.round(minutes)} min`
  const h = minutes / 60
  if (h < dayHours) return `~${withHalf(Math.max(0.5, half(h)))} h`
  const d = Math.max(1, half(h / dayHours))
  return `~${withHalf(d)} ${d === 1 ? 'day' : 'days'}`
}

/** "2 people · 4 h", or just "30 min" for one person. */
export function describeEstimate(
  task: Pick<Task, 'estimatedMinutes' | 'crew'>,
  dayHours: number,
): string | undefined {
  if (!task.estimatedMinutes) return undefined
  const d = formatDuration(task.estimatedMinutes, dayHours)
  const crew = Math.max(1, task.crew ?? 1)
  return crew > 1 ? `${crew} people · ${d}` : d
}

/** Minutes in a working week: the farm's working days times its day. */
export function weekMinutes(farm: FarmMeta | null | undefined): number {
  return workDaysOf(farm).length * dayHoursOf(farm) * 60
}

/**
 * A typed duration in minutes: "90 min", "1.5 h", "2 days", "½ day", "1 week". A bare number
 * is hours. Days and weeks are working ones.
 */
export function parseDuration(text: string, farm: FarmMeta | null | undefined): number | null {
  const m = text
    .trim()
    .toLowerCase()
    .replace('½', '.5')
    .match(/^(\d*\.?\d+)\s*(m|mins?|minutes?|h|hrs?|hours?|d|days?|w|wks?|weeks?)?$/)
  if (!m) return null
  const n = Number(m[1])
  if (!(n > 0)) return null
  const unit = m[2] ?? 'h'
  const minutes = unit.startsWith('m')
    ? n
    : unit.startsWith('h')
      ? n * 60
      : unit.startsWith('d')
        ? n * dayHoursOf(farm) * 60
        : n * weekMinutes(farm)
  return Math.round(minutes)
}
