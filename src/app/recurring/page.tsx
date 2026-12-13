import { AppHeader } from "@/components/AppHeader"
import { RecurringManager } from "@/components/RecurringManager"
import { requireAuth } from "@/lib/require-auth"
import { fetchRecurringOptionsAction, listRecurringAction } from "./actions"

export default async function RecurringPage() {
  await requireAuth()

  const [rules, options] = await Promise.all([listRecurringAction(), fetchRecurringOptionsAction()])

  return (
    <div className="flex flex-col h-full">
      <AppHeader />

      <RecurringManager
        initialRules={rules}
        tagOptions={options.tagOptions}
        locationOptions={options.locationOptions}
      />
    </div>
  )
}
