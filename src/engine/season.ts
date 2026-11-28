/**
 * The season planner (DESIGN.md §3.11): work placed on weeks, twenty weeks ahead, against the
 * crew time each week has. Like the week planner, where unfinished work shows is computed,
 * never written: a step left in a week that has passed shows in this one.
 */
import type { FarmMeta, FarmState, Person, Task } from '@/model/types'
import { live } from '@/events/reduce'
import { dayHoursOf, projectSize, sizeOf } from './effort'
import { isWorkDay, planDay, settledOn, weekdayOf, workDaysOf } from './plan'
import { addDays, daysBetween, isHolder, isProject, openSteps } from './tasks'

export const HORIZON_WEEKS = 20

/** The Monday of the week a day is in. */
export function mondayOf(iso: string): string {
  return addDays(iso, 1 - weekdayOf(iso))
}

/** The week a task is planned for: its day's week, or the week it was placed on. */
export function weekOfTask(t: Pick<Task, 'plannedFor' | 'plannedWeek'>): string | undefined {
  return t.plannedFor ? mondayOf(t.plannedFor) : t.plannedWeek
}

export interface Pattern {
  workDays: readonly number[]
  dayHours: number
}

/** The days a person works and the hours in their day, on a given date. */
export function patternOn(person: Person, farm: FarmMeta | null | undefined, iso: string): Pattern {
  const usual: Pattern = {
    workDays: person.workDays?.length ? person.workDays : workDaysOf(farm),
    dayHours: person.dayHours ?? dayHoursOf(farm),
  }
  const s = person.seasonal
  if (s?.months.includes(Number(iso.slice(5, 7))) && s.workDays.length) {
    return { workDays: s.workDays, dayHours: s.dayHours ?? usual.dayHours }
  }
  return usual
}

export interface PersonWeek {
  person: Person
  /** Days available this week, from their pattern or the week's override. */
  days: number
  /** Days their pattern gives, for showing what an override changed. */
  usualDays: number
  overridden: boolean
  minutes: number
}

/**
 * What a week holds for each active person. Only the farm's working days count, and in the
 * week under way, only the days from the plan day on.
 */
export function crewWeek(state: FarmState, monday: string, from?: string): PersonWeek[] {
  const farmDays = workDaysOf(state.farm)
  const override = state.farm?.weekCrew?.[monday] ?? {}
  return live
    .people(state)
    .filter((p) => p.active)
    .map((person) => {
      let usualDays = 0
      let remaining = 0
      let hours = 0
      for (let i = 0; i < 7; i++) {
        const d = addDays(monday, i)
        const pat = patternOn(person, state.farm, d)
        if (!isWorkDay(d, farmDays) || !pat.workDays.includes(weekdayOf(d))) continue
        usualDays++
        if (!from || d >= from) remaining++
        hours = pat.dayHours
      }
      if (!hours) hours = patternOn(person, state.farm, monday).dayHours
      const set = override[person.id]
      const overridden = set !== undefined
      // Days off this week are taken from the days still to come.
      const days = overridden ? Math.min(set, remaining) : remaining
      return { person, days, usualDays, overridden, minutes: days * hours * 60 }
    })
}

export type Band = 'room' | 'booked' | 'over' | 'overbooked' | 'empty'

/** Under 75 % room, to 105 % booked, to 120 % a little over, then overbooked. */
export function band(booked: number, capacity: number): Band {
  if (capacity <= 0) return booked > 0 ? 'overbooked' : 'empty'
  const r = booked / capacity
  return r < 0.75 ? 'room' : r <= 1.05 ? 'booked' : r <= 1.2 ? 'over' : 'overbooked'
}

export const BAND_LABEL: Record<Band, string> = {
  room: 'room',
  booked: 'booked',
  over: 'a little over',
  overbooked: 'overbooked',
  empty: 'no crew',
}

export interface SeasonItem {
  task: Task
  /** Person-minutes, or nothing when it has no estimate. */
  size?: number
  parent?: Task
  /** Weeks it has slid from the week it was placed on. */
  rolled: number
}

export interface SeasonWeek {
  monday: string
  isCurrent: boolean
  items: SeasonItem[]
  /** Person-minutes placed on it, slid work included. */
  booked: number
  unsized: number
  capacity: number
  crew: PersonWeek[]
  band: Band
}

export interface SeasonSummary {
  projects: number
  placed: number
  notPlaced: Task[]
  /** Person-minutes of the work not placed yet. */
  notPlacedMinutes: number
  weeksOver: number
  /** Open steps and placed work with no estimate. */
  unsized: Task[]
}

