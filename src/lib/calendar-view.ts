export type CalendarViewMode = "week" | "month"

export function parseCalendarView(value: unknown): CalendarViewMode {
  return value === "month" ? "month" : "week"
}
