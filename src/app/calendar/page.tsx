import { AppHeader } from "@/components/AppHeader"
import { CalendarView } from "@/components/CalendarView"
import { todayInTokyo } from "@/lib/recurrence"
import { requireAuth } from "@/lib/require-auth"
import { fetchCalendarDataAction } from "./actions"

export default async function CalendarPage() {
  await requireAuth()
  const data = await fetchCalendarDataAction()

  return (
    <div className="flex h-full flex-col">
      <AppHeader />

      <CalendarView initialData={data} initialToday={todayInTokyo()} />
    </div>
  )
}
