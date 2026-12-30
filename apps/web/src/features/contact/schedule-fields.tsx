import { ROUTINE_MIN_INTERVAL_MINUTES } from "@edamame/shared/routines"

import { FieldRow, RowInput, RowSelect } from "@/components/field-rows"
import { Group } from "@/components/grouped-list"

import {
  type Repeat,
  REPEATS,
  type ScheduleForm,
  WEEKDAYS,
} from "./schedule-form"

const INTERVALS = [
  { minutes: 5, label: "5 minutes" },
  { minutes: 15, label: "15 minutes" },
  { minutes: 30, label: "30 minutes" },
  { minutes: 60, label: "Hour" },
  { minutes: 180, label: "3 hours" },
  { minutes: 360, label: "6 hours" },
  { minutes: 720, label: "12 hours" },
  { minutes: 1440, label: "24 hours" },
]

const PICKER_CLASS = "ml-auto w-auto flex-none text-right text-tint scheme-dark"

interface ScheduleFieldsProps {
  value: ScheduleForm
  timezone: string
  onChange: (value: ScheduleForm) => void
}

function isRepeat(value: string): value is Repeat {
  return REPEATS.some((repeat) => repeat.value === value)
}

export function ScheduleFields({
  value,
  timezone,
  onChange,
}: ScheduleFieldsProps) {
  const { repeat } = value
  const hasTime = ["daily", "weekdays", "weekly"].includes(repeat)
  // A pea can set any interval: keep an unusual one selectable.
  const intervals = INTERVALS.some(
    (item) => item.minutes === value.everyMinutes,
  )
    ? INTERVALS
    : [
        ...INTERVALS,
        {
          minutes: value.everyMinutes,
          label: `${String(value.everyMinutes)} minutes`,
        },
      ]
  return (
    <Group
      title="When"
      footer={hasTime || repeat === "cron" ? `In ${timezone} time.` : undefined}
    >
      <FieldRow label="Repeat">
        <RowSelect
          value={repeat}
          onChange={(event) => {
            if (isRepeat(event.target.value)) {
              onChange({ ...value, repeat: event.target.value })
            }
          }}
        >
          {REPEATS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </RowSelect>
      </FieldRow>
      {repeat === "weekly" && (
        <FieldRow label="On">
          <RowSelect
            value={value.weekday}
            onChange={(event) => {
              onChange({ ...value, weekday: Number(event.target.value) })
            }}
          >
            {WEEKDAYS.map((day, index) => (
              <option key={day} value={index}>
                {day}
              </option>
            ))}
          </RowSelect>
        </FieldRow>
      )}
      {hasTime && (
        <FieldRow label="At">
          <RowInput
            type="time"
            value={value.time}
            onChange={(event) => {
              onChange({ ...value, time: event.target.value })
            }}
            className={PICKER_CLASS}
          />
        </FieldRow>
      )}
      {repeat === "interval" && (
        <FieldRow label="Every">
          <RowSelect
            value={value.everyMinutes}
            onChange={(event) => {
              const everyMinutes = Number(event.target.value)
              if (everyMinutes >= ROUTINE_MIN_INTERVAL_MINUTES) {
                onChange({ ...value, everyMinutes })
              }
            }}
          >
            {intervals.map(({ minutes, label }) => (
              <option key={minutes} value={minutes}>
                {label}
              </option>
            ))}
          </RowSelect>
        </FieldRow>
      )}
      {repeat === "once" && (
        <FieldRow label="At">
          <RowInput
            type="datetime-local"
            value={value.onceAt}
            onChange={(event) => {
              onChange({ ...value, onceAt: event.target.value })
            }}
            className={PICKER_CLASS}
          />
        </FieldRow>
      )}
      {repeat === "cron" && (
        <FieldRow label="Cron">
          <RowInput
            value={value.cron}
            placeholder="0 8 * * 1-5"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(event) => {
              onChange({ ...value, cron: event.target.value })
            }}
            className="text-right font-mono text-tint"
          />
        </FieldRow>
      )}
    </Group>
  )
}
