import { act, renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { SettingsProvider, useSettings } from "@/components/SettingsContext"

const STORAGE_KEY = "app-settings"

describe("SettingsContext の初期画面", () => {
  beforeEach(() => localStorage.clear())

  it("保存値がない場合はボードを使い、読み込みが完了する", () => {
    const { result } = renderHook(useSettings, { wrapper: SettingsProvider })

    expect(result.current.settings.homeScreen).toBe("board")
    expect(result.current.loaded).toBe(true)
  })

  it("保存済みのカレンダー設定を復元する", () => {
    localStorage.setItem(STORAGE_KEY, '{"homeScreen":"calendar"}')
    const { result } = renderHook(useSettings, { wrapper: SettingsProvider })

    expect(result.current.settings.homeScreen).toBe("calendar")
    expect(result.current.loaded).toBe(true)
  })

  it("従来の保存値を引き継ぎ、初期画面にはボードを使う", () => {
    localStorage.setItem(STORAGE_KEY, '{"debugVisible":true}')
    const { result } = renderHook(useSettings, { wrapper: SettingsProvider })

    expect(result.current.settings).toEqual({
      debugVisible: true,
      homeScreen: "board",
      calendarDefaultView: "week",
    })
  })

  it("不正な初期画面の設定はボードに戻す", () => {
    localStorage.setItem(STORAGE_KEY, '{"homeScreen":"bogus"}')
    const { result } = renderHook(useSettings, { wrapper: SettingsProvider })

    expect(result.current.settings.homeScreen).toBe("board")
  })

  it("保存値の読み込みに失敗しても読み込みが完了する", () => {
    localStorage.setItem(STORAGE_KEY, "{")
    const { result } = renderHook(useSettings, { wrapper: SettingsProvider })

    expect(result.current.settings.homeScreen).toBe("board")
    expect(result.current.loaded).toBe(true)
  })

  it("初期画面の変更を localStorage に保存する", () => {
    const { result } = renderHook(useSettings, { wrapper: SettingsProvider })

    act(() => result.current.update({ homeScreen: "calendar" }))

    expect(result.current.settings.homeScreen).toBe("calendar")
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null")
    expect(saved).toMatchObject({ homeScreen: "calendar" })
  })
})

describe("SettingsContext のカレンダーの初期表示", () => {
  beforeEach(() => localStorage.clear())

  it("保存値がない場合は週表示を使う", () => {
    const { result } = renderHook(useSettings, { wrapper: SettingsProvider })

    expect(result.current.settings.calendarDefaultView).toBe("week")
  })

  it("保存済みの月表示を復元する", () => {
    localStorage.setItem(STORAGE_KEY, '{"calendarDefaultView":"month"}')
    const { result } = renderHook(useSettings, { wrapper: SettingsProvider })

    expect(result.current.settings.calendarDefaultView).toBe("month")
  })

  it("不正な表示形式には週表示を使う", () => {
    localStorage.setItem(STORAGE_KEY, '{"calendarDefaultView":"bogus"}')
    const { result } = renderHook(useSettings, { wrapper: SettingsProvider })

    expect(result.current.settings.calendarDefaultView).toBe("week")
  })

  it("月表示を保存しても従来の設定を引き継ぐ", () => {
    localStorage.setItem(STORAGE_KEY, '{"debugVisible":true,"homeScreen":"calendar"}')
    const { result } = renderHook(useSettings, { wrapper: SettingsProvider })

    expect(result.current.settings).toEqual({
      debugVisible: true,
      homeScreen: "calendar",
      calendarDefaultView: "week",
    })

    act(() => result.current.update({ calendarDefaultView: "month" }))

    const expected = { debugVisible: true, homeScreen: "calendar", calendarDefaultView: "month" }
    expect(result.current.settings).toEqual(expected)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null")).toEqual(expected)
  })
})
