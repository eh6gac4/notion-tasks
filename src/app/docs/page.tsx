import Link from "next/link"
import { HomeLink } from "@/components/HomeLink"
import { DocCreateButton } from "@/components/DocCreateButton"
import { requireAuth } from "@/lib/require-auth"
import { getDocStore } from "@/lib/store"

export default async function DocsPage({
  searchParams,
}: {
  searchParams: Promise<{ query?: string | string[]; tag?: string | string[] }>
}) {
  await requireAuth()
  const params = await searchParams
  const query = typeof params.query === "string" ? params.query : ""
  const tag = typeof params.tag === "string" ? params.tag : ""
  const store = await getDocStore()
  const [docs, tags] = await Promise.all([store.listDocs({ query, tag: tag || undefined }), store.getTagOptions()])

  return (
    <div className="flex flex-col h-full">
      <header className="sticky top-0 z-20 bg-[var(--bg)] border-b border-[var(--border)] pt-[var(--safe-top)]">
        <div className="flex items-center justify-between h-14 px-4 lg:px-6">
          <h1 className="font-pixel text-sm font-bold text-[var(--accent)] tracking-widest">ドキュメント</h1>
          <HomeLink className="inline-flex items-center h-11 px-2 text-xs font-mono text-[var(--text-dim)] hover:text-[var(--accent)]">
            tasks
          </HomeLink>
        </div>
      </header>

      <main className="w-full max-w-3xl mx-auto p-4 space-y-4 lg:p-6">
        <DocCreateButton />
        <form method="get" className="flex flex-wrap gap-2">
          <input type="search" name="query" defaultValue={query} aria-label="ドキュメントを検索" placeholder="タイトル・本文で検索" className="field flex-1 min-w-40 h-11" />
          <select name="tag" defaultValue={tag} aria-label="タグで絞り込む" className="field h-11 max-w-full">
            <option value="">すべてのタグ</option>
            {tag && !tags.includes(tag) && <option value={tag}>{tag}</option>}
            {tags.map((option) => <option value={option} key={option}>{option}</option>)}
          </select>
          <button type="submit" className="min-h-11 px-3 border border-[var(--border-strong)] text-xs font-pixel hover:border-[var(--accent)]">検索</button>
        </form>

        {docs.length === 0 ? <p className="text-sm text-[var(--text-faint)]">ドキュメントがありません</p> : (
          <ul className="space-y-2">
            {docs.map((doc) => (
              <li key={doc.id}>
                <Link href={`/docs/${doc.id}`} className="block px-4 py-3 border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]">
                  <span className="block text-sm break-words">{doc.title || "無題"}</span>
                  {doc.tags.length > 0 && <span className="block mt-1 text-xs text-[var(--text-dim)] break-words">{doc.tags.join(" · ")}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
