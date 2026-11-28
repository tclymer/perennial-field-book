import { describe, expect, it } from 'vitest'
import {
  appearsOn,
  copyEvents,
  copyId,
  firstMonth,
  lastYearHours,
  nextStart,
  yearlyCopiesDue,
  yearlyNote,
} from '@/engine/yearly'
import { materialize } from '@/events/reduce'
import type { AnyEvent, NewEvent } from '@/events/types'

const ev = (type: string, payload: unknown): NewEvent => ({ type, payload }) as NewEvent

function state(extra: NewEvent[] = []) {
  const events: NewEvent[] = [
    ev('farm.create', { id: 'farm_1', name: 'T', center: [-77.083, 40.1794], zoom: 17 }),
    ev('person.create', { id: 'per_tim', name: 'Tim' }),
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

// Winterizing the greenhouse, every November and December, finished on 2026-12-10.
const greenhouse = (extra: Record<string, unknown> = {}) => [
  task('gh', {
    bucket: 'project',
    seasonMonths: [11, 12],
    repeatsYearly: true,
    done: true,
    doneAt: '2026-12-10',
    ...extra,
  }),
  task('s1', {
    projectId: 'gh',
    title: 'drain the lines',
    estimatedMinutes: 120,
    crew: 2,
    done: true,
  }),
  task('s2', { projectId: 'gh', title: 'wrap the vents', order: 2, done: true }),
]

describe('when a season starts', () => {
  it('finds the first month of a season, even one that runs over the new year', () => {
    expect(firstMonth([11, 12])).toBe(11)
    expect(firstMonth([1, 2, 11, 12])).toBe(11)
    expect(firstMonth([4, 5, 6])).toBe(4)
  })

  it('looks to next year, and a month ahead of it', () => {
    expect(nextStart([11, 12], '2026-12-10')).toBe('2027-11-01')
    // Finished early, in October, it belonged to this November: the next one is a year on.
    expect(nextStart([11, 12], '2026-10-15')).toBe('2027-11-01')
    expect(appearsOn('2027-11-01')).toBe('2027-10-01')
    expect(appearsOn('2028-01-01')).toBe('2027-12-01')
  })
})

describe('a yearly project', () => {
  it('waits until a month before its months, then is due a copy', () => {
    const s = state(greenhouse())
    expect(yearlyCopiesDue(s, '2027-09-30')).toEqual([])
    expect(yearlyCopiesDue(s, '2027-10-01').map((d) => [d.project.id, d.year])).toEqual([
      ['gh', 2027],
    ])
  })

  it('copies the project open, with every step unchecked and its estimates kept', () => {
    const s = state(greenhouse())
    const events = copyEvents(s, s.tasks.gh!, 2027)
    const after = state([...greenhouse(), ...events])
    const copy = after.tasks[copyId('gh', 2027)]!
    expect(copy.done).toBeFalsy()
    expect(copy.repeatsYearly).toBe(true)
    expect(copy.copyOf).toBe('gh')
    const steps = Object.values(after.tasks).filter((t) => t.projectId === copy.id)
    expect(steps.map((t) => [t.title, t.done ?? false, t.estimatedMinutes, t.crew])).toEqual([
      ['drain the lines', false, 120, 2],
      ['wrap the vents', false, undefined, undefined],
    ])
    // Made once: the copy exists, so nothing more is due, and the next one comes from it.
    expect(yearlyCopiesDue(after, '2027-10-02')).toEqual([])
    expect(copyId(copy.id, 2028)).toBe('gh~2028')
  })

  it('is not copied again after someone deletes the copy, or once it stops repeating', () => {
    const s = state(greenhouse())
    const events = copyEvents(s, s.tasks.gh!, 2027)
    const deleted = state([...greenhouse(), ...events, ev('task.delete', { id: 'gh~2027' })])
    expect(yearlyCopiesDue(deleted, '2027-10-02')).toEqual([])
    expect(yearlyCopiesDue(state(greenhouse({ repeatsYearly: false })), '2027-10-02')).toEqual([])
  })

  it('waits while last year is still open', () => {
    expect(yearlyCopiesDue(state(greenhouse({ done: false })), '2027-10-02')).toEqual([])
  })

  it("shows last year's hours beside a step, and on the project", () => {
    const s0 = state(greenhouse())
    const events = copyEvents(s0, s0.tasks.gh!, 2027)
    const s = state([
      ...greenhouse(),
      ev('log.create', {
        id: 'l1',
        date: '2026-11-03',
        personIds: ['per_tim'],
        targets: [],
        taskId: 's1',
        durationMinutes: 300,
      }),
      ev('log.create', {
        id: 'l2',
        date: '2026-11-20',
        personIds: ['per_tim'],
        targets: [],
        taskId: 's2',
        durationMinutes: 240,
      }),
      ...events,
    ])
    expect(lastYearHours(s, s.tasks[copyId('s1', 2027)]!)).toBe(5)
    expect(yearlyNote(s, s.tasks[copyId('gh', 2027)]!)).toBe(
      'Comes back every November. Last time: ~9 h over 3 weeks.',
    )
  })
})
