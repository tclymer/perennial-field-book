import { useState, type DragEvent, type HTMLAttributes } from 'react'
import clsx from 'clsx'
import { useFarmStore } from '@/state/store'
import { live } from '@/events/reduce'
import {
  dayLong,
  dayShort,
  loadLabel,
  weekdayOf,
  weekPlan,
  weeksAhead,
  workDaysOf,
  type PlanDay,
} from '@/engine/plan'
import { bucketName, isHolder, isOnADay, openSteps } from '@/engine/tasks'
import type { Bucket, Task } from '@/model/types'
import { backToList, keepForToday, planTask } from '@/state/planActions'
import { Button, Card } from '@/ui/components'
import { QuickAdd } from '@/ui/tasks/QuickAdd'
import { TASK_DRAG_TYPE } from '@/ui/tasks/useTaskDrag'
import { seasonPlan, type SeasonItem } from '@/engine/season'
import { PlanRow, Rolled, usePlanNotices } from './PlanParts'

/** The lists the tray offers for planning, in the order they are usually drawn from. */
const TRAY: Bucket[] = ['now', 'soon', 'recurring', 'project']

const carried = (e: DragEvent) => Array.from(e.dataTransfer.types).includes(TASK_DRAG_TYPE)

/**
 * The desktop's week (DESIGN.md §3.10): two rows of working days, the days left in this week
 * over the whole of next week, each day under its weekday like a calendar, and the lists down
 * the side to drag from. Dropping on a day plans a task for it; dropping on the tray takes it
 * off.
 */
