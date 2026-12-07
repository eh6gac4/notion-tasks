import type { D1Database, R2Bucket } from "@cloudflare/workers-types"
import { IMAGE_EXT_RE, INITIAL_STATUSES, PRIORITY_ORDER } from "@/constants/task"
import type {
  CreateTaskInput,
  MuseConsultation,
  Task,
  TaskAttachment,
  TaskComment,
  TaskIcon,
  TaskPriority,
  TaskStatus,
  UpdateTaskInput,
} from "@/types/task"
import type { AttachmentReadableStore, TaskStore } from "./types"

/** 添付ファイル 1 件あたりの上限 */
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

type TaskRow = {
  id: string
  title: string
  icon_type: "emoji" | "url" | null
  icon_value: string | null
  status: string | null
  priority: string | null
  due: string | null
  location: string | null
  source: string | null
  source_url: string | null
  created_time: string
  last_edited_time: string
}

type AttachmentRow = {
  id: string
  task_id: string
  sort_order: number
  name: string
  r2_key: string
  content_type: string
  size: number
}

type ConsultationRow = {
  id: string
  task_id: string
  question: string
  status: MuseConsultation["status"]
  answer: string | null
  actions_taken: string | null
  created_time: string
  answered_time: string | null
}

function rowToConsultation(row: ConsultationRow): MuseConsultation {
  return {
    id: row.id,
    taskId: row.task_id,
    question: row.question,
    status: row.status,
    answer: row.answer,
    actionsTaken: row.actions_taken,
    createdTime: row.created_time,
    answeredTime: row.answered_time,
  }
}

// recurring-d1.ts も同じ DB へ書くため、created_time / last_edited_time の
// 形式と id の採番を 1 箇所に保つ目的で export している。
export function nowIso(): string {
  return new Date().toISOString()
}

export function newId(): string {
  return crypto.randomUUID()
}

function placeholders(n: number): string {
  return Array.from({ length: n }, () => "?").join(", ")
}

function rowToIcon(row: TaskRow): TaskIcon | null {
  if (row.icon_type === "emoji" && row.icon_value) return { type: "emoji", emoji: row.icon_value }
  if (row.icon_type === "url" && row.icon_value) return { type: "url", url: row.icon_value }
  return null
}

/**
 * 添付の公開 URL。
 * `/api/file/[pageId]/[index]` proxy route と UI をそのまま流用できる。
 */
function attachmentUrl(taskId: string, index: number, lastEditedTime: string): string {
  return `/api/file/${taskId}/${index}?v=${encodeURIComponent(lastEditedTime)}`
}

function toAttachments(rows: AttachmentRow[], taskId: string, lastEditedTime: string): TaskAttachment[] {
  return rows.map((r, index) => ({
    name: r.name,
    url: attachmentUrl(taskId, index, lastEditedTime),
    isImage: IMAGE_EXT_RE.test(r.name),
  }))
}

/**
 * Cloudflare D1 (+ 添付実体は R2) をバックエンドとする TaskStore 実装。
 *
 * 保存形式:
 * - 本文は Markdown を `tasks.body` に丸ごと持つ (block 差分適用が不要になる)
 * - 親/子・前/次は有向辺 1 本 (`task_relations`) だけを持ち、逆方向は導出する
 * - 添付の署名 URL 問題が無いので、proxy route は R2 から直接返すだけになる
 */
export class D1TaskStore implements TaskStore, AttachmentReadableStore {
  constructor(
    private readonly db: D1Database,
    private readonly bucket?: R2Bucket,
  ) {}

  // --- 読み取り ---

  async getTasks(options?: { statuses?: TaskStatus[]; includeNullStatus?: boolean }): Promise<Task[]> {
    const statuses = options?.statuses ?? INITIAL_STATUSES
    if (statuses.length === 0 && !options?.includeNullStatus) return []

    const priorityRank = PRIORITY_ORDER.map((p, i) => `WHEN '${p}' THEN ${i}`).join(" ")
    const rows = await this.db
      .prepare(
        `SELECT * FROM tasks
         WHERE (status IN (${placeholders(statuses.length)})${options?.includeNullStatus ? " OR status IS NULL" : ""})
         ORDER BY CASE priority ${priorityRank} ELSE ${PRIORITY_ORDER.length} END,
                  due IS NULL, due ASC,
                  created_time ASC`,
      )
      .bind(...statuses)
      .all<TaskRow>()

    return this.hydrate(rows.results ?? [])
  }

