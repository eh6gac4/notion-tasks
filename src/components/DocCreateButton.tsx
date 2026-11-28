"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { createDocAction } from "@/app/docs/actions"

export function DocCreateButton({ taskId }: { taskId?: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState(false)

  function create() {
    setError(false)
    startTransition(async () => {
      try {
        const doc = await createDocAction({ title: "無題", taskIds: taskId ? [taskId] : undefined })
        router.push(`/docs/${doc.id}?edit=1`)
      } catch {
        setError(true)
      }
    })
  }

  return (
    <div>
      <button
        type="button"
        onClick={create}
        disabled={pending}
        className="min-h-11 px-3 text-xs font-pixel bg-[var(--accent)] text-[var(--bg)] disabled:opacity-50"
      >
        {pending ? "作成中…" : "新規ドキュメント"}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-[var(--status-cancel)]">ドキュメントを作成できませんでした</p>}
    </div>
  )
}