/** A task's size where it is placed: a project without steps is as big as what is left. */
export function itemSize(state: FarmState, t: Task): number | undefined {
  return isProject(t) ? projectSize(state, t).left : sizeOf(t)
}

/** Planned, and still to do: done work and a plate kept up with that week drop out. */
function stillPlaced(t: Task, logs: ReturnType<typeof live.logs>): boolean {
  if (t.done) return false
  if (t.plannedFor) return !settledOn(t, logs)
  if (t.bucket === 'recurring' && t.plannedWeek) {
    return !logs.some((l) => l.taskId === t.id && !l.deleted && l.date >= t.plannedWeek!)
  }
  return true
}

/** Twenty weeks from the plan day's week, each with what is on it and what it can hold. */
export function seasonPlan(
  state: FarmState,
  today: string,
): { weeks: SeasonWeek[]; summary: SeasonSummary } {
  const now = planDay(today, workDaysOf(state.farm))
  const first = mondayOf(now)
  const weeks: SeasonWeek[] = []
  const byMonday = new Map<string, SeasonWeek>()
  for (let i = 0; i < HORIZON_WEEKS; i++) {
    const monday = addDays(first, 7 * i)
    const crew = crewWeek(state, monday, i === 0 ? now : undefined)
    const w: SeasonWeek = {
      monday,
      isCurrent: i === 0,
      items: [],
      booked: 0,
      unsized: 0,
      capacity: crew.reduce((n, p) => n + p.minutes, 0),
      crew,
      band: 'empty',
    }
    weeks.push(w)
    byMonday.set(monday, w)
  }

  const logs = live.logs(state)
  const tasks = live.tasks(state)
  const unsized = new Map<string, Task>()
  for (const t of tasks) {
    const week = weekOfTask(t)
    if (!week || isHolder(state, t) || !stillPlaced(t, logs)) continue
    const on = week < first ? first : week
    const w = byMonday.get(on)
    if (!w) continue
    const size = itemSize(state, t)
    const parent = t.projectId ? state.tasks[t.projectId] : undefined
    w.items.push({ task: t, size, parent, rolled: Math.round(daysBetween(week, on) / 7) })
    w.booked += size ?? 0
    if (size === undefined) {
      w.unsized++
      unsized.set(t.id, t)
    }
  }
  for (const w of weeks) {
    w.band = band(w.booked, w.capacity)
    w.items.sort(
      (a, b) =>
        (a.parent?.order ?? a.task.order) - (b.parent?.order ?? b.task.order) ||
        (a.parent?.id ?? '').localeCompare(b.parent?.id ?? '') ||
        a.task.order - b.task.order,
    )
  }

  const projects = tasks.filter((t) => isProject(t) && !t.done)
  const notPlaced: Task[] = []
  let notPlacedMinutes = 0
  for (const p of projects) {
    if (isHolder(state, p)) {
      const steps = openSteps(state, p.id)
      const loose = steps.filter((s) => !weekOfTask(s))
      for (const s of steps) if (sizeOf(s) === undefined) unsized.set(s.id, s)
      if (loose.length) {
        notPlaced.push(p)
        notPlacedMinutes += loose.reduce((n, s) => n + (sizeOf(s) ?? 0), 0)
      }
    } else if (!weekOfTask(p)) {
      notPlaced.push(p)
      notPlacedMinutes += projectSize(state, p).left ?? 0
      if (projectSize(state, p).left === undefined) unsized.set(p.id, p)
    }
  }
  return {
    weeks,
    summary: {
      projects: projects.length,
      placed: projects.length - notPlaced.length,
      notPlaced,
      notPlacedMinutes,
      weeksOver: weeks.filter((w) => w.band === 'over' || w.band === 'overbooked').length,
      unsized: [...unsized.values()],
    },
  }
}

/** "Dec 1": a week by its Monday. */
export function weekLabel(monday: string): string {
  return new Date(`${monday}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

/** "December 2026": the month heading a run of weeks. */
export function monthLabel(monday: string): string {
  return new Date(`${monday}T12:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })
}

/** The Mondays a task can be placed on, from the plan day's week. */
export function placeableWeeks(state: FarmState, today: string): string[] {
  const first = mondayOf(planDay(today, workDaysOf(state.farm)))
  return Array.from({ length: HORIZON_WEEKS }, (_, i) => addDays(first, 7 * i))
}
