import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { useFarmStore } from '@/state/store'
import { live } from '@/events/reduce'
import { today } from '@/state/actions'
import {
  completeTask,
  deleteTask,
  moveTask,
  nudgeTask,
  reopenTask,
  undoCompletion,
  undoEvents,
  undoLog,
} from '@/state/taskActions'
import { addDays, bucketName, sortRecurring, thisWeek } from '@/engine/tasks'
import type { NewEvent } from '@/events/types'
import { BUCKETS, BUCKET_HINTS, type Bucket, type Task } from '@/model/types'
import { Button, Card, PageHeader, inputClass } from '@/ui/components'
import { useIsDesktop } from '@/ui/useIsDesktop'
import { DoneSheet, type DoneSheetResult } from '@/ui/tasks/DoneSheet'
import { QuickAdd } from '@/ui/tasks/QuickAdd'
import { TaskRow } from '@/ui/tasks/TaskRow'
import { Toast } from '@/ui/tasks/Toast'
import { useTaskDrag } from '@/ui/tasks/useTaskDrag'
import { WeekBoard } from '@/ui/plan/WeekBoard'
import { SeasonBoard } from '@/ui/plan/SeasonBoard'
import WeekPage from './WeekPage'

/** The lists that carry the week go across the top; the slower two sit below them. */
const TOP_ROW: Bucket[] = ['now', 'soon', 'recurring']
const SECOND_ROW: Bucket[] = ['later', 'project']

/** Buckets as columns on a desktop; one bucket at a time on a phone. */
export default function TasksPage() {
  const isDesktop = useIsDesktop()
  // The phone's job is this week, not the whole board.
  if (!isDesktop) return <WeekPage />
  return <TasksBoard />
}

function TasksBoard() {
  const state = useFarmStore((s) => s.state)
  const isDesktop = useIsDesktop()
  const [params, setParams] = useSearchParams()
  const picked = (params.get('bucket') as Bucket | null) ?? 'now'
  // The week is what a desktop opens on; a link to one list opens the lists.
  const view = params.get('view') ?? (params.get('bucket') ? 'lists' : 'week')
  // A phone has no week board here: Today is its week.
  const shownView = !isDesktop && view === 'week' ? 'lists' : view
  const date = today()
  const [sheet, setSheet] = useState<Task | null>(null)
  const [toast, setToast] = useState<{ message: string; undo?: NewEvent[] } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])

  const file = (task: Task, values: DoneSheetResult) => {
    const undo = completeTask(task.id, values)
    setSheet(null)
    setToast({
      message: task.bucket === 'recurring' ? `Logged ${task.title}.` : `Done: ${task.title}.`,
      undo,
    })
  }

  const remove = (task: Task) => {
    deleteTask(task.id)
    setToast({
      message: `Deleted ${task.title}.`,
      undo: [{ type: 'task.restore', payload: { id: task.id } }],
    })
  }

  const rest = (message: string, undo: NewEvent[]) => setToast({ message, undo })

  const columns = BUCKETS.filter((b) => b === picked)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tasks"
        subtitle={`${live.tasks(state).filter((t) => !t.done).length} open`}
      >
        <Link to="/import/keep" className="text-sm underline decoration-dotted">
          Paste a list
        </Link>
      </PageHeader>

      {
        <div className="flex gap-1.5" role="group" aria-label="View">
          {(
            [
              ...(isDesktop ? ([['week', 'Week']] as const) : []),
              ['lists', 'Lists'],
              ['season', 'Season'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setParams({ view: v })}
              aria-pressed={shownView === v}
              className={clsx(
                'rounded-full border px-3 py-1 text-sm',
                shownView === v
                  ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
                  : 'border-stone-300 dark:border-stone-600 text-stone-700 dark:text-stone-300',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      }

      {view === 'season' ? (
        <SeasonBoard today={date} />
      ) : isDesktop && view === 'week' ? (
        <WeekBoard today={date} />
      ) : (
        <>
          {!isDesktop && (
            <div className="flex flex-wrap gap-1.5">
              {BUCKETS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setParams({ bucket: b })}
                  aria-pressed={picked === b}
                  className={clsx(
                    'rounded-full border px-3 py-1 text-sm',
                    picked === b
                      ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
                      : 'border-stone-300 dark:border-stone-600 text-stone-700 dark:text-stone-300',
                  )}
                >
                  {bucketName(state.farm, b)}
                </button>
              ))}
            </div>
          )}

          {isDesktop ? (
            <div className="space-y-3">
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {TOP_ROW.map((bucket) => (
                  <Column
                    key={bucket}
                    bucket={bucket}
                    today={date}
                    onCheck={setSheet}
                    onDelete={remove}
                    onRest={rest}
                  />
                ))}
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {SECOND_ROW.map((bucket) => (
                  <Column
                    key={bucket}
                    bucket={bucket}
                    today={date}
                    onCheck={setSheet}
                    onDelete={remove}
                    onRest={rest}
                  />
                ))}
              </div>
            </div>
          ) : (
            columns.map((bucket) => (
              <Column
                key={bucket}
                bucket={bucket}
                today={date}
                onCheck={setSheet}
                onDelete={remove}
                onRest={rest}
              />
            ))
          )}

          <SeasonAndDone today={date} onCheck={setSheet} />
        </>
      )}

      {sheet && (
        <DoneSheet
          title={sheet.bucket === 'recurring' ? `Did: ${sheet.title}` : `Done: ${sheet.title}`}
          initial={{
            durationMinutes: sheet.estimatedMinutes,
            category: sheet.category,
            targets: sheet.targets,
          }}
          onSubmit={(v) => file(sheet, v)}
          onClose={() => setSheet(null)}
        />
      )}
      {toast && (
        <Toast
          message={toast.message}
          onUndo={toast.undo ? () => undoEvents(toast.undo!) : undefined}
          onClose={closeToast}
        />
      )}
    </div>
  )
}

