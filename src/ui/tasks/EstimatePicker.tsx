import { useState } from 'react'
import clsx from 'clsx'
import { useFarmStore } from '@/state/store'
import {
  dayHoursOf,
  describeEstimate,
  formatSize,
  parseDuration,
  sizeOf,
  weekMinutes,
} from '@/engine/effort'
import type { Task } from '@/model/types'
import { updateTask } from '@/state/taskActions'
import { inputClass } from '@/ui/components'

const chipClass = (on: boolean) =>
  clsx(
    'rounded-full border px-3 py-1 text-sm',
    on ? 'border-lime-700 bg-lime-700 text-white' : 'border-stone-300 dark:border-stone-600',
  )

/**
 * How long a job takes and how many people it takes (DESIGN.md §3.11): a row of durations, a
 * row of crew sizes, and a box for anything else ("90 min", "2.5 days").
 */
export function EstimatePicker({ task, label = 'Takes' }: { task: Task; label?: string }) {
  const farm = useFarmStore((s) => s.state.farm)
  const dayHours = dayHoursOf(farm)
  const day = dayHours * 60
  const durations: [string, number][] = [
    ['1 h', 60],
    ['2 h', 120],
    ['4 h', 240],
    ['½ day', day / 2],
    ['1 day', day],
    ['2 days', 2 * day],
    ['3 days', 3 * day],
    ['1 week', weekMinutes(farm)],
  ]
  const crew = Math.max(1, task.crew ?? 1)
  const [other, setOther] = useState('')
  const [bad, setBad] = useState(false)
  const chosen = durations.some(([, m]) => m === task.estimatedMinutes)
  const size = sizeOf(task)

  const setMinutes = (m: number | null) => updateTask(task.id, { estimatedMinutes: m })
  const applyOther = () => {
    if (!other.trim()) return
    const m = parseDuration(other, farm)
    setBad(m === null)
    if (m !== null) {
      setMinutes(m)
      setOther('')
    }
  }

  return (
    <div className="flex flex-col gap-1.5 text-sm" role="group" aria-label={label}>
      <span className="text-stone-600 dark:text-stone-400">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {durations.map(([text, m]) => (
          <button
            key={text}
            type="button"
            aria-pressed={task.estimatedMinutes === m}
            onClick={() => setMinutes(task.estimatedMinutes === m ? null : m)}
            className={chipClass(task.estimatedMinutes === m)}
          >
            {text}
          </button>
        ))}
        {task.estimatedMinutes && !chosen ? (
          <button
            type="button"
            aria-pressed
            onClick={() => setMinutes(null)}
            className={chipClass(true)}
            title="Tap to clear"
          >
            {describeEstimate({ estimatedMinutes: task.estimatedMinutes }, dayHours)}
          </button>
        ) : null}
        <input
          className={clsx(inputClass, 'w-28 py-1', bad && 'border-red-500')}
          value={other}
          placeholder="Other…"
          aria-label={`${label}: other duration`}
          onChange={(e) => {
            setOther(e.target.value)
            setBad(false)
          }}
          onBlur={applyOther}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyOther()
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-stone-500 dark:text-stone-400">People</span>
        {[1, 2, 3, 4, ...(crew > 4 ? [crew] : [])].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={crew === n}
            aria-label={`${n} ${n === 1 ? 'person' : 'people'}`}
            onClick={() => updateTask(task.id, { crew: n === 1 ? null : n })}
            className={chipClass(crew === n)}
          >
            {n}
          </button>
        ))}
      </div>
      <span className="text-xs text-stone-400 dark:text-stone-500">
        {bad
          ? 'Try "90 min", "1.5 h", or "2 days".'
          : size
            ? `${describeEstimate(task, dayHours)}: ${formatSize(size, dayHours)} of crew time. A day is ${dayHours} h.`
            : 'Optional. How long it takes, and how many people.'}
      </span>
    </div>
  )
}
