import Link from "next/link"
import { notFound } from "next/navigation"
import { getTasksByIdsAction } from "@/app/actions"
import { DocEditor } from "@/components/DocEditor"
import { requireAuth } from "@/lib/require-auth"
import { getDocStore } from "@/lib/store"

export default async function DocPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ edit?: string | string[] }>
}) {
  await requireAuth()
  const [{ id }, { edit }] = await Promise.all([params, searchParams])
  const store = await getDocStore()
  const doc = await store.getDoc(id)
  if (!doc) notFound()

  const [tagOptions, linkedTasks] = await Promise.all([store.getTagOptions(), getTasksByIdsAction(doc.taskIds)])

  return (
    <div className="flex flex-col h-full">
      <header className="sticky top-0 z-20 bg-[var(--bg)] border-b border-[var(--border)] pt-[var(--safe-top)]">
        <div className="flex items-center h-14 px-4 lg:px-6">
          <Link href="/docs" className="inline-flex items-center h-11 text-xs font-pixel text-[var(--accent)]">
            ← ドキュメント
          </Link>
        </div>
      </header>
      <DocEditor
        key={doc.id}
        initialDoc={doc}
        initialEditing={edit === "1" && !doc.archived}
        initialTasks={linkedTasks.map(({ id, title }) => ({ id, title }))}
        tagOptions={tagOptions}
      />
    </div>
  )
}
