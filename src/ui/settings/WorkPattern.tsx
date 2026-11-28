import { useState } from 'react'
import clsx from 'clsx'
import { useFarmStore } from '@/state/store'
import { dayHoursOf } from '@/engine/effort'
import { workDaysOf } from '@/engine/plan'
import type { Person } from '@/model/types'
import { updatePerson } from '@/state/people'
import { NumberInput } from '@/ui/components'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

const chip = (on: boolean) =>
  clsx(
    'rounded-full border px-2 py-0.5 text-xs',
    on ? 'border-lime-700 bg-lime-700 text-white' : 'border-stone-300 dark:border-stone-600',
  )

const toggle = (list: readonly number[], n: number) =>
  (list.includes(n) ? list.filter((x) => x !== n) : [...list, n]).sort((a, b) => a - b)

const daysText = (days: readonly number[]) => days.map((d) => DAYS[d - 1]).join(', ')

/**
 * When a person works, for the season planner's crew time (DESIGN.md §3.11): their usual days
 * and hours, and a different pattern for some months, such as two days a week in winter.
 */
export function WorkPattern({ person }: { person: Person }) {
  const farm = useFarmStore((s) => s.state.farm)
  const [open, setOpen] = useState(false)
  const farmDays = workDaysOf(farm)
  const days = person.workDays?.length ? person.workDays : farmDays
  const hours = person.dayHours ?? dayHoursOf(farm)
  const s = person.seasonal
  const summary = `${daysText(days)} · ${hours} h${
    s?.months.length
      ? `; ${s.months.map((m) => MONTH_NAMES[m - 1]).join(', ')}: ${daysText(s.workDays)}${s.dayHours ? ` · ${s.dayHours} h` : ''}`
      : ''
  }`
  return (
    <div className="basis-full pl-1 text-xs">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="text-stone-500 underline decoration-dotted dark:text-stone-400"
        title="When they work, for the season planner"
      >
        Works {summary}
      </button>
      {open && (
        <div className="mt-1.5 space-y-2 rounded-md border border-stone-200 p-2 dark:border-stone-700">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 w-20 text-stone-500 dark:text-stone-400">Usually</span>
            {DAYS.map((d, i) => (
              <button
                key={d}
                type="button"
                aria-pressed={days.includes(i + 1)}
                aria-label={`${person.name} usually works ${d}`}
                onClick={() => {
                  const next = toggle(days, i + 1)
                  if (next.length) updatePerson(person.id, { workDays: next })
                }}
                className={chip(days.includes(i + 1))}
              >
                {d}
              </button>
            ))}
            <NumberInput
              value={hours}
              min={1}
              max={24}
              step={0.5}
              unit="h a day"
              ariaLabel={`${person.name}: hours a day`}
              className="ml-2"
              onChange={(n) => updatePerson(person.id, { dayHours: n > 0 ? n : null })}
            />
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!!s}
              onChange={(e) =>
                updatePerson(person.id, {
                  seasonal: e.target.checked ? { months: [], workDays: days.slice(0, 2) } : null,
                })
              }
            />
            Different in some months
          </label>
          {s && (
            <>
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 w-20 text-stone-500 dark:text-stone-400">In</span>
                {MONTHS.map((m, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={s.months.includes(i + 1)}
                    aria-label={`${person.name}: different in ${MONTH_NAMES[i]}`}
                    onClick={() =>
                      updatePerson(person.id, {
                        seasonal: { ...s, months: toggle(s.months, i + 1) },
                      })
                    }
                    className={clsx(chip(s.months.includes(i + 1)), 'w-6 px-0')}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 w-20 text-stone-500 dark:text-stone-400">They work</span>
                {DAYS.map((d, i) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={s.workDays.includes(i + 1)}
                    aria-label={`${person.name} works ${d} in those months`}
                    onClick={() => {
                      const next = toggle(s.workDays, i + 1)
                      if (next.length) {
                        updatePerson(person.id, { seasonal: { ...s, workDays: next } })
                      }
                    }}
                    className={chip(s.workDays.includes(i + 1))}
                  >
                    {d}
                  </button>
                ))}
                <NumberInput
                  value={s.dayHours ?? hours}
                  min={1}
                  max={24}
                  step={0.5}
                  unit="h a day"
                  ariaLabel={`${person.name}: hours a day in those months`}
                  className="ml-2"
                  onChange={(n) =>
                    updatePerson(person.id, {
                      seasonal: {
                        months: s.months,
                        workDays: s.workDays,
                        ...(n > 0 && n !== hours ? { dayHours: n } : {}),
                      },
                    })
                  }
                />
              </div>
            </>
          )}
          <p className="text-stone-400 dark:text-stone-500">
            Only the farm's working days count ({daysText(farmDays)}). Days off for one week are set
            on that week in the Season view.
          </p>
        </div>
      )}
    </div>
  )
}
