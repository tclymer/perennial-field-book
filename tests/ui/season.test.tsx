// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { HashRouter } from 'react-router-dom'
import App from '@/App'
import { db } from '@/events/db'
import { resetStoreForTests, useFarmStore } from '@/state/store'
import { quickAdd } from '@/state/taskActions'
import { createPerson, setCurrentPerson } from '@/state/people'
import { today } from '@/state/actions'
import { mondayOf, placeableWeeks, weekLabel } from '@/engine/season'
import { planDay, DEFAULT_WORK_DAYS } from '@/engine/plan'
import { placeOnWeek, planTask } from '@/state/planActions'
import { SeasonBoard } from '@/ui/plan/SeasonBoard'
import { WeekBoard } from '@/ui/plan/WeekBoard'
import { TASK_DRAG_TYPE } from '@/ui/tasks/useTaskDrag'
import { installBrowserStubs } from './fixtures'

const s = () => useFarmStore.getState().state
const patch = (id: string, payload: Record<string, unknown>) =>
  useFarmStore.getState().commit([{ type: 'task.patch', payload: { id, ...payload } } as never])
const weeks = () => placeableWeeks(s(), today())
const drag = (id: string) => {
  const data = new Map<string, string>([[TASK_DRAG_TYPE, id]])
  return { types: [TASK_DRAG_TYPE], getData: (k: string) => data.get(k) ?? '' }
}

beforeEach(async () => {
  installBrowserStubs()
  await db.events.clear()
  localStorage.clear()
  resetStoreForTests()
  await useFarmStore.getState().createFarm('Threefold', [-77.083, 40.1794], 17)
  setCurrentPerson(createPerson('Tim'))
  createPerson('Ann')
  useFarmStore.setState({ hydrated: true, hydrate: () => Promise.resolve() })
})

function board() {
  cleanup()
  render(
    <HashRouter>
      <SeasonBoard today={today()} />
    </HashRouter>,
  )
}

describe('the season view', () => {
  it('places a whole project on a week by dropping it, and books the week', async () => {
    const project = quickAdd('rebuild the shed', 'project')!
    const a = quickAdd('pour the footings', 'soon', project)!
    const b = quickAdd('frame the walls', 'soon', project)!
    patch(a, { estimatedMinutes: 480, crew: 2 })
    board()
    expect(screen.getByTestId('season-summary').textContent).toMatch(
      /0 of 1 project placed · 1 not placed \(~2 days\) · 1 not sized/,
    )
    const week = screen.getByLabelText(`Week of ${weekLabel(weeks()[2]!)}`)
    await act(async () => {
      fireEvent.drop(week, { dataTransfer: drag(project) })
    })
    expect(s().tasks[a]!.plannedWeek).toBe(weeks()[2])
    expect(s().tasks[b]!.plannedWeek).toBe(weeks()[2])
    expect(screen.getByTestId('season-summary').textContent).toMatch(/1 of 1 project placed/)
    expect(within(week).getByText(/^16 of 80 h · room$/)).toBeTruthy()
  })

  it('moves a step to another week, and back to the list', async () => {
    const project = quickAdd('rebuild the shed', 'project')!
    const a = quickAdd('pour the footings', 'soon', project)!
    placeOnWeek(project, weeks()[1]!)
    board()
    const later = screen.getByLabelText(`Week of ${weekLabel(weeks()[3]!)}`)
    await act(async () => {
      fireEvent.drop(later, { dataTransfer: drag(a) })
    })
    expect(s().tasks[a]!.plannedWeek).toBe(weeks()[3])
    const tray = screen.getByText('Not on a week').closest('div.rounded-lg') as HTMLElement
    await act(async () => {
      fireEvent.drop(tray, { dataTransfer: drag(a) })
    })
    expect(s().tasks[a]!.plannedWeek).toBeUndefined()
  })

  it('marks someone away for a week, which shrinks its crew time', async () => {
    board()
    const week = screen.getByLabelText(`Week of ${weekLabel(weeks()[1]!)}`)
    await act(async () => {
      fireEvent.click(within(week).getByRole('button', { name: /of 80 h/ }))
    })
    const ann = within(week).getByRole('spinbutton', { name: /Ann: days this week/ })
    await act(async () => {
      fireEvent.change(ann, { target: { value: '0' } })
      fireEvent.blur(ann)
    })
    expect(within(week).getByRole('button', { name: /of 40 h/ })).toBeTruthy()
  })
})

describe('placed work in the week', () => {
  it('moves to the week of the day it is put on', () => {
    const id = quickAdd('pour the footings', 'soon')!
    placeOnWeek(id, weeks()[3]!)
    const day = planDay(today(), DEFAULT_WORK_DAYS)
    planTask(id, day)
    expect(s().tasks[id]!.plannedWeek).toBeUndefined()
    expect(mondayOf(s().tasks[id]!.plannedFor!)).toBe(weeks()[0])
  })

  it('waits at the top of the Week board tray when its week comes', () => {
    const id = quickAdd('pour the footings', 'soon')!
    placeOnWeek(id, weeks()[0]!)
    cleanup()
    render(
      <HashRouter>
        <WeekBoard today={today()} />
      </HashRouter>,
    )
    const section = screen.getByText('Planned for this week').closest('section') as HTMLElement
    expect(within(section).getByText(/pour the footings/i)).toBeTruthy()
  })

  it('shows on Today as No day yet, with days to put it on', async () => {
    const id = quickAdd('pour the footings', 'soon')!
    placeOnWeek(id, weeks()[0]!)
    cleanup()
    window.location.hash = '#/week'
    render(
      <HashRouter>
        <App />
      </HashRouter>,
    )
    const row = await screen.findByRole('button', { name: /^No day yet/ })
    await act(async () => {
      fireEvent.click(row)
    })
    const item = row.closest('li') as HTMLElement
    await act(async () => {
      fireEvent.click(
        within(item).getByRole('button', { name: /Plan pour the footings for a day/i }),
      )
    })
    const day = planDay(today(), DEFAULT_WORK_DAYS)
    await act(async () => {
      fireEvent.click(within(item).getAllByRole('button', { pressed: false })[0]!)
    })
    expect(s().tasks[id]!.plannedFor).toBe(day)
    expect(s().tasks[id]!.plannedWeek).toBe(weeks()[0])
  })

  it('is chosen from a week list on the task page', async () => {
    const id = quickAdd('pour the footings', 'soon')!
    cleanup()
    window.location.hash = `#/tasks/${id}`
    render(
      <HashRouter>
        <App />
      </HashRouter>,
    )
    const select = await screen.findByRole('combobox', { name: /^Week/ })
    await act(async () => {
      fireEvent.change(select, { target: { value: weeks()[4] } })
    })
    expect(s().tasks[id]!.plannedWeek).toBe(weeks()[4])
  })
})
