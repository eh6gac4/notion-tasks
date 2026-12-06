import { buildDue, parseDue } from "./due-date"
import { shiftDateKey, todayLocal } from "./recurrence"

export function mondayFirstWeekdayIndex(date: string): number {
  const weekday = new Date(`${date}T12:00:00`).getDay()
  return (weekday + 6) % 7
}

export function getWeekDates(date: string): string[] {
  const daysSinceMonday = mondayFirstWeekdayIndex(date)
  return Array.from({ length: 7 }, (_, day) => shiftDateKey(date, day - daysSinceMonday))
}

export function rotateDatesStartingAt(dates: string[], startDate: string): string[] {
  const startIndex = dates.indexOf(startDate)
  if (startIndex === -1) return dates.slice()
  return [...dates.slice(startIndex), ...dates.slice(0, startIndex)]
}

export function getMonthDates(date: string): string[] {
  const [firstMonday] = getWeekDates(`${date.slice(0, 7)}-01`)
  return Array.from({ length: 42 }, (_, day) => shiftDateKey(firstMonday, day))
}

export function shiftMonth(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number)
  const lastDay = new Date(year, month + months, 0).getDate()
  return todayLocal(new Date(year, month - 1 + months, Math.min(day, lastDay)))
}

export function shiftWeek(date: string, weeks: number): string {
  return shiftDateKey(date, weeks * 7)
}

export function formatMonthLabel(date: string): string {
  const [year, month] = date.split("-").map(Number)
  return `${year}年${month}月`
}

export function groupTasksByDate<T extends { due: string | null }>(tasks: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const task of tasks) {
    const { date } = parseDue(task.due)
    if (!date) continue
    const group = groups.get(date)
    if (group) group.push(task)
    else groups.set(date, [task])
  }
  return groups
}

export function shiftDueDate(due: string, targetDate: string): string | null {
  const { time } = parseDue(due)
  return buildDue(targetDate, time)
}
