import { test, expect } from "@playwright/test"
import type { Locator, Page } from "@playwright/test"
import { BOARD, COLUMN, TASK_ITEM, resetAndOpenHome } from "./helpers"

test.use({ storageState: "e2e/.auth/user.json" })

// VersionTag (ビルド時刻が毎回変わる) と DebugPanel (Server Action 計測でテスト中に
// 表示が変わる) は視覚回帰の対象外。撮影時にマスクして除外する。
function debugMasks(page: Page): Locator[] {
  return [page.locator("[data-testid='version-tag']"), page.locator("[data-testid='debug-panel']")]
}

// カレンダー画面には dataset.hydrated マーカーが無いため waitForHydration は使わず、
// セルの表示を到達点にする。クリックはハイドレーション前に取りこぼすことがあるので、
// 状態変化が観測できない場合はループ側で再クリックする前提で進める。
async function openCalendar(page: Page) {
  await page.goto("/calendar")
  await expect(page.locator("[data-date]").first()).toBeVisible()
}

test.describe("視覚回帰", () => {
  test.beforeEach(async ({ page }) => {
    await resetAndOpenHome(page)
  })

  test("board: 初期表示", async ({ page }) => {
    await expect(page).toHaveScreenshot("board-mobile.png", { fullPage: true, mask: debugMasks(page) })
  })

  test("board: 「進行中」カラムへスクロール", async ({ page }) => {
    const col = page.locator(COLUMN("進行中"))
    await col.scrollIntoViewIfNeeded()
    await expect(col.locator(TASK_ITEM).first()).toBeVisible({ timeout: 10_000 })
    // ボード内スクロール位置による微差を吸収するため一拍置く
    await page.waitForTimeout(150)
    await expect(page).toHaveScreenshot("board-doing-visible.png", { fullPage: true, mask: debugMasks(page) })
  })

  test("detail sheet", async ({ page }) => {
    await page.locator(`${BOARD} ${TASK_ITEM} [data-testid='task-title']`).first().click()
    await page.locator("[data-testid='task-detail']").waitFor({ state: "visible", timeout: 5_000 })
    await expect(page).toHaveScreenshot("detail-sheet.png", { fullPage: true, mask: debugMasks(page) })
  })

  test("calendar: 週表示", async ({ page }) => {
    // 「今日」で起点を固定し、1週戻って基準画像と同じ範囲を表示する。
    await page.clock.setFixedTime(new Date("2026-04-27T03:00:00Z"))
    await openCalendar(page)
    const firstDay = page.locator("[data-date]").first()
    await expect(async () => {
      await page.getByRole("button", { name: "今日", exact: true }).click()
      await expect(firstDay).toHaveAttribute("data-date", "2026-04-27", { timeout: 1_000 })
    }).toPass({ timeout: 15_000 })
    await expect(async () => {
      if (await firstDay.getAttribute("data-date") === "2026-04-20") return
      await page.getByRole("button", { name: "前へ", exact: true }).click()
      await expect(firstDay).toHaveAttribute("data-date", "2026-04-20", { timeout: 1_000 })
    }).toPass({ timeout: 15_000 })
    await expect(page.getByRole("button", { name: /ルーターのファームウェア更新/ })).toBeVisible()
    await expect(page).toHaveScreenshot("calendar-week-mobile.png", { fullPage: true, mask: debugMasks(page) })
  })

  test("calendar: 月表示", async ({ page }) => {
    await openCalendar(page)
    const heading = page.locator("h2")
    const monthLabel = /^(\d{4})年(\d{1,2})月$/
    const target = "2026年4月"
    const monthButton = page.getByRole("group", { name: "表示形式" }).getByRole("button", { name: "月", exact: true })
    await expect(async () => {
      await monthButton.click()
      await expect(heading).toHaveText(monthLabel, { timeout: 1_000 })
    }).toPass({ timeout: 15_000 })
    for (let step = 0; step < 36; step++) {
      const label = await heading.innerText()
      if (label === target) break
      const [, year, month] = label.match(monthLabel)!
      const direction = Number(year) * 12 + Number(month) > 2026 * 12 + 4 ? "前へ" : "次へ"
      await page.getByRole("button", { name: direction, exact: true }).click()
      await expect(heading).not.toHaveText(label, { timeout: 2_000 }).catch(() => {})
    }
    await expect(heading).toHaveText(target)
    const selectedDayList = page.getByTestId("selected-day-list")
    await expect(async () => {
      await page.getByRole("button", { name: "2026-04-25 を選択", exact: true }).click()
      await expect(selectedDayList).toContainText("ルーターのファームウェア更新", { timeout: 1_000 })
    }).toPass({ timeout: 15_000 })
    await expect(page).toHaveScreenshot("calendar-month-mobile.png", { fullPage: true, mask: debugMasks(page) })
  })
})
