/**
 * The week planner's writes (DESIGN.md §3.10). Each returns the events that undo it, for the
 * toast. Rollover itself writes nothing; see engine/plan.ts.
 */
import type { NewEvent } from '@/events/types'
import { live } from '@/events/reduce'
import { newId } from '@/model/ids'
import { nextWorkDay, planDay, weekPlan, workDaysOf } from '@/engine/plan'
import { addDays, isHolder, isProject, openSteps } from '@/engine/tasks'
import { mondayOf, weekOfTask } from '@/engine/season'
import type { Task } from '@/model/types'
import { ensureCurrentPerson } from './people'
import { useFarmStore } from './store'
import { closingLog, completeTask, parentReopening } from './taskActions'

function state() {
  return useFarmStore.getState().state
}

function commit(events: NewEvent[]) {
  return useFarmStore.getState().commit(events)
}

/** Put a task on a day, or take it off with null. */
export function planTask(id: string, day: string | null): NewEvent[] {
  const t = state().tasks[id]
  if (!t) return []
  // A holder's steps go on days, never the holder itself.
  if (day && isHolder(state(), t)) return []
  // A day in another week than the one it was placed on moves it to that week.
  const leaves = !!day && !!t.plannedWeek && mondayOf(day) !== t.plannedWeek
  commit([
    {
      type: 'task.patch',
      payload: { id, plannedFor: day, ...(leaves ? { plannedWeek: null } : {}) },
    },
  ])
  return [
    {
      type: 'task.patch',
      payload: {
        id,
        plannedFor: t.plannedFor ?? null,
        ...(leaves ? { plannedWeek: t.plannedWeek } : {}),
      },
    },
  ]
}

/**
 * Put a task on a week of the season planner, or take it off (DESIGN.md §3.11). A holder
 * puts each of its open steps that is on no week there; taken off, its steps on that week
 * come off with it.
 */
export function placeOnWeek(id: string, monday: string | null): NewEvent[] {
  const s = state()
  const t = s.tasks[id]
  if (!t) return []
  const events: NewEvent[] = []
  const undo: NewEvent[] = []
  const place = (task: Task) => {
    const off = !!task.plannedFor && mondayOf(task.plannedFor) !== monday
    events.push({
      type: 'task.patch',
      payload: { id: task.id, plannedWeek: monday, ...(off ? { plannedFor: null } : {}) },
    })
    undo.push({
      type: 'task.patch',
      payload: {
        id: task.id,
        plannedWeek: task.plannedWeek ?? null,
        ...(off ? { plannedFor: task.plannedFor } : {}),
      },
    })
  }
  if (isHolder(s, t)) {
    const steps = openSteps(s, t.id)
    const chosen = monday
      ? steps.filter((step) => !weekOfTask(step))
      : steps.filter((step) => step.plannedWeek && !step.plannedFor)
    chosen.forEach(place)
  } else if (
    (t.plannedWeek ?? null) !== monday ||
    (t.plannedFor && mondayOf(t.plannedFor) !== monday)
  ) {
    place(t)
  }
  if (events.length) commit(events)
  return undo
}

/** Days a person is available in one week, or back to their usual pattern with null. */
export function setWeekCrew(monday: string, personId: string, days: number | null): void {
  const all = { ...(state().farm?.weekCrew ?? {}) }
  const week = { ...(all[monday] ?? {}) }
  if (days === null) delete week[personId]
  else week[personId] = days
  if (Object.keys(week).length) all[monday] = week
  else delete all[monday]
  // Weeks long past are dropped as the record is rewritten.
  const cutoff = addDays(new Date().toISOString().slice(0, 10), -60)
  for (const k of Object.keys(all)) if (k < cutoff) delete all[k]
  commit([{ type: 'farm.patch', payload: { weekCrew: all } }])
}

/** Still on: plan it for today, which starts its count again. */
export function keepForToday(id: string, today: string): NewEvent[] {
  return planTask(id, planDay(today, workDaysOf(state().farm)))
}

/** Still on, no: off the day, and off its week, back in its list. */
export function backToList(id: string): NewEvent[] {
  const t = state().tasks[id]
  if (!t) return []
  commit([{ type: 'task.patch', payload: { id, plannedFor: null, plannedWeek: null } }])
  return [
    {
      type: 'task.patch',
      payload: { id, plannedFor: t.plannedFor ?? null, plannedWeek: t.plannedWeek ?? null },
    },
  ]
}

/** "I'll take it": the person holding this phone becomes the owner. */
export function takeTask(id: string): NewEvent[] {
  const t = state().tasks[id]
  const me = ensureCurrentPerson()
  if (!t || !me) return []
  commit([{ type: 'task.patch', payload: { id, ownerId: me.id } }])
  return [{ type: 'task.patch', payload: { id, ownerId: t.ownerId ?? null } }]
}

