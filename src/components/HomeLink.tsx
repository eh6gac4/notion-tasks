"use client"

import Link from "next/link"
import type { ComponentProps } from "react"
import { HOME_SCREEN_APPLIED_KEY } from "@/lib/home-screen"

type HomeLinkProps = Omit<ComponentProps<typeof Link>, "href">

export function HomeLink({ onClick, ...props }: HomeLinkProps) {
  return (
    <Link
      {...props}
      href="/"
      onClick={(event) => {
        try {
          sessionStorage.setItem(HOME_SCREEN_APPLIED_KEY, "1")
        } catch {
          // ストレージに保存できない場合も、リンクの遷移は続ける。
        }
        onClick?.(event)
      }}
    />
  )
}
