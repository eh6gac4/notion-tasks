"use server"

import { INITIAL_STATUSES } from "@/constants/task"
import { requireAuth } from "@/lib/require-auth"
import { getTaskStore } from "@/lib/store"

export async function fetchCalendarDataAction() {
  await requireAuth()
  const store = await getTaskStore()
  const [tasks, tagOptions, locationOptions] = await Promise.all([
    store.getTasks({ statuses: ["バックログ", ...INITIAL_STATUSES], includeNullStatus: true }),
    store.getTagOptions(),
    store.getLocationOptions(),
  ])
  return { tasks, tagOptions, locationOptions }
}