  async getTask(id: string): Promise<Task | null> {
    const row = await this.db.prepare(`SELECT * FROM tasks WHERE id = ?`).bind(id).first<TaskRow>()
    if (!row) return null
    const [task] = await this.hydrate([row])
    return task ?? null
  }

  /**
   * tasks 行に対して tag / assignee / relation / attachment をまとめて引き、
   * JS 側で組み立てる。行ごとに引くと D1 の往復が件数分増えるため IN 句でまとめるが、
   * D1 は 1 クエリあたりのバインド変数が 100 個までなので ID をチャンクする。
   */
  private async hydrate(rows: TaskRow[]): Promise<Task[]> {
    if (rows.length === 0) return []
    const ids = rows.map((r) => r.id)

    type TagRow = { task_id: string; tag: string }
    type AssigneeRow = { task_id: string; assignee: string }
    type Rel = { from_id: string; to_id: string; type: "parent" | "next" }

    const tagRows: TagRow[] = []
    const assigneeRows: AssigneeRow[] = []
    const out: Rel[] = []
    const inn: Rel[] = []
    const attachRows: AttachmentRow[] = []

    for (const chunk of chunked(ids, 100)) {
      const ph = placeholders(chunk.length)
      const [tagRes, assigneeRes, relOutRes, relInRes, attachRes] = await this.db.batch([
        this.db.prepare(`SELECT task_id, tag FROM task_tags WHERE task_id IN (${ph})`).bind(...chunk),
        this.db.prepare(`SELECT task_id, assignee FROM task_assignees WHERE task_id IN (${ph})`).bind(...chunk),
        this.db.prepare(`SELECT from_id, to_id, type FROM task_relations WHERE from_id IN (${ph})`).bind(...chunk),
        this.db.prepare(`SELECT from_id, to_id, type FROM task_relations WHERE to_id IN (${ph})`).bind(...chunk),
        this.db
          .prepare(`SELECT * FROM task_attachments WHERE task_id IN (${ph}) ORDER BY task_id, sort_order`)
          .bind(...chunk),
      ])
      tagRows.push(...((tagRes.results ?? []) as TagRow[]))
      assigneeRows.push(...((assigneeRes.results ?? []) as AssigneeRow[]))
      out.push(...((relOutRes.results ?? []) as Rel[]))
      inn.push(...((relInRes.results ?? []) as Rel[]))
      attachRows.push(...((attachRes.results ?? []) as AttachmentRow[]))
    }

    const tags = groupBy(tagRows, (r) => r.task_id, (r) => r.tag)
    const assignees = groupBy(assigneeRows, (r) => r.task_id, (r) => r.assignee)

    // 有向辺 from → to を、両向きのプロパティに展開する。
    //   parent: from の親が to      → 逆引きは to の子が from
    //   next  : from の次が to      → 逆引きは to の前が from
    const parents = groupBy(out.filter((r) => r.type === "parent"), (r) => r.from_id, (r) => r.to_id)
    const children = groupBy(inn.filter((r) => r.type === "parent"), (r) => r.to_id, (r) => r.from_id)
    const nexts = groupBy(out.filter((r) => r.type === "next"), (r) => r.from_id, (r) => r.to_id)
    const prevs = groupBy(inn.filter((r) => r.type === "next"), (r) => r.to_id, (r) => r.from_id)

    const attachments = new Map<string, AttachmentRow[]>()
    for (const a of attachRows) {
      const list = attachments.get(a.task_id) ?? []
      list.push(a)
      attachments.set(a.task_id, list)
    }

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      icon: rowToIcon(row),
      status: (row.status ?? null) as TaskStatus | null,
      priority: (row.priority ?? null) as TaskPriority | null,
      due: row.due,
      tags: tags.get(row.id) ?? [],
      location: row.location,
      assignees: assignees.get(row.id) ?? [],
      source: row.source,
      sourceUrl: row.source_url,
      parentTaskIds: parents.get(row.id) ?? [],
      childTaskIds: children.get(row.id) ?? [],
      prevTaskIds: prevs.get(row.id) ?? [],
      nextTaskIds: nexts.get(row.id) ?? [],
      createdTime: row.created_time,
      lastEditedTime: row.last_edited_time,
      attachments: toAttachments(attachments.get(row.id) ?? [], row.id, row.last_edited_time),
    }))
  }

  async getTagOptions(): Promise<string[]> {
    const res = await this.db
      .prepare(`SELECT value FROM option_sets WHERE kind = 'tag' ORDER BY sort_order, value`)
      .all<{ value: string }>()
    return (res.results ?? []).map((r) => r.value)
  }

  async getLocationOptions(): Promise<string[]> {
    const res = await this.db
      .prepare(`SELECT value FROM option_sets WHERE kind = 'location' ORDER BY sort_order, value`)
      .all<{ value: string }>()
    return (res.results ?? []).map((r) => r.value)
  }

  async getTaskBlocks(id: string): Promise<string> {
    const row = await this.db.prepare(`SELECT body FROM tasks WHERE id = ?`).bind(id).first<{ body: string }>()
    return row?.body ?? ""
  }

  // --- 書き込み ---

  async createTask(input: CreateTaskInput): Promise<Task> {
    const id = newId()
    const ts = nowIso()

    const statements = [
      this.db
        .prepare(
          `INSERT INTO tasks (id, title, status, priority, due, location, source, source_url, body, created_time, last_edited_time)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          input.title,
          input.status ?? null,
          input.priority ?? null,
          input.due ?? null,
          input.location ?? null,
          input.source ?? null,
          input.sourceUrl ?? null,
          input.body ?? "",
          ts,
          ts,
        ),
      ...this.tagStatements(id, input.tags ?? []),
      ...this.optionStatements("tag", input.tags ?? []),
      ...this.optionStatements("location", input.location ? [input.location] : []),
      ...this.relationStatements(id, "parent", input.parentTaskId ? [input.parentTaskId] : []),
      ...this.relationStatements(id, "next", input.nextTaskId ? [input.nextTaskId] : []),
    ]

    // prevTaskId は「自分の前が X」= 「X の次が自分」なので辺の向きが逆になる。
    if (input.prevTaskId) {
      statements.push(
        this.db
          .prepare(`INSERT OR IGNORE INTO task_relations (from_id, to_id, type) VALUES (?, ?, 'next')`)
          .bind(input.prevTaskId, id),
      )
    }

    await this.db.batch(statements)

    const task = await this.getTask(id)
    if (!task) throw new Error(`createTask: 作成直後のタスクを読み戻せません (${id})`)
    return task
  }

  async updateTask(id: string, input: UpdateTaskInput): Promise<Task> {
    const ts = nowIso()
    const sets: string[] = []
    const values: unknown[] = []

    const set = (col: string, value: unknown) => {
      sets.push(`${col} = ?`)
      values.push(value)
    }

    if (input.title !== undefined) set("title", input.title)
    if (input.status !== undefined) set("status", input.status)
    if (input.priority !== undefined) set("priority", input.priority ?? null)
    if (input.due !== undefined) set("due", input.due ?? null)
    if (input.location !== undefined) set("location", input.location ?? null)
    if (input.source !== undefined) set("source", input.source)
    if (input.sourceUrl !== undefined) set("source_url", input.sourceUrl)
    if (input.body !== undefined) set("body", input.body)
    set("last_edited_time", ts)

    const statements = [
      this.db.prepare(`UPDATE tasks SET ${sets.join(", ")} WHERE id = ?`).bind(...values, id),
    ]

    if (input.tags !== undefined) {
      statements.push(this.db.prepare(`DELETE FROM task_tags WHERE task_id = ?`).bind(id))
      statements.push(...this.tagStatements(id, input.tags))
      statements.push(...this.optionStatements("tag", input.tags))
    }
    if (input.location) {
      statements.push(...this.optionStatements("location", [input.location]))
    }
    if (input.parentTaskIds !== undefined) {
      statements.push(
        this.db.prepare(`DELETE FROM task_relations WHERE from_id = ? AND type = 'parent'`).bind(id),
      )
      statements.push(...this.relationStatements(id, "parent", input.parentTaskIds))
    }
    if (input.nextTaskIds !== undefined) {
      statements.push(this.db.prepare(`DELETE FROM task_relations WHERE from_id = ? AND type = 'next'`).bind(id))
      statements.push(...this.relationStatements(id, "next", input.nextTaskIds))
    }
    if (input.prevTaskIds !== undefined) {
      // 前タスクは入ってくる辺なので to_id 側で張り替える。
      statements.push(this.db.prepare(`DELETE FROM task_relations WHERE to_id = ? AND type = 'next'`).bind(id))
      for (const prevId of input.prevTaskIds) {
        statements.push(
          this.db
            .prepare(`INSERT OR IGNORE INTO task_relations (from_id, to_id, type) VALUES (?, ?, 'next')`)
            .bind(prevId, id),
        )
      }
    }

    await this.db.batch(statements)

    const task = await this.getTask(id)
    if (!task) throw new Error(`updateTask: タスクが見つかりません (${id})`)
    return task
  }

  async updateTaskBlocks(id: string, markdown: string): Promise<void> {
    await this.db
      .prepare(`UPDATE tasks SET body = ?, last_edited_time = ? WHERE id = ?`)
      .bind(markdown, nowIso(), id)
      .run()
  }

  private tagStatements(taskId: string, tags: string[]) {
    return tags.map((tag) =>
      this.db.prepare(`INSERT OR IGNORE INTO task_tags (task_id, tag) VALUES (?, ?)`).bind(taskId, tag),
    )
  }

  /**
   * タスク保存時に、使われたタグ/場所を option_sets へ昇格させる。
   * 選択肢は option_sets に保存し、
   * 「保存された値がそのまま次回の候補になる」方式にする。既存値は PK 衝突で無視。
   * sort_order は同 kind の現在最大 +1。
   */
  private optionStatements(kind: "tag" | "location", values: string[]) {
    return values
      .filter((v) => v.length > 0)
      .map((value) =>
        this.db
          .prepare(
            `INSERT OR IGNORE INTO option_sets (kind, value, sort_order)
             SELECT ?, ?, COALESCE(MAX(sort_order), -1) + 1 FROM option_sets WHERE kind = ?`,
          )
          .bind(kind, value, kind),
      )
  }

  private relationStatements(fromId: string, type: "parent" | "next", toIds: string[]) {
    return toIds.map((toId) =>
      this.db
        .prepare(`INSERT OR IGNORE INTO task_relations (from_id, to_id, type) VALUES (?, ?, ?)`)
        .bind(fromId, toId, type),
    )
  }

  // --- コメント ---

  async getTaskComments(id: string): Promise<TaskComment[]> {
    const res = await this.db
      .prepare(`SELECT id, text, author, created_time FROM task_comments WHERE task_id = ? ORDER BY created_time`)
      .bind(id)
      .all<{ id: string; text: string; author: string; created_time: string }>()
    return (res.results ?? []).map((r) => ({
      id: r.id,
      text: r.text,
      author: r.author,
      createdTime: r.created_time,
    }))
  }

  async createTaskComment(id: string, text: string, author = "Unknown"): Promise<TaskComment> {
    const comment: TaskComment = { id: newId(), text, author, createdTime: nowIso() }
    await this.db
      .prepare(`INSERT INTO task_comments (id, task_id, text, author, created_time) VALUES (?, ?, ?, ?, ?)`)
      .bind(comment.id, id, comment.text, comment.author, comment.createdTime)
      .run()
    return comment
  }

  // --- ミウに相談 ---

  async createConsultation(taskId: string, question: string): Promise<MuseConsultation> {
    const row = await this.db
      .prepare(`INSERT INTO muse_consultations (id, task_id, question, created_time) VALUES (?, ?, ?, ?) RETURNING *`)
      .bind(newId(), taskId, question, nowIso())
      .first<ConsultationRow>()
    if (!row) throw new Error("Consultation creation failed")
    return rowToConsultation(row)
  }

  async getConsultation(id: string): Promise<MuseConsultation | null> {
    const row = await this.db.prepare(`SELECT * FROM muse_consultations WHERE id = ?`).bind(id).first<ConsultationRow>()
    return row ? rowToConsultation(row) : null
  }

  async listConsultationsForTask(taskId: string): Promise<MuseConsultation[]> {
    const res = await this.db
      .prepare(`SELECT * FROM muse_consultations WHERE task_id = ? ORDER BY created_time`)
      .bind(taskId)
      .all<ConsultationRow>()
    return (res.results ?? []).map(rowToConsultation)
  }

  async listPendingConsultations(): Promise<MuseConsultation[]> {
    const res = await this.db
      .prepare(`SELECT * FROM muse_consultations WHERE status = 'pending' ORDER BY created_time`)
      .all<ConsultationRow>()
    return (res.results ?? []).map(rowToConsultation)
  }

  async answerConsultation(id: string, answer: string, actionsTaken?: string): Promise<MuseConsultation> {
    const answeredTime = nowIso()
    const text = actionsTaken?.trim() ? `${answer}\n\n【実施した操作】\n${actionsTaken}` : answer
    const [updated] = await this.db.batch<ConsultationRow>([
      this.db
        .prepare(`UPDATE muse_consultations
          SET status = 'answered', answer = ?, actions_taken = ?, answered_time = ?
          WHERE id = ? RETURNING *`)
        .bind(answer, actionsTaken ?? null, answeredTime, id),
      this.db
        .prepare(`INSERT INTO task_comments (id, task_id, text, author, created_time)
          SELECT ?, task_id, ?, 'ミウ', ? FROM muse_consultations WHERE id = ?`)
        .bind(newId(), text, answeredTime, id),
    ])
    const row = updated.results?.[0]
    if (!row) throw new Error(`Consultation not found: ${id}`)
    return rowToConsultation(row)
  }

  // --- 添付ファイル ---

  async uploadTaskAttachment(taskId: string, file: File): Promise<TaskAttachment[]> {
    if (!this.bucket) throw new Error("添付ファイル用の R2 バケットが設定されていません")
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error(`ファイルサイズが上限 (20 MB) を超えています: ${file.name}`)
    }

    const attachmentId = newId()
    const key = `tasks/${taskId}/${attachmentId}/${file.name}`
    const contentType = file.type || "application/octet-stream"

    // Workers ランタイムでは受信 multipart 由来の File がストリーム読み取り済みに
    // なり得るため、arrayBuffer() で実体化してから put する。
    const buf = await file.arrayBuffer()
    await this.bucket.put(key, buf, { httpMetadata: { contentType } })

    const next = await this.db
      .prepare(`SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM task_attachments WHERE task_id = ?`)
      .bind(taskId)
      .first<{ next: number }>()

    const ts = nowIso()
    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO task_attachments (id, task_id, sort_order, name, r2_key, content_type, size, created_time)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(attachmentId, taskId, next?.next ?? 0, file.name, key, contentType, file.size, ts),
      this.db.prepare(`UPDATE tasks SET last_edited_time = ? WHERE id = ?`).bind(ts, taskId),
    ])

    return this.listAttachments(taskId, ts)
  }

  async removeTaskAttachment(taskId: string, index: number): Promise<TaskAttachment[]> {
    const rows = await this.attachmentRows(taskId)
    const target = rows[index]
    if (!target) throw new Error(`添付ファイルが見つかりません (index=${index})`)

    if (this.bucket) await this.bucket.delete(target.r2_key)

    const ts = nowIso()
    await this.db.batch([
      this.db.prepare(`DELETE FROM task_attachments WHERE id = ?`).bind(target.id),
      this.db.prepare(`UPDATE tasks SET last_edited_time = ? WHERE id = ?`).bind(ts, taskId),
    ])

    return this.listAttachments(taskId, ts)
  }

  /** proxy route から添付の実体を返すためのフック */
  async readAttachment(taskId: string, index: number) {
    if (!this.bucket) return null
    const rows = await this.attachmentRows(taskId)
    const target = rows[index]
    if (!target) return null
    const object = await this.bucket.get(target.r2_key)
    if (!object) return null
    // 上限 20 MB なので全読みしてしまう。ストリームのまま返すと Workers の
    // ReadableStream と DOM の ReadableStream の型が噛み合わない。
    return { data: await object.arrayBuffer(), contentType: target.content_type, name: target.name }
  }

  private async attachmentRows(taskId: string): Promise<AttachmentRow[]> {
    const res = await this.db
      .prepare(`SELECT * FROM task_attachments WHERE task_id = ? ORDER BY sort_order`)
      .bind(taskId)
      .all<AttachmentRow>()
    return res.results ?? []
  }

  private async listAttachments(taskId: string, lastEditedTime: string): Promise<TaskAttachment[]> {
    return toAttachments(await this.attachmentRows(taskId), taskId, lastEditedTime)
  }
}

function* chunked<T>(items: T[], size: number): Generator<T[]> {
  for (let i = 0; i < items.length; i += size) yield items.slice(i, i + size)
}

function groupBy<T, V>(rows: T[] | undefined, key: (row: T) => string, value: (row: T) => V): Map<string, V[]> {
  const map = new Map<string, V[]>()
  for (const row of rows ?? []) {
    const k = key(row)
    const list = map.get(k) ?? []
    list.push(value(row))
    map.set(k, list)
  }
  return map
}
