import { describe, expect, it } from 'vitest'
import {
  describeEstimate,
  formatDuration,
  formatSize,
  parseDuration,
  projectSize,
  sizeOf,
} from '@/engine/effort'
import { weekPlan } from '@/engine/plan'
import { materialize } from '@/events/reduce'
import type { AnyEvent, NewEvent } from '@/events/types'

const ev = (type: string, payload: unknown): NewEvent => ({ type, payload }) as NewEvent

function state(extra: NewEvent[] = []) {
  const events: NewEvent[] = [
    ev('farm.create', { id: 'farm_1', name: 'T', center: [-77.083, 40.1794], zoom: 17 }),
    ...extra,
  ]
  return materialize(
    events.map((e, i) => ({
      ...e,
      id: `e${i}`,
      farmId: 'farm_1',
      deviceId: 'd',
      ts: 1000 + i,
    })) as AnyEvent[],
  )
}
const task = (id: string, fields: Record<string, unknown>) =>
  ev('task.create', { id, title: id, bucket: 'now', order: 1, ...fields })

describe('crew time', () => {
  it('is the duration times the people it takes', () => {
    expect(sizeOf({ estimatedMinutes: 240, crew: 2 })).toBe(480)
    expect(sizeOf({ estimatedMinutes: 30 })).toBe(30)
    expect(sizeOf({})).toBeUndefined()
  })

  it('reads the way a crew says it', () => {
    expect(describeEstimate({ estimatedMinutes: 240, crew: 2 }, 8)).toBe('2 people · 4 h')
    expect(describeEstimate({ estimatedMinutes: 3 * 480 }, 8)).toBe('3 days')
    expect(formatDuration(240, 8)).toBe('4 h')
    expect(formatDuration(720, 8)).toBe('1½ days')
    expect(formatDuration(90, 8)).toBe('1½ h')
    expect(formatDuration(30, 8)).toBe('30 min')
  })

  it('rounds sizes like an estimate: hours under a day, days above', () => {
    expect(formatSize(370, 8)).toBe('~6 h')
    expect(formatSize(480, 8)).toBe('~1 day')
    expect(formatSize(3.4 * 480, 8)).toBe('~3½ days')
    expect(formatSize(45, 8)).toBe('~45 min')
  })

  it('understands a typed duration in working days and weeks', () => {
    expect(parseDuration('90 min', null)).toBe(90)
    expect(parseDuration('1.5 h', null)).toBe(90)
    expect(parseDuration('2', null)).toBe(120)
    expect(parseDuration('2 days', { dayHours: 6 } as never)).toBe(720)
    expect(parseDuration('½ day', null)).toBe(240)
    // A week is the farm's working days: Threefold works four.
    expect(parseDuration('1 week', { workDays: [2, 3, 4, 5] } as never)).toBe(4 * 480)
    expect(parseDuration('soon', null)).toBeNull()
  })

  it('counts crew time in a day of the week planner', () => {
    const s = state([task('a', { plannedFor: '2026-10-07', estimatedMinutes: 240, crew: 2 })])
    expect(weekPlan(s, '2026-10-07').days.find((d) => d.isToday)!.minutes).toBe(480)
  })
})

describe("a project's size", () => {
  it('is its own rough estimate until a step has one', () => {
    const s = state([
      task('p', { bucket: 'project', estimatedMinutes: 480, crew: 2 }),
      task('a', { projectId: 'p' }),
    ])
    expect(projectSize(s, s.tasks.p!)).toEqual({
      total: 960,
      left: 960,
      unsized: 0,
      fromSteps: false,
    })
  })

  it('adds up its steps once they are sized, and says what is left and what is not sized', () => {
    const s = state([
      task('p', { bucket: 'project', estimatedMinutes: 480 }),
      task('a', { projectId: 'p', estimatedMinutes: 240, crew: 2, done: true }),
      task('b', { projectId: 'p', estimatedMinutes: 120 }),
      task('c', { projectId: 'p' }),
    ])
    expect(projectSize(s, s.tasks.p!)).toEqual({
      total: 600,
      left: 120,
      unsized: 1,
      fromSteps: true,
    })
  })

  it('has no size when nothing is estimated', () => {
    const s = state([task('p', { bucket: 'project' })])
    expect(projectSize(s, s.tasks.p!).total).toBeUndefined()
  })
})
