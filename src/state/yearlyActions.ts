import type { NewEvent } from '@/events/types'
import { copyEvents, yearlyCopiesDue } from '@/engine/yearly'
import { useFarmStore } from './store'

/**
 * Make this year's copy of each yearly project whose time has come (DESIGN.md §3.11). Run
 * when the farm opens, after the first sync, so a copy another phone made arrives first.
 */
export function ensureYearlyCopies(today: string): number {
  const state = useFarmStore.getState().state
  const due = yearlyCopiesDue(state, today)
  const events: NewEvent[] = due.flatMap(({ project, year }) => copyEvents(state, project, year))
  if (events.length) useFarmStore.getState().commit(events)
  return due.length
}
