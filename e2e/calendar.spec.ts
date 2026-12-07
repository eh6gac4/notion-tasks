import { test, expect } from "@playwright/test"
import type { Locator, Page } from "@playwright/test"
import { disableServiceWorker, resetMockStore, setDefaultCookies } from "./helpers"

const DAY_CELL = "[data-date]"
const SELECTED_DAY_LIST = "[data-testid='selected-day-list']"
const MONTH_DAY_DOTS = "[data-testid='month-day-dots']"

function viewButton(page: Page, name: "月" | "週") {
  return page.getByRole("group", { name: "表示形式" }).getByRole("button", { name, exact: true })
}

// カレンダー画面にはホーム画面の TaskManager が立てる dataset.hydrated マーカーが
// 無いため、helpers.waitForHydration は使えない。代わりに SSR 済みの表示要素を待つ。
// また /api/dev/reset は開発サーバーのモジュール二重化でカレンダーが読むストアに
// 届かないことを実測で確認済み。そのため作成したタスクは同一サーバー内で残り続け、
// 件数のアサーションは差分で見る・対象日をテストごとにずらす、で隔離する。
async function resetAndOpenCalendar(page: Page) {
  await disableServiceWorker(page)
  await setDefaultCookies(page.context())
  await resetMockStore(page)
  await page.goto("/calendar")
  await expect(viewButton(page, "週")).toBeVisible()
  await expect(page.locator(DAY_CELL).first()).toBeVisible()
}

