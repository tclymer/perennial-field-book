import { useFarmStore } from '@/state/store'
import { monthLabel, placeableWeeks, weekLabel, weekOfTask } from '@/engine/season'
import { isHolder } from '@/engine/tasks'
import type { Task } from '@/model/types'
import { placeOnWeek } from '@/state/planActions'
import { inputClass } from '@/ui/components'

/**
 * A week of the season planner for a task, without dragging (DESIGN.md §3.11). For a task
 * with subtasks it places those of them on no week.
 */
export function WeekPicker({ task, today }: { task: Task; today: string }) {
  const state = useFarmStore((s) => s.state)
  const weeks = placeableWeeks(state, today)
  const holder = isHolder(state, task)
  const current = holder ? '' : (weekOfTask(task) ?? '')
  const months = new Map<string, string[]>()
  for (const w of weeks) months.set(monthLabel(w), [...(months.get(monthLabel(w)) ?? []), w])
  const past = current && !weeks.includes(current)
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label className="flex flex-wrap items-center gap-2">
        <span className="text-stone-600 dark:text-stone-400">
          {holder ? 'Put its subtasks on a week' : 'Week'}
        </span>
        <select
          className={`${inputClass} w-auto`}
          value={current}
          onChange={(e) => placeOnWeek(task.id, e.target.value || null)}
        >
          <option value="">{holder ? 'Choose a week…' : 'No week'}</option>
          {past && <option value={current}>Week of {weekLabel(current)} (past)</option>}
          {[...months].map(([month, ws]) => (
            <optgroup key={month} label={month}>
              {ws.map((w) => (
                <option key={w} value={w}>
                  Week of {weekLabel(w)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <span className="text-xs text-stone-400 dark:text-stone-500">
        {holder
          ? 'Each subtask on no week goes on the one you choose. The Season view shows them all.'
          : 'For planning the season. Put it on a day when its week comes.'}
      </span>
    </div>
  )
}