function Column({
  bucket,
  today,
  onCheck,
  onDelete,
  onRest,
}: {
  bucket: Bucket
  today: string
  onCheck: (task: Task) => void
  onDelete: (task: Task) => void
  onRest: (message: string, undo: NewEvent[]) => void
}) {
  const state = useFarmStore((s) => s.state)
  const [showDone, setShowDone] = useState(false)
  const all = live.tasks(state).filter((t) => t.bucket === bucket && !t.projectId)
  const byOrder = (a: Task, b: Task) => a.order - b.order || a.createdAt - b.createdAt
  const open =
    bucket === 'recurring'
      ? sortRecurring(
          all.filter((t) => !t.done),
          live.logs(state),
          today,
        )
      : all.filter((t) => !t.done).sort(byOrder)
  const done = all
    .filter((t) => t.done)
    .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))
  const drag = useTaskDrag(open, { bucket, projectId: null })

  return (
    <Card className={clsx('flex min-h-40 flex-col', drag.overEnd && 'ring-2 ring-lime-600')}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{bucketName(state.farm, bucket)}</h2>
        <span className="text-sm tabular-nums text-stone-500 dark:text-stone-400">
          {open.length}
        </span>
      </div>
      <p className="text-xs text-stone-500 dark:text-stone-400">{BUCKET_HINTS[bucket]}</p>
      <div className="mt-2">
        <QuickAdd bucket={bucket} placeholder={bucket === 'project' ? 'New project…' : 'Add…'} />
      </div>
      {/* A long list scrolls inside its own column so it never pushes the others off screen. */}
      <ul
        className="mt-1 max-h-[26rem] flex-1 divide-y divide-stone-100 overflow-y-auto dark:divide-stone-800"
        {...drag.containerProps}
      >
        {open.map((t) => (
          <li key={t.id} className="group">
            <div className="flex items-start gap-1">
              <div className="min-w-0 flex-1">
                <ul>
                  <TaskRow
                    task={t}
                    today={today}
                    onCheck={onCheck}
                    onDelete={onDelete}
                    handle
                    onRest={onRest}
                    dragProps={drag.rowProps(t)}
                    handleProps={drag.handleProps(t)}
                    lifted={drag.touching === t.id}
                    dropIndicator={drag.indicator(t.id)}
                  />
                </ul>
              </div>
              <RowActions task={t} />
            </div>
          </li>
        ))}
        {open.length === 0 && (
          <li className="py-2 text-sm text-stone-500 dark:text-stone-400">Nothing here.</li>
        )}
      </ul>
      {done.length > 0 && (
        <div className="mt-2 border-t border-stone-100 dark:border-stone-800 pt-2">
          <button
            type="button"
            onClick={() => setShowDone((s) => !s)}
            className="text-xs text-stone-500 underline decoration-dotted dark:text-stone-400"
          >
            {showDone ? 'Hide' : 'Show'} {done.length} done
          </button>
          {showDone && (
            <ul className="mt-1 divide-y divide-stone-100 dark:divide-stone-800">
              {done.map((t) => (
                <li key={t.id} className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <ul>
                      <TaskRow task={t} today={today} compact />
                    </ul>
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() => undoCompletion(t.id)}
                    title="Checked by mistake: remove the log and reopen"
                  >
                    Undo
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => reopenTask(t.id)}
                    title="Keep the log; it needs doing again"
                  >
                    Again
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}

/** Up, down, and move-to for touch screens, where dragging is not reliable. */
function RowActions({ task }: { task: Task }) {
  const farm = useFarmStore((s) => s.state.farm)
  return (
    <div className="flex shrink-0 items-center gap-0.5 pt-2 opacity-60 md:hidden">
      <button
        type="button"
        aria-label="Move up"
        onClick={() => nudgeTask(task.id, -1)}
        className="rounded px-1 text-xs text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
      >
        ↑
      </button>
      <button
        type="button"
        aria-label="Move down"
        onClick={() => nudgeTask(task.id, 1)}
        className="rounded px-1 text-xs text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
      >
        ↓
      </button>
      <select
        aria-label="Move to another list"
        className={clsx(inputClass, 'w-6 appearance-none px-1 py-0.5 text-xs text-stone-500')}
        value=""
        onChange={(e) => {
          if (e.target.value) moveTask(task.id, e.target.value as Bucket)
        }}
      >
        <option value="">→</option>
        {BUCKETS.filter((b) => b !== task.bucket && b !== 'project').map((b) => (
          <option key={b} value={b}>
            {bucketName(farm, b)}
          </option>
        ))}
      </select>
    </div>
  )
}

/**
 * What the week view shows that a board cannot: items whose season has just opened, and the
 * last few things checked off, with a way to take one back.
 */
function SeasonAndDone({ today: date, onCheck }: { today: string; onCheck: (task: Task) => void }) {
  const state = useFarmStore((s) => s.state)
  const week = thisWeek(state, date)
  const since = addDays(date, -6)
  const lately = live
    .logs(state)
    .filter((l) => l.date >= since)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt))
    .slice(0, 8)
  if (week.opened.length === 0 && lately.length === 0) return null

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {week.opened.length > 0 && (
        <Card>
          <h2 className="font-semibold">The season has opened</h2>
          <ul className="mt-1 divide-y divide-stone-100 dark:divide-stone-800">
            {week.opened.map((t) => (
              <li key={t.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <ul>
                    <TaskRow task={t} today={date} onCheck={onCheck} compact />
                  </ul>
                </div>
                <Button onClick={() => moveTask(t.id, 'now')}>
                  → {bucketName(state.farm, 'now')}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {lately.length > 0 && (
        <Card>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-semibold">Done lately</h2>
            <Link to="/records" className="text-xs underline decoration-dotted">
              All logs
            </Link>
          </div>
          <ul className="mt-1 divide-y divide-stone-100 text-sm dark:divide-stone-800">
            {lately.map((l) => {
              const task = l.taskId ? state.tasks[l.taskId] : undefined
              return (
                <li key={l.id} className="flex flex-wrap items-baseline gap-x-2 py-1.5">
                  <span className="tabular-nums text-stone-500 dark:text-stone-400">
                    {l.date === date ? 'today' : l.date.slice(5)}
                  </span>
                  <span className="min-w-0 flex-1">
                    {task ? (
                      <Link to={`/tasks/${task.id}`} className="underline decoration-dotted">
                        {task.title}
                      </Link>
                    ) : (
                      (l.notes ?? 'Work logged')
                    )}
                  </span>
                  <Button variant="ghost" onClick={() => undoLog(l.id)}>
                    Undo
                  </Button>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}
