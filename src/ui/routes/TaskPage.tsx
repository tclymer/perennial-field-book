import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import clsx from 'clsx'
import { useFarmStore } from '@/state/store'
import { live } from '@/events/reduce'
import { today } from '@/state/actions'
import {
  completeTask,
  deleteTask,
  moveTask,
  wakeTask,
  reopenTask,
  undoCompletion,
  undoEvents,
  updateTask,
} from '@/state/taskActions'
import {
  bucketName,
  isHolder,
  isProject as isProjectTask,
  isInSeason,
  isResting,
  monthOf,
  parseSeason,
} from '@/engine/tasks'
import { SeasonDone, monthName } from '@/ui/tasks/SeasonDone'
import { dayLong, dayShort, planDay, workDaysOf } from '@/engine/plan'
import { planTask } from '@/state/planActions'
import { nextWeekDays, PlanChip, plannableDays } from '@/ui/plan/PlanParts'
import { hoursOf } from '@/engine/logs'
import { allCategories } from '@/model/categories'
import type { NewEvent } from '@/events/types'
import { BUCKETS, type Bucket, type Task } from '@/model/types'
import { Button, Card, Field, NumberInput, PageHeader, Pill, inputClass } from '@/ui/components'
import { DoneSheet, type DoneSheetResult } from '@/ui/tasks/DoneSheet'
import { QuickAdd } from '@/ui/tasks/QuickAdd'
import { TargetPicker } from '@/ui/tasks/TargetPicker'
import { TaskRow, lastDoneText } from '@/ui/tasks/TaskRow'
import { Toast } from '@/ui/tasks/Toast'
import { useTaskDrag } from '@/ui/tasks/useTaskDrag'
import { shortNamer } from '@/engine/people'
import { dayHoursOf, formatSize, projectSize, type ProjectSize } from '@/engine/effort'
import { EstimatePicker } from '@/ui/tasks/EstimatePicker'
import { yearlyNote } from '@/engine/yearly'
import { WeekPicker } from '@/ui/plan/WeekPicker'

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

