import { describe, expect, it } from "vitest"
import { parseHomeScreen, shouldRedirectToCalendar, type HomeScreen } from "@/lib/home-screen"

describe("parseHomeScreen", () => {
  it.each<[unknown, HomeScreen]>([
    ["calendar", "calendar"],
    ["board", "board"],
    ["bogus", "board"],
    [undefined, "board"],
    [null, "board"],
  ])("%s を %s として扱う", (value, expected) => {
    expect(parseHomeScreen(value)).toBe(expected)
  })
})

describe("shouldRedirectToCalendar", () => {
  it.each<[HomeScreen, boolean, boolean, boolean]>([
    ["calendar", false, false, true],
    ["calendar", false, true, false],
    ["calendar", true, false, false],
    ["calendar", true, true, false],
    ["board", false, false, false],
    ["board", false, true, false],
    ["board", true, false, false],
    ["board", true, true, false],
  ])("%s / 適用済み %s / ボード指定 %s → %s", (homeScreen, applied, explicitBoard, expected) => {
    expect(shouldRedirectToCalendar({ homeScreen, applied, explicitBoard })).toBe(expected)
  })
})
