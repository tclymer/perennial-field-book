import { useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { useFarmStore } from '@/state/store'
import { live } from '@/events/reduce'
import { dayHoursOf, formatSize, sizeOf } from '@/engine/effort'
import {
  BAND_LABEL,
  itemSize,
  monthLabel,
  seasonPlan,
  weekLabel,
  weekOfTask,
  type Band,
  type SeasonItem,
  type SeasonWeek,
} from '@/engine/season'
import { bucketName, dueState, isHolder, isProject, openSteps } from '@/engine/tasks'
import { shortNamer } from '@/engine/people'
import type { Bucket, Task } from '@/model/types'
import { placeOnWeek, setWeekCrew } from '@/state/planActions'
import { Card, NumberInput } from '@/ui/components'
import { Toast } from '@/ui/tasks/Toast'
import { TASK_DRAG_TYPE } from '@/ui/tasks/useTaskDrag'
import type { NewEvent } from '@/events/types'

const carried = (e: DragEvent) => Array.from(e.dataTransfer.types).includes(TASK_DRAG_TYPE)

/** What is being dragged, for the week's bar to show the effect before the drop. */
let dragging: string | null = null

const BAR: Record<Band, string> = {
  room: 'bg-lime-400 dark:bg-lime-600',
  booked: 'bg-lime-700 dark:bg-lime-500',
  over: 'bg-amber-500',
  overbooked: 'bg-red-600',
  empty: 'bg-stone-400',
}
const TEXT: Record<Band, string> = {
  room: 'text-stone-500 dark:text-stone-400',
  booked: 'text-lime-800 dark:text-lime-300',
  over: 'text-amber-700 dark:text-amber-300',
  overbooked: 'text-red-700 dark:text-red-400',
  empty: 'text-stone-500 dark:text-stone-400',
}

/** The lists the tray offers, as on the Week board, projects first. */
const TRAY: Bucket[] = ['project', 'soon', 'now', 'recurring']

/**
 * The season view (DESIGN.md §3.11): twenty weeks, each with what is placed on it and how full
 * it is against the crew's time, and down the side what is not on a week yet.
 */
export function SeasonBoard({ today }: { today: string }) {
  const state = useFarmStore((s) => s.state)
  const { weeks, summary } = seasonPlan(state, today)
  const dayHours = dayHoursOf(state.farm)
  const [over, setOver] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; undo?: NewEvent[] } | null>(null)

  const sizeOfDragged = () => {
    const t = dragging ? state.tasks[dragging] : undefined
    if (!t) return 0
    if (isHolder(state, t)) {
      return openSteps(state, t.id)
        .filter((s) => !weekOfTask(s))
        .reduce((n, s) => n + (sizeOf(s) ?? 0), 0)
    }
    return itemSize(state, t) ?? 0
  }

  const drop = (monday: string | null) => (e: DragEvent) => {
    const id = e.dataTransfer.getData(TASK_DRAG_TYPE)
    setOver(null)
    dragging = null
    if (!id) return
    e.preventDefault()
    const t = state.tasks[id]
    if (!t) return
    const undo = placeOnWeek(id, monday)
    if (!undo.length) return
    setToast({
      message: monday
        ? `${t.title}: week of ${weekLabel(monday)}.`
        : `${t.title}: off the week, back in its list.`,
      undo,
    })
  }
  const target = (key: string, monday: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (!carried(e)) return
      e.preventDefault()
      setOver(key)
    },
    onDragLeave: (e: DragEvent) => {
      if (e.currentTarget === e.target) setOver(null)
    },
    onDrop: drop(monday),
  })

  const parts = [
    `Next ${weeks.length} weeks: ${summary.placed} of ${summary.projects} ${summary.projects === 1 ? 'project' : 'projects'} placed`,
  ]
  if (summary.notPlaced.length) {
    parts.push(
      `${summary.notPlaced.length} not placed${summary.notPlacedMinutes ? ` (${formatSize(summary.notPlacedMinutes, dayHours)})` : ''}`,
    )
  }
  if (summary.weeksOver) {
    parts.push(`${summary.weeksOver} ${summary.weeksOver === 1 ? 'week' : 'weeks'} over`)
  }
  if (summary.unsized.length) {
    parts.push(`${summary.unsized.length} not sized`)
  }

  let lastMonth = ''
  return (
    <div className="space-y-3">
      <Card>
        <p className="text-sm font-medium" data-testid="season-summary">
          {parts.join(' · ')}
        </p>
        <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
          Drag work onto weeks. A week's bar is the crew time placed on it against the crew time it
          has; tap the hours to mark someone away. Unfinished work slides into this week.
        </p>
        {summary.unsized.length > 0 && (
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            Not sized:{' '}
            {summary.unsized.slice(0, 8).map((t, i) => (
              <span key={t.id}>
                {i > 0 && ', '}
                <Link to={`/tasks/${t.id}`} className="underline decoration-dotted">
                  {t.title}
                </Link>
              </span>
            ))}
            {summary.unsized.length > 8 && `, and ${summary.unsized.length - 8} more`}
          </p>
        )}
      </Card>

      <div className="grid gap-3 lg:grid-cols-[17rem_1fr]">
        <Card
          className={clsx('h-fit', over === 'tray' && 'ring-2 ring-lime-600')}
          {...target('tray', null)}
        >
          <h2 className="font-semibold">Not on a week</h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Drag onto a week. A project takes all its subtasks that are on no week.
          </p>
          {TRAY.map((b) => (
            <SeasonTray key={b} bucket={b} today={today} />
          ))}
        </Card>

        <ol className="space-y-2">
          {weeks.map((w) => {
            const month = monthLabel(w.monday)
            const heading = month !== lastMonth
            lastMonth = month
            return (
              <li key={w.monday}>
                {heading && (
                  <h2 className="mb-1 mt-2 text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                    {month}
                  </h2>
                )}
                <WeekRow
                  week={w}
                  dayHours={dayHours}
                  highlight={over === w.monday}
                  preview={over === w.monday ? sizeOfDragged() : 0}
                  dropProps={target(w.monday, w.monday)}
                />
              </li>
            )
          })}
        </ol>
      </div>
      {toast && (
        <Toast
          message={toast.message}
          onUndo={
            toast.undo
              ? () => {
                  useFarmStore.getState().commit(toast.undo!)
                  setToast(null)
                }
              : undefined
          }
          onClose={() => setToast(null)}
        />
      )}
    </div>
  )
}

