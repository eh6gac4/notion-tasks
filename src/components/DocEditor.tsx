"use client"

import { useRef, useState, useTransition } from "react"
import { flushSync } from "react-dom"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { archiveDocAction, listDocTaskOptionsAction, updateDocAction } from "@/app/docs/actions"
import { applyMarkdownFormat, markdownFormats } from "@/lib/markdown-toolbar"
import type { Doc, UpdateDocInput } from "@/types/doc"
import type { Task } from "@/types/task"
import { MarkdownPreview } from "./MarkdownPreview"
import { TagSelector } from "./TagSelector"
import { TaskPickerModal } from "./TaskPickerModal"

const buttonClass = "min-h-11 px-3 border border-[var(--border-strong)] text-xs font-pixel text-[var(--text-dim)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
const modeButtonClass = `${buttonClass} aria-pressed:border-[var(--accent)] aria-pressed:text-[var(--accent)]`

function sameValues(a: string[], b: string[]) {
  return a.length === b.length && a.every((value) => b.includes(value))
}

export function DocEditor({
  initialDoc,
  initialEditing = false,
  initialTasks,
  tagOptions,
}: {
  initialDoc: Doc
  initialEditing?: boolean
  initialTasks: Pick<Task, "id" | "title">[]
  tagOptions: string[]
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(initialEditing)
  const [draft, setDraft] = useState(initialDoc)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState("")
  const [pending, startTransition] = useTransition()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [loadingTasks, startLoadingTasks] = useTransition()
  const [taskOptions, setTaskOptions] = useState<Task[] | null>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  function startEditing() {
    setDraft(initialDoc)
    setPreview(false)
    setError("")
    setEditing(true)
  }

  function finishEditing() {
    setEditing(false)
    if (initialEditing) router.replace(`/docs/${initialDoc.id}`)
  }

  function formatBody(format: Parameters<typeof applyMarkdownFormat>[0]) {
    const textarea = bodyRef.current
    if (!textarea) return
    const result = applyMarkdownFormat(format, textarea.value, textarea.selectionStart, textarea.selectionEnd)
    flushSync(() => setDraft((current) => ({ ...current, body: result.value })))
    textarea.focus()
    textarea.setSelectionRange(result.selectionStart, result.selectionEnd)
  }

  function save() {
    setError("")
    const input: UpdateDocInput = {}
    if (draft.title !== initialDoc.title) input.title = draft.title.trim()
    if (draft.body !== initialDoc.body) input.body = draft.body
    if (!sameValues(draft.tags, initialDoc.tags)) input.tags = draft.tags
    if (!sameValues(draft.taskIds, initialDoc.taskIds)) input.taskIds = draft.taskIds
    startTransition(async () => {
      try {
        // revalidatePath in the action refreshes initialDoc before the view is shown.
        if (Object.keys(input).length > 0) await updateDocAction(initialDoc.id, input)
        finishEditing()
      } catch {
        setError("ドキュメントを保存できませんでした")
      }
    })
  }

  function archive() {
    if (!window.confirm("このドキュメントをアーカイブしますか？")) return
    setError("")
    startTransition(async () => {
      try {
        await archiveDocAction(initialDoc.id)
        router.push("/docs")
      } catch {
        setError("ドキュメントをアーカイブできませんでした")
      }
    })
  }

  function openPicker() {
    setError("")
    if (taskOptions) {
      setPickerOpen(true)
      return
    }
    startLoadingTasks(async () => {
      try {
        setTaskOptions(await listDocTaskOptionsAction())
        setPickerOpen(true)
      } catch {
        setError("タスクを取得できませんでした")
      }
    })
  }

  const doc = editing ? draft : initialDoc
  const tasksById = new Map((taskOptions ?? initialTasks).map((task) => [task.id, task.title]))
  const content = doc.body
    ? <MarkdownPreview content={doc.body} documentFormatting />
    : <p className="text-sm text-[var(--text-faint)]">本文なし</p>

  return (
    <main className="w-full max-w-3xl mx-auto p-4 space-y-4 lg:p-6">
      {error && <p role="alert" className="text-sm text-[var(--status-cancel)]">{error}</p>}

      {editing ? (
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <label className="grid gap-2 text-sm">
            タイトル
            <input className="field w-full" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <div className="flex gap-2" role="group" aria-label="本文の表示モード">
            <button type="button" className={modeButtonClass} aria-pressed={!preview} onClick={() => setPreview(false)}>編集</button>
            <button type="button" className={modeButtonClass} aria-pressed={preview} onClick={() => setPreview(true)}>プレビュー</button>
          </div>
          {preview ? (
            <div className="min-h-48 border border-[var(--border)] p-4 break-words">{content}</div>
          ) : (
            <div className="space-y-2">
              <div className="flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Markdown 書式">
                {markdownFormats.map(({ id, label }) => (
                  <button key={id} type="button" className={`${buttonClass} shrink-0`} onMouseDown={(e) => e.preventDefault()} onClick={() => formatBody(id)}>{label}</button>
                ))}
              </div>
              <textarea
                ref={bodyRef}
                aria-label="Markdown 本文"
                className="field w-full min-h-48 font-mono"
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              />
            </div>
          )}
          <section className="space-y-2" aria-label="タグ">
            <h2 className="text-sm text-[var(--text-dim)]">タグ</h2>
            <TagSelector size="lg" options={tagOptions} selected={draft.tags} onChange={(tags) => setDraft({ ...draft, tags })} />
          </section>
        </fieldset>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h1 className="min-w-0 text-xl font-bold break-words">{doc.title || "無題"}</h1>
            {doc.archived ? <span className="text-sm text-[var(--text-dim)]">アーカイブ済み</span> : (
              <button type="button" className={buttonClass} onClick={startEditing} disabled={pending}>編集</button>
            )}
          </div>
          {doc.tags.length > 0 && <p className="text-xs text-[var(--text-dim)] break-words">{doc.tags.join(" · ")}</p>}
          <div className="break-words">{content}</div>
        </>
      )}

      <section className="border-t border-[var(--border)] pt-4 space-y-2" aria-label="リンク済みタスク">
        <h2 className="text-sm text-[var(--text-dim)]">リンク済みタスク</h2>
        {doc.taskIds.length === 0 ? <p className="text-sm text-[var(--text-faint)]">タスクなし</p> : (
          <ul className="space-y-2">
            {doc.taskIds.map((id) => (
              <li key={id} className="flex items-center gap-2">
                <Link href={`/?task=${encodeURIComponent(id)}`} className="flex items-center min-h-11 min-w-0 text-sm text-[var(--accent)] hover:underline">
                  <span className="break-all">{tasksById.get(id) || "無題のタスク"}</span>
                </Link>
                {editing && <button type="button" className={`${buttonClass} shrink-0`} disabled={pending} onClick={() => setDraft({ ...draft, taskIds: draft.taskIds.filter((taskId) => taskId !== id) })}>リンク解除</button>}
              </li>
            ))}
          </ul>
        )}
        {editing && <button type="button" className={buttonClass} onClick={openPicker} disabled={pending || loadingTasks}>{loadingTasks ? "取得中…" : "既存タスクをリンク"}</button>}
      </section>

      {editing ? (
        <div className="flex gap-2">
          <button type="button" className="min-h-11 px-3 bg-[var(--accent)] text-[var(--bg)] text-xs font-pixel disabled:opacity-50" onClick={save} disabled={pending || loadingTasks}>
            {pending ? "保存中…" : "保存"}
          </button>
          <button type="button" className={buttonClass} disabled={pending || loadingTasks} onClick={() => { setError(""); finishEditing() }}>キャンセル</button>
        </div>
      ) : !doc.archived && (
        <button type="button" className={buttonClass} onClick={archive} disabled={pending}>アーカイブ</button>
      )}

      {pickerOpen && taskOptions && (
        <TaskPickerModal
          open
          onClose={() => setPickerOpen(false)}
          title="既存タスクをリンク"
          allTasks={taskOptions}
          selectedIds={[]}
          excludedIds={new Set(draft.taskIds)}
          multiple={false}
          onSave={(ids) => setDraft({ ...draft, taskIds: [...draft.taskIds, ...ids] })}
        />
      )}
    </main>
  )
}