export default function TaskPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const state = useFarmStore((s) => s.state)
  const task = state.tasks[id]
  const date = today()
  const planToday = planDay(date, workDaysOf(state.farm))
  const [title, setTitle] = useState(task?.title ?? '')
  const [notes, setNotes] = useState(task?.notes ?? '')
  const [season, setSeason] = useState(task?.season ?? '')
  const [sheet, setSheet] = useState<Task | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [toast, setToast] = useState<{ message: string; undo?: NewEvent[] } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    setTitle(task?.title ?? '')
    setNotes(task?.notes ?? '')
    setSeason(task?.season ?? '')
  }, [task?.id, task?.title, task?.notes, task?.season])

  if (!task || task.deleted) {
    return (
      <div className="space-y-3">
        <PageHeader title="Task" />
        <Card>
          <p className="text-sm">
            That task is not here.{' '}
            <Link to="/tasks" className="underline decoration-dotted">
              Back to tasks
            </Link>
          </p>
        </Card>
      </div>
    )
  }

  const project = task.projectId ? state.tasks[task.projectId] : undefined
  const isProject = isProjectTask(task)
  const dayHours = dayHoursOf(state.farm)
  const size = projectSize(state, task)
  const subtasks = live
    .tasks(state)
    .filter((t) => t.projectId === task.id)
    .sort((a, b) => Number(a.done ?? false) - Number(b.done ?? false) || a.order - b.order)
  const logs = live
    .logs(state)
    .filter((l) => l.taskId === task.id)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const people = live.people(state).filter((p) => p.active || p.id === task.ownerId)
  const nameOf = shortNamer(state)
  const openSubtasks = subtasks.filter((t) => !t.done)
  // Hooks must run every render; the early return above has already handled a missing task.
  const drag = useTaskDrag(openSubtasks, { bucket: task.bucket, projectId: task.id })
  const projects = live.tasks(state).filter((t) => isProjectTask(t) && t.id !== task.id)

  const file = (t: Task, values: DoneSheetResult) => {
    const undo = completeTask(t.id, values)
    setSheet(null)
    setToast({
      message: t.bucket === 'recurring' ? `Logged ${t.title}.` : `Done: ${t.title}.`,
      undo,
    })
  }

  const toggleMonth = (m: number) => {
    const cur = task.seasonMonths ?? []
    const next = cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m].sort((a, b) => a - b)
    updateTask(task.id, { seasonMonths: next.length ? next : null })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={task.title}
        subtitle={
          project
            ? `In ${project.title}`
            : `${bucketName(state.farm, task.bucket)}${task.done ? ' · done' : ''}`
        }
      >
        <div className="flex flex-wrap gap-2">
          {project && (
            <Link to={`/tasks/${project.id}`} className="text-sm underline decoration-dotted">
              {project.title}
            </Link>
          )}
          <Link to="/tasks" className="text-sm underline decoration-dotted">
            All tasks
          </Link>
        </div>
      </PageHeader>

      {!isProject && (
        <Card className="flex flex-wrap items-center gap-2">
          {task.done ? (
            <>
              <Pill tone="good">Done {task.doneAt}</Pill>
              <Button
                onClick={() => undoCompletion(task.id)}
                title="It was checked by mistake: remove the log and reopen"
              >
                Undo check-off
              </Button>
              <Button
                variant="ghost"
                onClick={() => reopenTask(task.id)}
                title="The work was done and is logged, but it needs doing again"
              >
                Needs doing again
              </Button>
            </>
          ) : (
            <Button variant="primary" onClick={() => setSheet(task)}>
              {task.bucket === 'recurring' ? 'Did it, log it' : 'Done, log it'}
            </Button>
          )}
          {task.bucket === 'recurring' && (
            <span className="text-sm text-stone-500 dark:text-stone-400">
              {lastDoneText(task, live.logs(state), date)}
            </span>
          )}
          {task.bucket === 'recurring' &&
            (isResting(task, date) ? (
              <span className="flex items-center gap-2 text-sm text-stone-500 dark:text-stone-400">
                Done for the season, back in {monthName(task.restUntil!)}.
                <Button variant="ghost" onClick={() => wakeTask(task.id)}>
                  Bring it back now
                </Button>
              </span>
            ) : (
              isInSeason(task, monthOf(date)) && (
                <span className="text-sm">
                  <SeasonDone
                    task={task}
                    today={date}
                    onRested={(message, undo) => setToast({ message, undo })}
                  />
                </span>
              )
            ))}
        </Card>
      )}

      <Card className="space-y-3">
        <Field label="Title">
          <input
            className={inputClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => {
              const v = title.trim()
              if (v && v !== task.title) updateTask(task.id, { title: v })
              else setTitle(task.title)
            }}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          {!project && (
            <Field label="List">
              <select
                className={inputClass}
                value={task.bucket}
                onChange={(e) => moveTask(task.id, e.target.value as Bucket)}
              >
                {BUCKETS.map((b) => (
                  <option key={b} value={b}>
                    {bucketName(state.farm, b)}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {!isProject && projects.length > 0 && (
            <Field label="Part of project">
              <select
                className={inputClass}
                value={task.projectId ?? ''}
                onChange={(e) => updateTask(task.id, { projectId: e.target.value || null })}
              >
                <option value="">None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Category">
            <select
              className={inputClass}
              value={task.category ?? ''}
              onChange={(e) => updateTask(task.id, { category: e.target.value || null })}
            >
              <option value="">None</option>
              {allCategories(state.farm?.categories).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Owner">
            <select
              className={inputClass}
              value={task.ownerId ?? ''}
              onChange={(e) => updateTask(task.id, { ownerId: e.target.value || null })}
            >
              <option value="">Anyone</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {nameOf(p.id)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {!task.done && isHolder(state, task) && (
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Its steps go on days, not the task itself. It is done when the last of them is.
          </p>
        )}
        {!task.done && !isHolder(state, task) && (
          // Not a Field: that is a <label>, and a tap anywhere in it would press the first day.
          <div className="flex flex-col gap-1 text-sm" role="group" aria-label="Day">
            <span className="text-stone-600 dark:text-stone-400">Day</span>
            {[
              {
                days: plannableDays(state, date),
                label: (d: string) => dayLong(d, date, planToday),
              },
              {
                days: nextWeekDays(state, date),
                label: (d: string) => `${dayShort(d)} ${Number(d.slice(8))}`,
                heading: 'Next week',
              },
            ].map(({ days, label, heading }) => (
              <div key={heading ?? 'this'} className="flex flex-wrap items-center gap-1.5">
                {heading && (
                  <span className="mr-1 text-xs text-stone-500 dark:text-stone-400">{heading}</span>
                )}
                {days.map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={task.plannedFor === d}
                    onClick={() => planTask(task.id, task.plannedFor === d ? null : d)}
                    className={clsx(
                      'rounded-full border px-3 py-1 text-sm',
                      task.plannedFor === d
                        ? 'border-lime-700 bg-lime-700 text-white'
                        : 'border-stone-300 dark:border-stone-600',
                    )}
                  >
                    {label(d)}
                  </button>
                ))}
              </div>
            ))}
            <span className="text-xs text-stone-400 dark:text-stone-500">
              {task.plannedFor && task.plannedFor < planToday
                ? `Not done on its day, so it shows on ${dayLong(planToday, date, planToday).toLowerCase()}.`
                : 'A day this week or next. Tap it again to take it off.'}
            </span>
          </div>
        )}
        {!task.done && <WeekPicker task={task} today={date} />}
        {task.addedBy && state.people[task.addedBy] && (
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Added by {nameOf(task.addedBy)}
          </p>
        )}
        <Field label="Where">
          <TargetPicker
            targets={task.targets}
            onChange={(targets) => updateTask(task.id, { targets })}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Season" hint="Free words; the months below are what the app uses.">
            <input
              className={inputClass}
              value={season}
              placeholder="late fall, before cold weather…"
              onChange={(e) => setSeason(e.target.value)}
              onBlur={() => {
                const v = season.trim()
                if (v === (task.season ?? '')) return
                const parsed = v ? parseSeason(v) : null
                updateTask(task.id, {
                  season: v || null,
                  ...(parsed ? { seasonMonths: parsed.months } : v ? {} : { seasonMonths: null }),
                })
              }}
            />
          </Field>
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-stone-600 dark:text-stone-400">Months</span>
            <div className="flex flex-wrap gap-1">
              {MONTHS.map((m, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Month ${i + 1}`}
                  aria-pressed={task.seasonMonths?.includes(i + 1) ?? false}
                  onClick={() => toggleMonth(i + 1)}
                  className={clsx(
                    'h-7 w-7 rounded-full border text-xs',
                    task.seasonMonths?.includes(i + 1)
                      ? 'border-lime-700 bg-lime-700 text-white'
                      : 'border-stone-300 dark:border-stone-600 text-stone-600 dark:text-stone-400',
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>
        {isProject && (
          <div className="flex flex-col gap-1 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={task.repeatsYearly ?? false}
                onChange={(e) => updateTask(task.id, { repeatsYearly: e.target.checked || null })}
              />
              Every year
            </label>
            <span className="text-xs text-stone-500 dark:text-stone-400">
              {task.repeatsYearly
                ? task.seasonMonths?.length
                  ? yearlyNote(state, task)
                  : 'Pick its months above, so it knows when to come back.'
                : 'A project done each year with the same steps comes back by itself, a month before its months.'}
            </span>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {task.bucket === 'recurring' && (
            <Field label="Every (days)" hint="Optional. Adds a due hint.">
              <NumberInput
                value={task.intervalDays ?? 0}
                min={0}
                max={3660}
                step={1}
                onChange={(n) => updateTask(task.id, { intervalDays: n > 0 ? n : null })}
              />
            </Field>
          )}
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input
              type="checkbox"
              checked={task.needsDiscussion ?? false}
              onChange={(e) => updateTask(task.id, { needsDiscussion: e.target.checked || null })}
            />
            Needs discussion
          </label>
        </div>
        {isProject && size.fromSteps ? (
          <ProjectSizeLine size={size} dayHours={dayHours} />
        ) : (
          <>
            <EstimatePicker
              task={task}
              label={isProject ? 'Rough size, until its steps have estimates' : 'Takes'}
            />
            {isProject && <ProjectSizeLine size={size} dayHours={dayHours} />}
          </>
        )}
        <Field label="Notes">
          <textarea
            className={clsx(inputClass, 'min-h-20')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => {
              const v = notes.trim()
              if (v !== (task.notes ?? '')) updateTask(task.id, { notes: v || null })
            }}
          />
        </Field>
      </Card>

      {(isProject || subtasks.length > 0 || !task.done) && (
        <Card>
          <h2 className="font-semibold">Subtasks</h2>
          <div className="mt-2">
            <QuickAdd bucket={task.bucket} projectId={task.id} placeholder="Add a subtask…" />
          </div>
          <ul
            className={clsx(
              'mt-1 divide-y divide-stone-100 dark:divide-stone-800',
              drag.overEnd && 'ring-2 ring-lime-600',
            )}
            {...drag.containerProps}
          >
            {subtasks.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                today={date}
                onCheck={t.done ? undefined : setSheet}
                onDelete={(x) => {
                  deleteTask(x.id)
                  setToast({
                    message: `Deleted ${x.title}.`,
                    undo: [{ type: 'task.restore', payload: { id: x.id } }],
                  })
                }}
                handle
                extra={
                  t.done ? undefined : (
                    <PlanChip task={t} today={date} notify={(n) => setToast(n)} />
                  )
                }
                dragProps={t.done ? undefined : drag.rowProps(t)}
                handleProps={t.done ? undefined : drag.handleProps(t)}
                lifted={drag.touching === t.id}
                dropIndicator={drag.indicator(t.id)}
              />
            ))}
            {subtasks.length === 0 && (
              <li className="py-2 text-sm text-stone-500 dark:text-stone-400">
                None yet. Any task can have them.
              </li>
            )}
          </ul>
        </Card>
      )}

      {logs.length > 0 && (
        <Card>
          <h2 className="font-semibold">Work logged</h2>
          <ul className="mt-2 divide-y divide-stone-100 dark:divide-stone-800 text-sm">
            {logs.map((l) => (
              <li key={l.id} className="flex flex-wrap items-baseline gap-2 py-1.5">
                <span className="tabular-nums">{l.date}</span>
                <span className="text-stone-600 dark:text-stone-400">
                  {l.personIds.map((p) => nameOf(p) ?? 'someone').join(', ') || 'nobody named'}
                </span>
                {hoursOf(l) > 0 && <span className="tabular-nums">{hoursOf(l).toFixed(2)} h</span>}
                {l.notes && <span className="text-stone-500 dark:text-stone-400">{l.notes}</span>}
              </li>
            ))}
          </ul>
          <Link to="/logs" className="mt-2 inline-block text-xs underline decoration-dotted">
            All logs
          </Link>
        </Card>
      )}

      <Card>
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>Delete this {isProject ? 'project and hide its subtasks' : 'task'}?</span>
            <Button
              variant="danger"
              onClick={() => {
                deleteTask(task.id)
                navigate('/tasks')
              }}
            >
              Delete
            </Button>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Keep
            </Button>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            Delete
          </Button>
        )}
      </Card>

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

/** "~2 days left of ~5 · 2 steps not sized": a project's size, from its steps or its own. */
function ProjectSizeLine({ size, dayHours }: { size: ProjectSize; dayHours: number }) {
  if (size.total === undefined) return null
  const parts = [
    size.left === size.total
      ? `${formatSize(size.total, dayHours)} of crew time`
      : `${formatSize(size.left ?? 0, dayHours)} left of ${formatSize(size.total, dayHours)}`,
  ]
  if (size.unsized) {
    parts.push(`${size.unsized} ${size.unsized === 1 ? 'step' : 'steps'} not sized`)
  }
  return (
    <p className="text-sm text-stone-600 dark:text-stone-300">
      <span className="text-stone-500 dark:text-stone-400">Size: </span>
      {parts.join(' · ')}
      {size.fromSteps && (
        <span className="block text-xs text-stone-400 dark:text-stone-500">
          Added up from its subtasks' estimates.
        </span>
      )}
    </p>
  )
}