export function WeekBoard({ today }: { today: string }) {
  const state = useFarmStore((s) => s.state)
  const plan = weekPlan(state, today)
  const { done, notify, overlays } = usePlanNotices(today)
  const [over, setOver] = useState<string | null>(null)
  const planName = dayLong(plan.today, today, plan.today).toLowerCase()
  const workDays = [...workDaysOf(state.farm)].sort((a, b) => a - b)
  // Work placed on this week or next in the season planner waits at the top of the tray.
  const season = seasonPlan(state, today)
  const placedUpTo = season.weeks[1]?.monday ?? ''

  const dropOn = (day: string | null) => (e: DragEvent) => {
    const id = e.dataTransfer.getData(TASK_DRAG_TYPE)
    setOver(null)
    if (!id) return
    e.preventDefault()
    const task = state.tasks[id]
    if (!task || (task.plannedFor ?? null) === day) return
    if (day && isHolder(state, task)) {
      notify({ message: `${task.title} has steps: drag one of those onto the day.` })
      return
    }
    const undo = planTask(id, day)
    notify({
      message: day
        ? `${task.title}: ${dayLong(day, today, plan.today).toLowerCase()}.`
        : `${task.title}: back in its list.`,
      undo,
    })
  }
  const target = (key: string, day: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (!carried(e)) return
      e.preventDefault()
      setOver(key)
    },
    onDragLeave: (e: DragEvent) => {
      if (e.currentTarget === e.target) setOver(null)
    },
    onDrop: dropOn(day),
  })

  return (
    <div className="space-y-3">
      {plan.stillOn.length > 0 && (
        <Card className="border-amber-300 dark:border-amber-700">
          <h2 className="font-semibold">Still on?</h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Slid three working days or more. Keep one for {planName}, put it back in its list, or
            drag it onto a day.
          </p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {plan.stillOn.map(({ task, rolled }) => (
              <li
                key={task.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData(TASK_DRAG_TYPE, task.id)}
                className="flex cursor-grab items-center gap-2 rounded-md border border-stone-200 px-2 py-1 dark:border-stone-700"
              >
                <span>
                  {task.title} <Rolled n={rolled} />
                </span>
                <Button
                  onClick={() =>
                    notify({
                      message: `${task.title}: ${planName}.`,
                      undo: keepForToday(task.id, today),
                    })
                  }
                >
                  Keep for {planName}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() =>
                    notify({
                      message: `${task.title}: back in its list.`,
                      undo: backToList(task.id),
                    })
                  }
                >
                  Back to the list
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-3 lg:grid-cols-[17rem_1fr]">
        <Card
          className={clsx('h-fit', over === 'tray' && 'ring-2 ring-lime-600')}
          {...target('tray', null)}
        >
          <h2 className="font-semibold">Not on a day</h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Drag onto a day. Drag a day's task back here to take it off.
          </p>
          <PlacedOnWeek label="Planned for this week" items={season.weeks[0]?.items ?? []} />
          <PlacedOnWeek label="Planned for next week" items={season.weeks[1]?.items ?? []} />
          {TRAY.map((b) => (
            <TrayList key={b} bucket={b} before={placedUpTo} />
          ))}
        </Card>

        <div className="space-y-2">
          {[plan.days.filter((d) => d.date >= plan.today), plan.next].map((row, i) => (
            <section key={i} aria-label={weekName(row[0]?.date, today)}>
              <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                {weekName(row[0]?.date, today)}
              </h2>
              <div
                className="grid gap-3"
                style={{ gridTemplateColumns: `repeat(${workDays.length}, minmax(0, 1fr))` }}
              >
                {row.map((d, j) => (
                  <DayColumn
                    key={d.date}
                    day={d}
                    planToday={plan.today}
                    today={today}
                    ahead={i === 1}
                    // A short week starts under its own weekday, as a calendar does.
                    column={j === 0 ? workDays.indexOf(weekdayOf(d.date)) + 1 : undefined}
                    highlight={over === d.date}
                    dropProps={target(d.date, d.date)}
                    onDone={done}
                    notify={notify}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
      {plan.later.length > 0 && (
        <p className="text-sm text-stone-500 dark:text-stone-400">
          Further out: {plan.later.map((i) => i.task.title).join(' · ')}
        </p>
      )}
      {overlays}
    </div>
  )
}

/** "This week", "Next week": by the real date, so on a weekend the board reads true. */
function weekName(first: string | undefined, today: string): string {
  const weeks = first ? weeksAhead(first, today) : 0
  return weeks <= 0 ? 'This week' : weeks === 1 ? 'Next week' : 'The week after'
}

function DayColumn({
  day,
  planToday,
  today,
  ahead,
  column,
  highlight,
  dropProps,
  onDone,
  notify,
}: {
  day: PlanDay
  planToday: string
  today: string
  /** Next week's row: pencilled in, drawn lighter and shorter. */
  ahead: boolean
  column?: number
  highlight: boolean
  dropProps: HTMLAttributes<HTMLDivElement>
  onDone: (task: Task) => void
  notify: ReturnType<typeof usePlanNotices>['notify']
}) {
  const past = day.date < planToday
  return (
    <Card
      className={clsx(
        'flex min-w-0 flex-col',
        ahead ? 'min-h-32 border-dashed' : 'min-h-48',
        day.isToday && 'border-lime-600 dark:border-lime-500',
        past && 'opacity-70',
        highlight && 'ring-2 ring-lime-600',
      )}
      style={column ? { gridColumnStart: column } : undefined}
      {...dropProps}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={clsx('font-semibold', ahead && 'text-stone-600 dark:text-stone-300')}>
          {day.date === today ? 'Today' : dayShort(day.date)}{' '}
          <span className="text-xs font-normal text-stone-500 dark:text-stone-400">
            {Number(day.date.slice(8))}
          </span>
        </h2>
        <span className="text-xs tabular-nums text-stone-500 dark:text-stone-400">
          {loadLabel(day)}
        </span>
      </div>
      {!past && (
        <div className="mt-1">
          <QuickAdd bucket="now" plannedFor={day.date} placeholder="Add…" />
        </div>
      )}
      <ul className="mt-1 flex-1 divide-y divide-stone-100 dark:divide-stone-800">
        {[...day.open, ...day.settled].map((it) => (
          <PlanRow
            key={it.task.id}
            item={it}
            onDone={onDone}
            notify={notify}
            draggable={!it.settled}
          />
        ))}
      </ul>
    </Card>
  )
}

function TrayItem({ task, label }: { task: Task; label?: string }) {
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(TASK_DRAG_TYPE, task.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      className="cursor-grab truncate rounded border border-stone-200 px-2 py-1 text-sm hover:border-lime-600 dark:border-stone-700"
      title={task.title}
    >
      {label ?? task.title}
    </li>
  )
}

/** Work placed on a week in the season planner and on no day yet, ready for days. */
function PlacedOnWeek({ label, items }: { label: string; items: SeasonItem[] }) {
  const loose = items.filter((i) => !i.task.plannedFor)
  if (loose.length === 0) return null
  return (
    <section className="mt-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-lime-800 dark:text-lime-300">
        {label}
      </h3>
      <ul className="mt-1 space-y-1">
        {loose.map(({ task, parent }) => (
          <TrayItem
            key={task.id}
            task={task}
            label={parent ? `${parent.title} · ${task.title}` : undefined}
          />
        ))}
      </ul>
    </section>
  )
}

/**
 * One list in the tray: its open tasks with no day, each draggable onto one. Work placed on a
 * week up to `before` is shown above instead.
 */
function TrayList({ bucket, before }: { bucket: Bucket; before: string }) {
  const state = useFarmStore((s) => s.state)
  const [all, setAll] = useState(false)
  const byOrder = (a: Task, b: Task) => a.order - b.order || a.createdAt - b.createdAt
  const waiting = (t: Task) => !!t.plannedWeek && t.plannedWeek <= before
  const tasks = live
    .tasks(state)
    .filter((t) => t.bucket === bucket && !t.projectId && !t.done && !isOnADay(state, t))
    .filter((t) => !waiting(t))
    .filter(
      (t) =>
        !isHolder(state, t) || openSteps(state, t.id).some((s) => !s.plannedFor && !waiting(s)),
    )
    .sort(byOrder)
  if (tasks.length === 0) return null
  const shown = all ? tasks : tasks.slice(0, 8)
  return (
    <section className="mt-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
        {bucketName(state.farm, bucket)}
      </h3>
      <ul className="mt-1 space-y-1">
        {shown.map((t) =>
          isHolder(state, t) ? (
            // A holder is a heading; its steps not yet on a day are what drag.
            <li key={t.id} className="pt-1">
              <p className="truncate text-sm text-stone-600 dark:text-stone-300" title={t.title}>
                {t.title}
              </p>
              <ul className="mt-1 space-y-1 border-l-2 border-stone-200 pl-2 dark:border-stone-700">
                {openSteps(state, t.id)
                  .filter((step) => !step.plannedFor && !waiting(step))
                  .sort(byOrder)
                  .map((step) => (
                    <TrayItem key={step.id} task={step} />
                  ))}
              </ul>
            </li>
          ) : (
            <TrayItem key={t.id} task={t} />
          ),
        )}
      </ul>
      {tasks.length > 8 && (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="mt-1 text-xs text-stone-500 underline decoration-dotted dark:text-stone-400"
        >
          {all ? 'Fewer' : `All ${tasks.length}`}
        </button>
      )}
    </section>
  )
}
