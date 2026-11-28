import { describe, expect, it } from 'vitest'
import { band, crewWeek, mondayOf, patternOn, seasonPlan, weekOfTask } from '@/engine/season'
import { materialize } from '@/events/reduce'
import type { AnyEvent, NewEvent } from '@/events/types'

const ev = (type: string, payload: unknown): NewEvent => ({ type, payload }) as NewEvent

// 2026-12-01 is a Tuesday; Threefold works Tuesday to Friday.
const TUE = '2026-12-01'
const MON = '2026-11-30'
const NEXT = '2026-12-07'
const FARM = { workDays: [2, 3, 4, 5], dayHours: 8 }

function state(extra: NewEvent[] = [], farm: Record<string, unknown> = FARM) {
  const events: NewEvent[] = [
    ev('farm.create', { id: 'farm_1', name: 'T', center: [-77.083, 40.1794], zoom: 17 }),
    ev('farm.patch', farm),
    ev('person.create', { id: 'tim', name: 'Tim' }),
    ev('person.create', { id: 'ann', name: 'Ann' }),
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
const person = (id: string, fields: Record<string, unknown>) =>
  ev('person.patch', { id, ...fields })

describe('weeks', () => {
  it('know their Monday, and a task its week', () => {
    expect(mondayOf(TUE)).toBe(MON)
    expect(weekOfTask({ plannedFor: '2026-12-10' })).toBe(NEXT)
    expect(weekOfTask({ plannedWeek: NEXT })).toBe(NEXT)
  })

  it('band a week by how full it is', () => {
    expect(band(30, 48)).toBe('room')
    expect(band(48, 48)).toBe('booked')
    expect(band(55, 48)).toBe('over')
    expect(band(60, 48)).toBe('overbooked')
    expect(band(0, 0)).toBe('empty')
  })
})

describe('crew time in a week', () => {
  it("counts each person's working days on the farm's, times their hours", () => {
    const s = state()
    const crew = crewWeek(s, NEXT)
    expect(crew.map((p) => [p.person.id, p.days, p.minutes])).toEqual([
      ['tim', 4, 4 * 8 * 60],
      ['ann', 4, 4 * 8 * 60],
    ])
  })

  it('uses a winter pattern in its months, and a day off for one week', () => {
    const s = state([
      person('ann', { seasonal: { months: [12, 1, 2], workDays: [3, 4], dayHours: 6 } }),
      ev('farm.patch', { ...FARM, weekCrew: { [NEXT]: { tim: 1 } } }),
    ])
    expect(patternOn(s.people.ann!, s.farm, NEXT)).toEqual({ workDays: [3, 4], dayHours: 6 })
    expect(patternOn(s.people.ann!, s.farm, '2026-06-02').dayHours).toBe(8)
    const crew = crewWeek(s, NEXT)
    expect(crew.map((p) => [p.person.id, p.days, p.minutes, p.overridden])).toEqual([
      ['tim', 1, 8 * 60, true],
      ['ann', 2, 2 * 6 * 60, false],
    ])
  })

  it('counts only the days left in the week under way', () => {
    // On Thursday, Thursday and Friday are left.
    expect(crewWeek(state(), MON, '2026-12-03')[0]!.days).toBe(2)
  })

  it('leaves out someone retired', () => {
    expect(crewWeek(state([person('ann', { active: false })]), NEXT)).toHaveLength(1)
  })
})

describe('the season plan', () => {
  const fence = [
    task('p', { bucket: 'project', title: 'deer fence' }),
    task('s1', { projectId: 'p', estimatedMinutes: 480, crew: 2, plannedWeek: NEXT }),
    task('s2', { projectId: 'p', estimatedMinutes: 240 }),
    task('s3', { projectId: 'p', plannedWeek: NEXT }),
  ]

  it('puts each step on its week with its crew time, and books the week', () => {
    const plan = seasonPlan(state(fence), TUE)
    expect(plan.weeks).toHaveLength(20)
    expect(plan.weeks[0]!.monday).toBe(MON)
    const next = plan.weeks[1]!
    expect(next.items.map((i) => [i.task.id, i.size, i.parent?.id])).toEqual([
      ['s1', 960, 'p'],
      ['s3', undefined, 'p'],
    ])
    expect(next.booked).toBe(960)
    expect(next.unsized).toBe(1)
    expect(next.capacity).toBe(2 * 4 * 8 * 60)
    expect(next.band).toBe('room')
  })

  it('says what is not placed, how big it is, and what is not sized', () => {
    const { summary } = seasonPlan(
      state([...fence, task('q', { bucket: 'project', estimatedMinutes: 960 })]),
      TUE,
    )
    expect(summary.projects).toBe(2)
    expect(summary.placed).toBe(0)
    expect(summary.notPlacedMinutes).toBe(240 + 960)
    expect(summary.unsized.map((t) => t.id)).toEqual(['s3'])
  })

  it('slides unfinished work from a past week into this one', () => {
    const plan = seasonPlan(
      state([task('a', { estimatedMinutes: 60, plannedWeek: '2026-11-16' })]),
      TUE,
    )
    expect(plan.weeks[0]!.items.map((i) => [i.task.id, i.rolled])).toEqual([['a', 2]])
  })

  it('drops done work, and a plate kept up with that week', () => {
    const plan = seasonPlan(
      state([
        task('a', { plannedWeek: NEXT, done: true }),
        task('m', { bucket: 'recurring', plannedWeek: MON }),
        ev('log.create', { id: 'l', date: TUE, personIds: ['tim'], targets: [], taskId: 'm' }),
      ]),
      TUE,
    )
    expect(plan.weeks.flatMap((w) => w.items)).toEqual([])
  })

  it('counts a week over when it holds more than its crew time', () => {
    const plan = seasonPlan(
      state([task('a', { estimatedMinutes: 4 * 480, crew: 3, plannedWeek: NEXT })]),
      TUE,
    )
    expect(plan.weeks[1]!.band).toBe('overbooked')
    expect(plan.summary.weeksOver).toBe(1)
  })
})
