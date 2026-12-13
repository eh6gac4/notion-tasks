import { render, screen, within } from "@testing-library/react"
import { usePathname } from "next/navigation"
import { describe, expect, it, vi } from "vitest"
import { AppHeader } from "@/components/AppHeader"

vi.mock("next/navigation", () => ({ usePathname: vi.fn() }))

describe("AppHeader", () => {
  it("renders the logo and navigation links in order", () => {
    vi.mocked(usePathname).mockReturnValue("/")
    render(<AppHeader />)

    expect(screen.getByRole("link", { name: "✦ To-do" })).toHaveAttribute("href", "/")
    const links = within(screen.getByRole("navigation")).getAllByRole("link")
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["tasks", "/"],
      ["docs", "/docs"],
      ["calendar", "/calendar"],
      ["repeat", "/recurring"],
      ["mail", "/mail"],
    ])
  })

  it.each([
    ["/calendar", "calendar"],
    ["/docs/xyz", "docs"],
    ["/", "tasks"],
  ])("marks only the %s navigation section as current", (pathname, label) => {
    vi.mocked(usePathname).mockReturnValue(pathname)
    render(<AppHeader />)

    expect(screen.getAllByRole("link", { current: "page" })).toEqual([
      screen.getByRole("link", { name: label }),
    ])
  })

  it("renders children in the header", () => {
    vi.mocked(usePathname).mockReturnValue("/")
    render(<AppHeader><button>Settings</button></AppHeader>)

    expect(within(screen.getByRole("banner")).getByRole("button", { name: "Settings" })).toBeInTheDocument()
  })
})
