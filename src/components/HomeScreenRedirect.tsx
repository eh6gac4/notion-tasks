"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { HOME_SCREEN_APPLIED_KEY, shouldRedirectToCalendar } from "@/lib/home-screen"
import { useSettings } from "./SettingsContext"

export function HomeScreenRedirect() {
  const router = useRouter()
  const { loaded, settings: { homeScreen } } = useSettings()
  const evaluated = useRef(false)

  useEffect(() => {
    if (!loaded || evaluated.current) return
    evaluated.current = true

    const explicitBoard = new URLSearchParams(window.location.search).has("task")
    let applied = false
    try {
      applied = sessionStorage.getItem(HOME_SCREEN_APPLIED_KEY) === "1"
    } catch {
      // ストレージにアクセスできない場合も、このマウント内で一度だけ判定する。
    }

    const redirect = shouldRedirectToCalendar({ homeScreen, applied, explicitBoard })
    if (!explicitBoard && !redirect) return

    try {
      sessionStorage.setItem(HOME_SCREEN_APPLIED_KEY, "1")
    } catch {
      // ストレージに保存できない場合も、画面の表示は続ける。
    }

    if (redirect) router.replace("/calendar")
  }, [homeScreen, loaded, router])

  return null
}
