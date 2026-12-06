import { HomeLink } from "@/components/HomeLink"
import { CalendarView } from "@/components/CalendarView"
import { todayInTokyo } from "@/lib/recurrence"
import { requireAuth } from "@/lib/require-auth"
import { fetchCalendarDataAction } from "./actions"

export default async function CalendarPage() {
  await requireAuth()
  const data = await fetchCalendarDataAction()

  return (
    <div className="flex h-full flex-col">
      <header className="sticky top-0 z-20 bg-[var(--bg)] border-b border-[var(--border)] pt-[var(--safe-top)]">
        <div className="flex items-center justify-between px-4 lg:px-6 h-14">
          <h1 className="font-pixel text-sm font-bold text-[var(--accent)] accent-glow-text-sm tracking-widest uppercase">
            ✦ Calendar
          </h1>
          <HomeLink
            className="inline-flex items-center h-9 px-2 text-xs font-mono text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors"
          >
            tasks
          </HomeLink>
        </div>
      </header>

      <CalendarView initialData={data} initialToday={todayInTokyo()} />
    </div>
  )
}