function WeekRow({
  week,
  dayHours,
  highlight,
  preview,
  dropProps,
}: {
  week: SeasonWeek
  dayHours: number
  highlight: boolean
  preview: number
  dropProps: React.HTMLAttributes<HTMLDivElement>
}) {
  const [crewOpen, setCrewOpen] = useState(false)
  const nameOf = shortNamer(useFarmStore((s) => s.state))
  const h = (m: number) => Math.round((m / 60) * 2) / 2
  // The track is 125 % of the week, so a week a little over still fits, with a mark at 100 %.
  const scale = Math.max(week.capacity * 1.25, week.booked + preview, 1)
  const pct = (m: number) => `${Math.min(100, (m / scale) * 100)}%`
  const groups: { parent?: Task; items: SeasonItem[] }[] = []
  for (const it of week.items) {
    const last = groups[groups.length - 1]
    if (it.parent && last?.parent?.id === it.parent.id) last.items.push(it)
    else groups.push({ parent: it.parent, items: [it] })
  }
  return (
    <Card
      className={clsx(
        'py-3',
        week.isCurrent && 'border-lime-600 dark:border-lime-500',
        highlight && 'ring-2 ring-lime-600',
      )}
      aria-label={`Week of ${weekLabel(week.monday)}`}
      {...dropProps}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-semibold">
          Week of {weekLabel(week.monday)}
          {week.isCurrent && (
            <span className="ml-2 text-xs font-normal text-lime-700 dark:text-lime-400">
              this week
            </span>
          )}
        </h3>
        <button
          type="button"
          onClick={() => setCrewOpen((o) => !o)}
          aria-expanded={crewOpen}
          className={clsx('text-sm tabular-nums underline decoration-dotted', TEXT[week.band])}
          title="Who is working this week"
        >
          {h(week.booked)} of {h(week.capacity)} h · {BAND_LABEL[week.band]}
        </button>
        {week.unsized > 0 && (
          <span className="text-xs text-stone-500 dark:text-stone-400">
            + {week.unsized} not sized
          </span>
        )}
      </div>
      <div
        className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-700"
        aria-hidden
      >
        <div
          className={clsx('absolute inset-y-0 left-0', BAR[week.band])}
          style={{ width: pct(week.booked) }}
        />
        {preview > 0 && (
          <div
            className="absolute inset-y-0 bg-stone-400/70 dark:bg-stone-400/60"
            style={{ left: pct(week.booked), width: pct(preview) }}
          />
        )}
        <div
          className="absolute inset-y-0 w-0.5 bg-stone-500 dark:bg-stone-300"
          style={{ left: pct(week.capacity) }}
        />
      </div>
      {crewOpen && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {week.crew.map((p) => (
            <span key={p.person.id} className="flex items-center gap-1.5">
              <span>{nameOf(p.person.id)}</span>
              <NumberInput
                value={p.days}
                min={0}
                max={7}
                step={1}
                unit="days"
                ariaLabel={`${nameOf(p.person.id)}: days this week`}
                onChange={(n) => setWeekCrew(week.monday, p.person.id, Math.max(0, Math.round(n)))}
              />
              {p.overridden && (
                <button
                  type="button"
                  className="text-xs text-stone-500 underline decoration-dotted dark:text-stone-400"
                  onClick={() => setWeekCrew(week.monday, p.person.id, null)}
                >
                  usual ({p.usualDays})
                </button>
              )}
            </span>
          ))}
          {week.crew.length === 0 && (
            <span className="text-stone-500 dark:text-stone-400">
              No one is active. Add people in Settings.
            </span>
          )}
        </div>
      )}
      {groups.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {groups.map((g, i) => (
            <li
              key={g.parent?.id ?? `loose-${i}`}
              className={clsx(
                'flex flex-wrap items-center gap-1',
                g.parent && 'rounded-md border border-stone-200 px-1.5 py-1 dark:border-stone-700',
              )}
            >
              {g.parent && (
                <Link
                  to={`/tasks/${g.parent.id}`}
                  className="mr-1 text-xs text-stone-600 underline decoration-dotted dark:text-stone-300"
                >
                  {g.parent.title}
                </Link>
              )}
              {g.items.map((it) => (
                <WeekChip key={it.task.id} item={it} dayHours={dayHours} />
              ))}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function WeekChip({ item, dayHours }: { item: SeasonItem; dayHours: number }) {
  const { task, size, rolled } = item
  return (
    <span
      draggable
      onDragStart={(e) => {
        dragging = task.id
        e.dataTransfer.setData(TASK_DRAG_TYPE, task.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      onDragEnd={() => (dragging = null)}
      className="inline-flex cursor-grab items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-sm dark:bg-stone-800"
      title={task.plannedFor ? `On ${task.plannedFor}` : undefined}
    >
      <Link to={`/tasks/${task.id}`} draggable={false}>
        {task.title}
      </Link>
      <span className="text-xs tabular-nums text-stone-500 dark:text-stone-400">
        {size !== undefined ? formatSize(size, dayHours) : 'not sized'}
      </span>
      {rolled > 0 && (
        <span
          className="text-xs text-amber-700 dark:text-amber-300"
          title={`Slid ${rolled} ${rolled === 1 ? 'week' : 'weeks'}`}
        >
          ↻{rolled}w
        </span>
      )}
    </span>
  )
}

function TrayChip({ task, label, size }: { task: Task; label?: string; size?: string }) {
  return (
    <li
      draggable
      onDragStart={(e) => {
        dragging = task.id
        e.dataTransfer.setData(TASK_DRAG_TYPE, task.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      onDragEnd={() => (dragging = null)}
      className="flex cursor-grab items-baseline gap-2 rounded border border-stone-200 px-2 py-1 text-sm hover:border-lime-600 dark:border-stone-700"
      title={task.title}
    >
      <span className="min-w-0 flex-1 truncate">{label ?? task.title}</span>
      {size && <span className="shrink-0 text-xs text-stone-500 dark:text-stone-400">{size}</span>}
    </li>
  )
}

/** One list in the tray: its open work on no week, projects with what of them is loose. */
function SeasonTray({ bucket, today }: { bucket: Bucket; today: string }) {
  const state = useFarmStore((s) => s.state)
  const dayHours = dayHoursOf(state.farm)
  const [all, setAll] = useState(false)
  const byOrder = (a: Task, b: Task) => a.order - b.order || a.createdAt - b.createdAt
  const tasks = live
    .tasks(state)
    .filter((t) => t.bucket === bucket && !t.projectId && !t.done)
    .filter((t) =>
      isHolder(state, t) ? openSteps(state, t.id).some((s) => !weekOfTask(s)) : !weekOfTask(t),
    )
    // Plates in season are a reminder that keeping up needs room; resting ones are not.
    .filter(
      (t) => bucket !== 'recurring' || dueState(t, live.logs(state), today) !== 'out-of-season',
    )
    .sort(byOrder)
  if (tasks.length === 0) return null
  const shown = all ? tasks : tasks.slice(0, 8)
  const fmt = (m?: number) => (m ? formatSize(m, dayHours) : undefined)
  return (
    <section className="mt-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
        {bucketName(state.farm, bucket)}
      </h3>
      <ul className="mt-1 space-y-1">
        {shown.map((t) => {
          if (!isHolder(state, t)) {
            const every =
              t.bucket === 'recurring' && t.intervalDays ? ` · every ${t.intervalDays} d` : ''
            const size = fmt(itemSize(state, t))
            return (
              <TrayChip
                key={t.id}
                task={t}
                size={size ? `${size}${every}` : every.slice(3) || undefined}
              />
            )
          }
          const loose = openSteps(state, t.id)
            .filter((s) => !weekOfTask(s))
            .sort(byOrder)
          return (
            <li key={t.id} className="pt-1">
              <ul className="space-y-1">
                <TrayChip
                  task={t}
                  label={`${t.title}${isProject(t) ? '' : ''}`}
                  size={`${loose.length} ${loose.length === 1 ? 'step' : 'steps'}${
                    fmt(loose.reduce((n, s) => n + (sizeOf(s) ?? 0), 0))
                      ? ` · ${fmt(loose.reduce((n, s) => n + (sizeOf(s) ?? 0), 0))}`
                      : ''
                  }`}
                />
              </ul>
              <ul className="mt-1 space-y-1 border-l-2 border-stone-200 pl-2 dark:border-stone-700">
                {loose.map((s) => (
                  <TrayChip key={s.id} task={s} size={fmt(sizeOf(s))} />
                ))}
              </ul>
            </li>
          )
        })}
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
