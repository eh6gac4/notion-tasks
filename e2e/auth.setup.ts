import { test as setup, expect } from "@playwright/test"
import * as fs from "fs"

const AUTH_FILE = "e2e/.auth/user.json"

setup("authenticate", async ({ page }) => {
  setup.setTimeout(60_000)
  await page.goto("/login")
  await page.getByLabel("ユーザー名").fill(process.env.APP_USERNAME!)
  await page.getByLabel("パスワード").fill(process.env.APP_PASSWORD!)
  await page.getByRole("button", { name: "ACCESS" }).click()
  await page.waitForURL("/", { timeout: 15_000 })
  // 裸の locator("h1") は、ページ内に別の h1 が現れると strict mode violation で
  // 落ちる（CI 実行 #82 で発生）。アプリタイトルはホームの <header> 内の h1 なので、
  // 対象をヘッダーに限定して意図しない見出しと衝突しないようにする。
  await expect(page.locator("header h1")).toContainText("To-do", { timeout: 10_000 })

  fs.mkdirSync("e2e/.auth", { recursive: true })
  await page.context().storageState({ path: AUTH_FILE })
})
