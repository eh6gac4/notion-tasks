import { describe, it, expect } from "vitest"
import {
  formatMonthLabel,
  getMonthDates,
  getWeekDates,
  groupTasksByDate,
  mondayFirstWeekdayIndex,
  rotateDatesStartingAt,
  shiftDueDate,
  shiftMonth,
  shiftWeek,
} from "@/lib/calendar"
import { parseDue } from "@/lib/due-date"

describe("getMonthDates", () => {
  it.each([
    ["2026-01-15", "2025-12-29", "2026-02-08", 31],
    ["2026-12-15", "2026-11-30", "2027-01-10", 31],
    ["2026-02-15", "2026-01-26", "2026-03-08", 28],
  ])("%s の月グリッドは月曜始まりの42セル", (date, first, last, daysInMonth) => {
    const dates = getMonthDates(date)
    expect(dates).toHaveLength(42)
    expect(new Set(dates).size).toBe(42)
    expect(dates[0]).toBe(first)
    expect(dates[41]).toBe(last)
    expect(dates.filter((day) => day.startsWith(date.slice(0, 7)))).toHaveLength(daysInMonth)
    expect(dates.map(mondayFirstWeekdayIndex)).toEqual(dates.map((_, index) => index % 7))
  })
})

describe("getWeekDates", () => {
  it("年をまたぐ週も月曜から日曜までを返す", () => {
    const dates = ["2025-12-29", "2025-12-30", "2025-12-31", "2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"]
    expect(getWeekDates("2026-01-01")).toEqual(dates)
    expect(getWeekDates("2026-01-04")).toEqual(dates)
  })
})

describe("rotateDatesStartingAt", () => {
  const week = ["2025-12-29", "2025-12-30", "2025-12-31", "2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"]

  it.each([
    ["2025-12-29", week],
    ["2025-12-31", ["2025-12-31", "2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2025-12-29", "2025-12-30"]],
    ["2026-01-04", ["2026-01-04", "2025-12-29", "2025-12-30", "2025-12-31", "2026-01-01", "2026-01-02", "2026-01-03"]],
    ["2026-01-10", week],
  ])("%s を起点に週の日付を回転する", (startDate, expected) => {
    const dates = [...week]
    const rotated = rotateDatesStartingAt(dates, startDate)

    expect(rotated).toEqual(expected)
    expect(rotated).toHaveLength(7)
    expect(new Set(rotated).size).toBe(7)
    expect(rotated).not.toBe(dates)
    expect(dates).toEqual(week)
  })

  it("同じ日付が複数あっても重複を保つ", () => {
    const dates = ["2025-12-29", "2025-12-30", "2025-12-30", "2025-12-31"]
    expect(rotateDatesStartingAt(dates, "2025-12-30")).toEqual([
      "2025-12-30", "2025-12-30", "2025-12-31", "2025-12-29",
    ])
  })
})

describe("mondayFirstWeekdayIndex", () => {
  it.each([
    ["2025-12-29", 0],
    ["2026-01-04", 6],
  ])("%s の月曜始まりの曜日インデックスは %i", (date, expected) => {
    expect(mondayFirstWeekdayIndex(date)).toBe(expected)
  })
})

describe("shiftMonth", () => {
  it.each([
    ["2026-01-31", 1, "2026-02-28"],
    ["2024-01-31", 1, "2024-02-29"],
    ["2026-12-31", 1, "2027-01-31"],
    ["2026-03-31", -1, "2026-02-28"],
    ["2026-01-01", -1, "2025-12-01"],
  ])("%s を %i か月移動する", (date, months, expected) => {
    expect(shiftMonth(date, months)).toBe(expected)
  })
})

describe("shiftWeek", () => {
  it("同じ曜日のまま前後の週へ移動する", () => {
    expect(shiftWeek("2026-01-01", -1)).toBe("2025-12-25")
    expect(shiftWeek("2026-01-01", 1)).toBe("2026-01-08")
  })
})

describe("formatMonthLabel", () => {
  it("年と月を表示する", () => {
    expect(formatMonthLabel("2026-01-10")).toBe("2026年1月")
  })
})

describe("groupTasksByDate", () => {
  it("期限なしを除き、日付のみと時刻付きの期限を同じ日にまとめる", () => {
    const dateOnly = { id: "date", due: "2026-01-01" }
    const timed = { id: "timed", due: new Date(2026, 0, 1, 0, 30).toISOString() }
    const nextDay = { id: "next", due: "2026-01-02" }
    const noDue = { id: "none", due: null }
    expect(groupTasksByDate([dateOnly, timed, noDue, nextDay])).toEqual(new Map([
      ["2026-01-01", [dateOnly, timed]],
      ["2026-01-02", [nextDay]],
    ]))
  })
})

describe("shiftDueDate", () => {
  it("日付のみの期限を移動先の日付に置き換える", () => {
    expect(shiftDueDate("2026-12-31", "2027-01-01")).toBe("2027-01-01")
  })

  it("時刻付きの期限はローカル時刻を保つ", () => {
    const due = new Date(2026, 11, 31, 18, 35).toISOString()
    const shifted = shiftDueDate(due, "2027-01-01")
    expect(parseDue(shifted)).toEqual({ date: "2027-01-01", time: "18:35" })
  })
})
