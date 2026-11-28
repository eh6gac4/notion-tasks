"use client"

import { useEffect, useState, useTransition } from "react"
import Link from "next/link"
import { findDocsToLinkAction, getDocsForTaskAction, linkDocToTaskAction } from "@/app/docs/actions"
import type { Doc } from "@/types/doc"
import { DocCreateButton } from "./DocCreateButton"

type DocLink = Pick<Doc, "id" | "title">
const buttonClass = "min-h-11 px-3 border border-[var(--border-strong)] text-xs font-pixel text-[var(--text-dim)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"

export function TaskDocsSection({ taskId }: { taskId: string }) {
  const [docs, setDocs] = useState<DocLink[] | null>(null)
  const [candidates, setCandidates] = useState<DocLink[] | null>(null)
  const [query, setQuery] = useState("")
  const [error, setError] = useState("")
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const linked = await getDocsForTaskAction(taskId)
        if (!cancelled) setDocs(linked)
      } catch {
        if (!cancelled) setError("ドキュメントを取得できませんでした")
      }
    }
    void load()
    return () => { cancelled = true }
  }, [taskId])

  function search(value: string) {
    setError("")
    startTransition(async () => {
      try {
        setCandidates(await findDocsToLinkAction(taskId, value))
      } catch {
        setError("ドキュメントを検索できませんでした")
      }
    })
  }

  function link(id: string) {
    setError("")
    startTransition(async () => {
      try {
        const doc = await linkDocToTaskAction(id, taskId)
        setDocs((current) => [doc, ...(current ?? []).filter((item) => item.id !== id)])
        setCandidates(null)
        setQuery("")
      } catch {
        setError("ドキュメントをリンクできませんでした")
      }
    })
  }

  return (
    <section className="mt-4 space-y-2" aria-label="ドキュメント">
      <h2 className="font-pixel text-xs text-[var(--text-faint)] tracking-wide">ドキュメント</h2>
      {error && <p role="alert" className="text-xs text-[var(--status-cancel)]">{error}</p>}
      {docs === null ? (
        !error && <p role="status" className="text-xs text-[var(--text-faint)]">取得中…</p>
      ) : docs.length === 0 ? (
        <p className="text-xs text-[var(--text-faint)]">リンク済みドキュメントなし</p>
      ) : (
        <ul>
          {docs.map(({ id, title }) => (
            <li key={id}><Link href={`/docs/${id}`} className="flex items-center min-h-11 text-sm text-[var(--accent)] hover:underline break-all">{title || "無題"}</Link></li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonClass}
          disabled={pending || docs === null}
          aria-expanded={candidates !== null}
          onClick={() => {
            if (candidates !== null) setCandidates(null)
            else search(query)
          }}
        >{pending && candidates === null ? "取得中…" : "既存ドキュメントをリンク"}</button>
        <DocCreateButton taskId={taskId} />
      </div>
      {candidates !== null && (
        <div className="p-3 border border-[var(--border)] space-y-2">
          <form className="flex flex-wrap gap-2" onSubmit={(event) => {
            event.preventDefault()
            if (!pending) search(query)
          }}>
            <input type="search" aria-label="リンクするドキュメントを検索" placeholder="タイトル・本文で検索" className="field flex-1 min-w-32" value={query} onChange={(event) => setQuery(event.target.value)} />
            <button className={buttonClass} type="submit" disabled={pending}>検索</button>
          </form>
          {candidates.length === 0 ? <p className="text-sm text-[var(--text-faint)]">該当するドキュメントなし</p> : (
            <ul className="max-h-48 overflow-y-auto space-y-2">
              {candidates.map(({ id, title }) => (
                <li key={id}>
                  <button type="button" className={`${buttonClass} w-full text-left break-all`} disabled={pending} onClick={() => link(id)}>{title || "無題"}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
