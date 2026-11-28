/**
 * Projects that come back every year (DESIGN.md §3.11): winterizing the greenhouse, keeping up
 * the other property. When one is done, a fresh copy with every step unchecked appears by
 * itself a month before its months come round, and last year's copy stays done with its logs.
 */
import type { FarmState, Task } from '@/model/types'
import type { NewEvent } from '@/events/types'
import { live } from '@/events/reduce'
import { hoursOf } from './logs'
import { addDays, isProject } from './tasks'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** The month a season starts in: the one whose month before is not in it ("Nov to Feb": 11). */
export function firstMonth(months: readonly number[]): number {
  const set = new Set(months)
  for (const m of [...set].sort((a, b) => a - b)) if (!set.has(m === 1 ? 12 : m - 1)) return m
  return 1
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * The first day of its season after this copy was finished. A copy finished early, before its
 * months, belonged to that season, so the next one is at least two months on.
 */
export function nextStart(months: readonly number[], doneAt: string): string {
  const m = firstMonth(months)
  const after = addDays(doneAt, 60)
  const year = Number(after.slice(0, 4))
  const candidate = `${year}-${pad(m)}-01`
  return candidate > after ? candidate : `${year + 1}-${pad(m)}-01`
}

/** A month before its season starts: when the new copy appears. */
export function appearsOn(start: string): string {
  const y = Number(start.slice(0, 4))
  const m = Number(start.slice(5, 7))
  return m === 1 ? `${y - 1}-12-01` : `${y}-${pad(m - 1)}-01`
}

const doneDate = (t: Task) => t.doneAt ?? new Date(t.updatedAt).toISOString().slice(0, 10)

/** Each done yearly project whose next copy is due today and has not been made. */
export function yearlyCopiesDue(
  state: FarmState,
  today: string,
): { project: Task; year: number }[] {
  // Deleted tasks count here: a copy someone deleted is not made again.
  const copied = new Set(
    Object.values(state.tasks)
      .map((t) => t.copyOf)
      .filter(Boolean),
  )
  const out: { project: Task; year: number }[] = []
  for (const t of live.tasks(state)) {
    if (!isProject(t) || !t.repeatsYearly || !t.done || !t.seasonMonths?.length) continue
    if (copied.has(t.id)) continue
    const start = nextStart(t.seasonMonths, doneDate(t))
    if (today >= appearsOn(start)) out.push({ project: t, year: Number(start.slice(0, 4)) })
  }
  return out
}

/** Ids are derived, so two phones making the same copy make the same task. */
export const copyId = (id: string, year: number) => `${id.split('~')[0]}~${year}`

/** The events that make this year's copy: the project open again, its steps unchecked. */
export function copyEvents(state: FarmState, project: Task, year: number): NewEvent[] {
  const id = copyId(project.id, year)
  if (state.tasks[id]) return []
  const carried = (t: Task) => ({
    targets: t.targets,
    ...(t.category ? { category: t.category } : {}),
    ...(t.estimatedMinutes ? { estimatedMinutes: t.estimatedMinutes } : {}),
    ...(t.crew ? { crew: t.crew } : {}),
    ...(t.notes ? { notes: t.notes } : {}),
    order: t.order,
  })
  const events: NewEvent[] = [
    {
      type: 'task.create',
      payload: {
        id,
        title: project.title,
        bucket: 'project',
        ...carried(project),
        ...(project.season ? { season: project.season } : {}),
        seasonMonths: project.seasonMonths,
        repeatsYearly: true,
        copyOf: project.id,
      },
    } as NewEvent,
  ]
  const steps = live
    .tasks(state)
    .filter((t) => t.projectId === project.id)
    .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
  for (const step of steps) {
    events.push({
      type: 'task.create',
      payload: {
        id: copyId(step.id, year),
        title: step.title,
        bucket: step.bucket,
        projectId: id,
        ...carried(step),
        copyOf: step.id,
      },
    } as NewEvent)
  }
  return events
}

/** Person-hours logged on a task, and on its steps when it is a project. */
function loggedHours(
  state: FarmState,
  task: Task,
): { hours: number; first?: string; last?: string } {
  const ids = new Set([task.id])
  for (const t of Object.values(state.tasks)) if (t.projectId === task.id) ids.add(t.id)
  let hours = 0
  let first: string | undefined
  let last: string | undefined
  for (const l of live.logs(state)) {
    if (!l.taskId || !ids.has(l.taskId)) continue
    hours += hoursOf(l)
    if (!first || l.date < first) first = l.date
    if (!last || l.date > last) last = l.date
  }
  return { hours, first, last }
}

/** Last year's logged person-hours for a copy, or nothing when it is not a copy. */
export function lastYearHours(state: FarmState, task: Task): number | undefined {
  const before = task.copyOf ? state.tasks[task.copyOf] : undefined
  return before ? loggedHours(state, before).hours : undefined
}

const hoursText = (h: number) => (h < 10 ? `${Math.round(h * 2) / 2}` : `${Math.round(h)}`)

/** "Comes back every November. Last year: ~26 h over 3 weeks." */
export function yearlyNote(state: FarmState, project: Task): string {
  const months = project.seasonMonths ?? []
  const when = months.length ? `every ${MONTHS[firstMonth(months) - 1]}` : 'every year'
  const before = project.copyOf ? state.tasks[project.copyOf] : undefined
  if (!before) return `Comes back ${when}, a month ahead, once this one is done.`
  const { hours, first, last } = loggedHours(state, before)
  if (!hours) return `Comes back ${when}. Nothing was logged on it last time.`
  const weeks =
    first && last
      ? Math.max(1, Math.ceil((Date.parse(last) - Date.parse(first) + 1) / (7 * 864e5)))
      : 1
  return `Comes back ${when}. Last time: ~${hoursText(hours)} h over ${weeks} ${weeks === 1 ? 'week' : 'weeks'}.`
}

/** "~9 h", for a step's chip beside its estimate. */
export function lastYearText(hours: number): string {
  return `last year ${hoursText(hours)} h`
}