// ハイドレーション前にクリックするとハンドラ未接続で取りこぼすことがあるため、
// 状態変化 (aria-pressed) が観測できるまでクリックをリトライする。
async function switchView(page: Page, name: "月" | "週") {
  const button = viewButton(page, name)
  await expect(async () => {
    await button.click()
    await expect(button).toHaveAttribute("aria-pressed", "true", { timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
}

async function selectDay(page: Page, date: string) {
  const button = page.getByRole("button", { name: `${date} を選択`, exact: true })
  await expect(async () => {
    await button.click()
    await expect(button).toHaveAttribute("aria-pressed", "true", { timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
}

function todayInTokyo() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date())
}

function addDays(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

async function selectUpcomingDay(page: Page, date: string) {
  await expect(page.locator(DAY_CELL)).toHaveCount(42)
  // 月末は今日から数日後の日付が当月のグリッドに収まらないことがある。
  if (!(await page.locator(`[data-date='${date}']`).count())) {
    await page.getByRole("button", { name: "次へ", exact: true }).click()
    await expect(page.locator(`[data-date='${date}']`)).toHaveCount(1)
  }
  await selectDay(page, date)
}

async function expectFormOpen(page: Page) {
  await expect(page.getByRole("heading", { name: "✦ New Task" })).toBeVisible()
}

// 作成シートを開くクリックもハイドレーション前だと取りこぼしうるため、
// シートが見えるまでリトライする (開いている場合はそのまま成功扱い)。
async function openCreateForm(page: Page, openButton: Locator, position?: { x: number; y: number }) {
  const heading = page.getByRole("heading", { name: "✦ New Task" })
  await expect(async () => {
    if (await heading.isVisible()) return
    await openButton.click({ timeout: 2_000, position })
    await expect(heading).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
}

async function submitTask(page: Page, title: string) {
  await expectFormOpen(page)
  await page.getByPlaceholder(/TASK NAME/).fill(title)
  await page.getByRole("button", { name: /CREATE TASK/i }).click()
}

async function createSelectedDayTask(page: Page, title: string) {
  const list = page.locator(SELECTED_DAY_LIST)
  await openCreateForm(page, list.getByRole("button", { name: "＋この日に追加" }))
  await submitTask(page, title)
  const row = list.getByRole("button", { name: title, exact: true })
  await expect(row).toBeVisible()
  return row
}

test.describe("カレンダー", () => {
  test.beforeEach(async ({ page }) => {
    await resetAndOpenCalendar(page)
  })

  test("/calendar を開くと週表示がデフォルト", async ({ page }) => {
    await expect(viewButton(page, "週")).toHaveAttribute("aria-pressed", "true")
    await expect(viewButton(page, "月")).toHaveAttribute("aria-pressed", "false")
    await expect(page.locator(DAY_CELL)).toHaveCount(7)
    await expect(page.locator(SELECTED_DAY_LIST)).toHaveCount(0)
    await expect(page.locator(MONTH_DAY_DOTS)).toHaveCount(0)
  })

  test("月表示へ切り替えると月グリッドになる", async ({ page }) => {
    await switchView(page, "月")
    await expect(viewButton(page, "週")).toHaveAttribute("aria-pressed", "false")
    await expect(page.locator(DAY_CELL)).toHaveCount(42)
    await expect(page.locator("h2")).toHaveText(/^\d{4}年\d{1,2}月$/)
  })

  test("月表示のセルはドット＋件数でタイトルを出さない", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "iPhone 15 (touch)", "モバイルの月表示が対象")
    const title = `月表示のセルに収まらない長いタスクタイトルの表示確認用-${Date.now()}`
    const today = todayInTokyo()
    await switchView(page, "月")
    await selectDay(page, today)

    const cell = page.locator(`[data-date='${today}']`)
    const dots = cell.locator(MONTH_DAY_DOTS)
    // リセットが届かないため既存件数は不定。作成前後の差分で検証する。
    const beforeCount = (await dots.count()) ? Number((await dots.innerText()).replace("件", "")) || 0 : 0
    await createSelectedDayTask(page, title)

    await expect(dots).toBeVisible()
    await expect(dots).toHaveText(`${beforeCount + 1}件`)
    // デスクトップ用チップは DOM に残るため、表示状態を確認する。
    const chip = cell.locator("button").filter({ hasText: title })
    await expect(chip).toBeAttached()
    await expect(chip).not.toBeVisible()
  })

  test("日をタップすると選択日一覧にタイトル全文が出て、タップで詳細が開く", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "iPhone 15 (touch)", "モバイルの選択日一覧が対象")
    const date = addDays(todayInTokyo(), 3)
    const title = `選択した日付の一覧に省略せず全文が表示される長いタスクタイトル-${Date.now()}`
    await switchView(page, "月")
    await selectUpcomingDay(page, date)
    const row = await createSelectedDayTask(page, title)

    const [, month, day] = date.split("-")
    const weekday = new Intl.DateTimeFormat("ja-JP", { timeZone: "UTC", weekday: "short" }).format(new Date(date))
    await expect(page.locator(SELECTED_DAY_LIST).locator("h3")).toHaveText(`${month}/${day}（${weekday}）`)
    await expect(row.getByText(title, { exact: true })).toBeVisible()
    await row.tap()
    await expect(page.getByTestId("task-detail")).toBeVisible()
  })

  test("選択日一覧からドラッグで別日へ期限変更できる", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "iPhone 15 (touch)", "モバイルの選択日一覧が対象")
    await switchView(page, "月")
    const cells = page.locator(DAY_CELL)
    await expect(cells).toHaveCount(42)
    // 一覧に近い最終行を使い、スクロール後に移動元とドロップ先を同時に表示する。
    const sourceDate = (await cells.nth(36).getAttribute("data-date"))!
    const target = cells.nth(37)
    const targetDate = (await target.getAttribute("data-date"))!
    const title = `ドラッグで期限を変更するタスク-${Date.now()}`
    await selectDay(page, sourceDate)
    const row = await createSelectedDayTask(page, title)
    await row.scrollIntoViewIfNeeded()

    const rowBox = (await row.boundingBox())!
    const targetBox = (await target.boundingBox())!
    const viewport = page.viewportSize()!
    expect(targetBox.x).toBeGreaterThanOrEqual(0)
    expect(targetBox.y).toBeGreaterThanOrEqual(0)
    expect(targetBox.x + targetBox.width).toBeLessThanOrEqual(viewport.width)
    expect(targetBox.y + targetBox.height).toBeLessThanOrEqual(viewport.height)
    await page.mouse.move(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2)
    await page.mouse.down()
    // ポインターキャプチャと 8px の移動しきい値を通るよう、段階的に移動する。
    await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 20 })
    const [response] = await Promise.all([
      page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/calendar"),
      page.mouse.up(),
    ])
    expect(response.ok()).toBe(true)

    await selectDay(page, targetDate)
    await expect(row).toBeVisible()
    await selectDay(page, sourceDate)
    await expect(row).toHaveCount(0)

    // 楽観的更新だけで成功と判定しないよう、再読み込みして保存された期限を確認する。
    await page.reload()
    await expect(viewButton(page, "週")).toBeVisible()
    await switchView(page, "月")
    await selectDay(page, targetDate)
    await expect(row).toBeVisible()
  })

  test("＋この日に追加で作成フォームが開き期限がプリフィルされる", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "iPhone 15 (touch)", "モバイルの選択日一覧が対象")
    const date = addDays(todayInTokyo(), 5)
    const title = `期限プリフィル確認-${Date.now()}`
    await switchView(page, "月")
    await selectUpcomingDay(page, date)

    const list = page.locator(SELECTED_DAY_LIST)
    await openCreateForm(page, list.getByRole("button", { name: "＋この日に追加" }))
    await expect(page.locator("input[type='date']")).toHaveValue(date)
    await submitTask(page, title)
    await expect(list.getByRole("button", { name: title, exact: true })).toBeVisible()
  })

  test("デスクトップの月表示ではセル内にタスクチップが出る", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "Desktop Chrome", "デスクトップの月表示が対象")
    // 今日のセルは他テストの残存タスクと干渉しうるため、対象日をずらす。
    const date = addDays(todayInTokyo(), 2)
    const title = `月表示のタスクチップ確認-${Date.now()}`
    await switchView(page, "月")

    const cell = page.locator(`[data-date='${date}']`)
    // セル全面の作成ボタンは、既存チップがある場所ではチップにクリックを奪われる。
    // チップが並ばないセル上端 (日付行) を狙ってクリックする。
    await openCreateForm(page, cell.getByRole("button", { name: `${date} にタスクを作成`, exact: true }), { x: 80, y: 6 })
    await submitTask(page, title)
    await expect(cell.getByRole("button", { name: title, exact: true })).toBeVisible()
    await expect(cell.locator(MONTH_DAY_DOTS)).not.toBeVisible()
  })
})
