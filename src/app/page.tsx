import { cookies } from "next/headers"
import Link from "next/link"
import { auth, signOut } from "@/auth"
import { TaskManager } from "@/components/TaskManager"
import { HydrationCheck } from "@/components/HydrationCheck"
import { HomeScreenRedirect } from "@/components/HomeScreenRedirect"
import { Settings } from "@/components/Settings"
import { parseAdvancedFilter } from "@/constants/filters"
import { parseSortConfig } from "@/lib/task-sort"
import { fetchInitialDataAction, getTasksByIdsAction } from "./actions"

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const cookieStore = await cookies()
  const advancedRaw = cookieStore.get("filter_advanced")?.value
  let advancedFilter
  try {
    advancedFilter = parseAdvancedFilter(advancedRaw ? JSON.parse(advancedRaw) : null)
  } catch {
    advancedFilter = parseAdvancedFilter(null)
  }
  const sortRaw = cookieStore.get("sort")?.value
  let initialSort
  try {
    initialSort = parseSortConfig(sortRaw ? JSON.parse(sortRaw) : null)
  } catch {
    initialSort = parseSortConfig(null)
  }
  const { task: taskParam } = await searchParams
  const initialTaskId = typeof taskParam === "string" ? taskParam : null

  const session = await auth()
  const { tasks, tagOptions, locationOptions } = await fetchInitialDataAction()

  const initialExternalTask = initialTaskId && !tasks.some((task) => task.id === initialTaskId)
    ? (await getTasksByIdsAction([initialTaskId]))[0]
    : undefined

  return (
    <div className="flex flex-col h-full">
      <header className="sticky top-0 z-20 bg-[var(--bg)] border-b border-[var(--border)] pt-[var(--safe-top)]">
        <div className="flex items-center justify-between px-4 lg:px-6 h-14">
          <h1 className="font-pixel text-sm font-bold text-[var(--accent)] accent-glow-text-sm tracking-widest uppercase">
            ✦ To-do
          </h1>
          <div className="flex items-center gap-1 sm:gap-3">
            <Link href="/docs" className="inline-flex items-center h-11 px-2 text-xs font-mono text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors">
              docs
            </Link>
            <Link href="/calendar" className="inline-flex items-center h-11 px-2 text-xs font-mono text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors">
              calendar
            </Link>
            <Link href="/recurring" className="inline-flex items-center h-9 px-2 text-xs font-mono text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors">
              repeat
            </Link>
            <Link href="/mail" className="inline-flex items-center h-9 px-2 text-xs font-mono text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors">
              mail
            </Link>
            <span className="hidden sm:inline text-xs text-[var(--text-dim)]">{session?.user?.name}</span>
            <Settings />
            <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }) }} className="flex items-center">
              <button
                type="submit"
                className="inline-flex items-center h-9 px-2 text-xs text-[var(--text-dim)] hover:text-[var(--accent)] transition-colors"
              >
                logout
              </button>
            </form>
          </div>
        </div>
      </header>

      <HydrationCheck />
      <HomeScreenRedirect />
      <TaskManager
        tasks={tasks}
        tagOptions={tagOptions}
        locationOptions={locationOptions}
        initialAdvancedFilter={advancedFilter}
        initialSort={initialSort}
        initialTaskId={initialTaskId}
        initialExternalTask={initialExternalTask}
      />
    </div>
  )
}

