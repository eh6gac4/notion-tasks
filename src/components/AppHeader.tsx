"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { HomeLink } from "@/components/HomeLink"

const navLinks = [
  { label: "tasks", href: "/" },
  { label: "docs", href: "/docs" },
  { label: "calendar", href: "/calendar" },
  { label: "repeat", href: "/recurring" },
  { label: "mail", href: "/mail" },
] as const

export function AppNav() {
  const pathname = usePathname()

  return (
    <nav aria-label="メインメニュー" className="flex shrink-0 items-center whitespace-nowrap">
      {navLinks.map(({ label, href }) => {
        const active = pathname === href || (href !== "/" && pathname?.startsWith(`${href}/`))
        const color = active
          ? "text-[var(--accent)]"
          : "text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors"
        const props = {
          className: `inline-flex h-11 items-center px-px text-xs font-mono tracking-tight sm:px-2 sm:tracking-normal ${color}`,
          "aria-current": active ? "page" as const : undefined,
          children: label,
        }

        return href === "/"
          ? <HomeLink key={href} {...props} />
          : <Link key={href} href={href} {...props} />
      })}
    </nav>
  )
}

export function AppHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 bg-[var(--bg)] border-b border-[var(--border)] pt-[var(--safe-top)]">
      <div className="flex items-center justify-between px-4 lg:px-6 h-14">
        <div className="flex items-center gap-1 sm:gap-3">
          <HomeLink className="inline-flex h-11 shrink-0 items-center whitespace-nowrap text-sm font-pixel font-bold text-[var(--accent)] accent-glow-text-sm sm:tracking-widest">
            ✦ To-do
          </HomeLink>
          <AppNav />
        </div>
        {children}
      </div>
    </header>
  )
}