export function assignTask(id: string, ownerId: string | null): NewEvent[] {
  const t = state().tasks[id]
  if (!t) return []
  commit([{ type: 'task.patch', payload: { id, ownerId } }])
  return [{ type: 'task.patch', payload: { id, ownerId: t.ownerId ?? null } }]
}

/** Rain day: everything still open on today moves to the next worked day. */
export function rainDay(today: string): { undo: NewEvent[]; to: string } {
  const s = state()
  const workDays = workDaysOf(s.farm)
  const plan = weekPlan(s, today)
  const to = nextWorkDay(plan.today, workDays)
  const open = plan.days.find((d) => d.isToday)?.open ?? []
  if (open.length === 0) return { undo: [], to }
  commit(open.map(({ task }) => ({ type: 'task.patch', payload: { id: task.id, plannedFor: to } })))
  return {
    undo: open.map(({ task }) => ({
      type: 'task.patch',
      payload: { id: task.id, plannedFor: task.plannedFor ?? null },
    })),
    to,
  }
}

/**
 * One tap from a day: file a log as the person holding the phone, with the task's estimate
 * if it has one. A one-off task is done. A plate or a project on a day was worked on, and
 * stays a plate or an open project; if that happened ahead of its day, its day becomes
 * today so the log counts for it.
 */
export function quickDone(id: string, today: string): { undo: NewEvent[]; logId?: string } {
  const t = state().tasks[id]
  if (!t) return { undo: [] }
  const me = ensureCurrentPerson()
  const sheet = {
    personIds: me ? [me.id] : [],
    ...(t.estimatedMinutes ? { durationMinutes: t.estimatedMinutes } : {}),
  }
  const undo: NewEvent[] = []
  if ((t.bucket === 'recurring' || isProject(t)) && t.plannedFor && t.plannedFor > today) {
    undo.push(...planTask(id, today))
  }
  if (isProject(t)) {
    const logId = logOnly(id, today, sheet)
    return { undo: [{ type: 'log.delete', payload: { id: logId } }, ...undo], logId }
  }
  undo.unshift(...completeTask(id, sheet))
  const logId = live
    .logs(state())
    .filter((l) => l.taskId === id)
    .sort((a, b) => b.createdAt - a.createdAt)[0]?.id
  return { undo, logId }
}

/** A log against a project that leaves the project open. */
function logOnly(
  taskId: string,
  date: string,
  sheet: { personIds: string[]; durationMinutes?: number },
): string {
  const t = state().tasks[taskId]!
  const logId = newId('log')
  commit([
    {
      type: 'log.create',
      payload: {
        id: logId,
        date,
        personIds: sheet.personIds,
        ...(sheet.durationMinutes !== undefined ? { durationMinutes: sheet.durationMinutes } : {}),
        ...(t.category ? { category: t.category } : {}),
        targets: t.targets,
        taskId,
      },
    },
  ])
  return logId
}

/** Hours in the farm's working day; nothing for the default. */
export function setDayHours(hours: number | null): void {
  commit([{ type: 'farm.patch', payload: { dayHours: hours && hours > 0 ? hours : undefined } }])
}

export function setWorkDays(days: number[]): void {
  const sorted = [...new Set(days)].filter((d) => d >= 1 && d <= 7).sort()
  commit([{ type: 'farm.patch', payload: { workDays: sorted } }])
}

/**
 * Checked by mistake, from a day: take back what the tap filed. A one-off task loses the log
 * that closed it and reopens. A plate or project on a day loses the logs that settled it,
 * those on or after its day; it was never closed. Returns the events that put it all back.
 */
export function uncheck(id: string): NewEvent[] {
  const t = state().tasks[id]
  if (!t) return []
  const events: NewEvent[] = []
  const undo: NewEvent[] = []
  if (t.bucket !== 'recurring' && !isProject(t)) {
    if (!t.done) return []
    const log = closingLog(id)
    if (log) {
      events.push({ type: 'log.delete', payload: { id: log.id } })
      undo.push({ type: 'log.restore', payload: { id: log.id } })
    }
    events.push({ type: 'task.patch', payload: { id, done: null, doneAt: null } })
    undo.push({
      type: 'task.patch',
      payload: { id, done: true, ...(t.doneAt ? { doneAt: t.doneAt } : {}) },
    })
    if (t.projectId) {
      const reopening = parentReopening(id)
      events.push(...reopening.events)
      undo.push(...reopening.undo)
    }
  } else {
    const from = t.plannedFor
    if (!from) return []
    for (const l of live.logs(state())) {
      if (l.taskId !== id || l.date < from) continue
      events.push({ type: 'log.delete', payload: { id: l.id } })
      undo.push({ type: 'log.restore', payload: { id: l.id } })
    }
  }
  if (events.length) commit(events)
  return undo
}
