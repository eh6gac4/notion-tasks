import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types"
import type { CreateDocInput, Doc, UpdateDocInput } from "@/types/doc"
import { newId, nowIso } from "./d1"
import type { DocStore, ListDocsOptions } from "./types"

type DocRow = {
  id: string
  title: string
  body: string
  parent_id: string | null
  archived: number
  created_time: string
  last_edited_time: string
  tags: string
  task_ids: string
}

const selectDocs = `SELECT d.*,
  (SELECT json_group_array(tag ORDER BY tag) FROM doc_tags WHERE doc_id = d.id) AS tags,
  (SELECT json_group_array(task_id ORDER BY task_id) FROM doc_tasks WHERE doc_id = d.id) AS task_ids
  FROM docs d`
const docOrder = "ORDER BY d.last_edited_time DESC, d.id"

function toDoc(row: DocRow): Doc {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    parentId: row.parent_id,
    archived: row.archived === 1,
    createdTime: row.created_time,
    lastEditedTime: row.last_edited_time,
    tags: JSON.parse(row.tags),
    taskIds: JSON.parse(row.task_ids),
  }
}

export class D1DocStore implements DocStore {
  constructor(private readonly db: D1Database) {}

  async listDocs({ query, tag, includeArchived }: ListDocsOptions = {}): Promise<Doc[]> {
    const filters = ["1=1"]
    const values: string[] = []
    if (!includeArchived) filters.push("d.archived = 0")
    if (query?.trim()) {
      const pattern = `%${query.trim().replace(/[\\%_]/g, "\\$&")}%`
      filters.push("(d.title LIKE ? ESCAPE '\\' OR d.body LIKE ? ESCAPE '\\')")
      values.push(pattern, pattern)
    }
    if (tag !== undefined) {
      filters.push("EXISTS (SELECT 1 FROM doc_tags WHERE doc_id = d.id AND tag = ?)")
      values.push(tag)
    }
    const { results } = await this.db.prepare(
      `${selectDocs} WHERE ${filters.join(" AND ")} ${docOrder}`,
    ).bind(...values).all<DocRow>()
    return results.map(toDoc)
  }

  async getDoc(id: string): Promise<Doc | null> {
    const row = await this.selectDoc(id).first<DocRow>()
    return row ? toDoc(row) : null
  }

  async createDoc(input: CreateDocInput): Promise<Doc> {
    const id = newId()
    const now = nowIso()
    return this.writeDoc(id, [
      this.db.prepare(`INSERT INTO docs (id, title, body, parent_id, created_time, last_edited_time)
        VALUES (?, ?, ?, ?, ?, ?)`).bind(id, input.title, input.body ?? "", input.parentId ?? null, now, now),
      ...this.relationWrites(id, input),
    ])
  }

  async updateDoc(id: string, input: UpdateDocInput, { linkTaskId }: { linkTaskId?: string } = {}): Promise<Doc> {
    const columns = ["last_edited_time = ?"]
    const values: (string | null)[] = [nowIso()]
    for (const [column, value] of [
      ["title", input.title], ["body", input.body], ["parent_id", input.parentId],
    ] as const) {
      if (value === undefined) continue
      columns.push(`${column} = ?`)
      values.push(value)
    }
    const statements = [
      this.db.prepare(`UPDATE docs SET ${columns.join(", ")} WHERE id = ?`).bind(...values, id),
      ...this.relationWrites(id, input),
    ]
    if (linkTaskId !== undefined) statements.push(this.insertTaskLink(id, linkTaskId))
    return this.writeDoc(id, statements)
  }

  async archiveDoc(id: string): Promise<Doc> {
    return this.writeDoc(id, [
      this.db.prepare("UPDATE docs SET archived = 1, last_edited_time = ? WHERE id = ? AND archived = 0")
        .bind(nowIso(), id),
    ])
  }

  async getDocsForTask(taskId: string): Promise<Doc[]> {
    const { results } = await this.db.prepare(
      `${selectDocs} JOIN doc_tasks t ON t.doc_id = d.id WHERE t.task_id = ? AND d.archived = 0 ${docOrder}`,
    ).bind(taskId).all<DocRow>()
    return results.map(toDoc)
  }

  async getTagOptions(): Promise<string[]> {
    const { results } = await this.db.prepare(
      "SELECT DISTINCT tag FROM doc_tags JOIN docs ON docs.id = doc_tags.doc_id WHERE archived = 0 ORDER BY tag",
    ).all<{ tag: string }>()
    return results.map(({ tag }) => tag)
  }

  private selectDoc(id: string) {
    return this.db.prepare(`${selectDocs} WHERE d.id = ?`).bind(id)
  }

  private async writeDoc(id: string, statements: D1PreparedStatement[]): Promise<Doc> {
    const results = await this.db.batch<DocRow>([...statements, this.selectDoc(id)])
    const row = results.at(-1)?.results[0]
    if (!row) throw new Error(`Doc not found: ${id}`)
    return toDoc(row)
  }

  private insertTaskLink(id: string, taskId: string) {
    return this.db.prepare("INSERT INTO doc_tasks (doc_id, task_id) VALUES (?, ?) ON CONFLICT DO NOTHING")
      .bind(id, taskId)
  }

  private relationWrites(id: string, input: UpdateDocInput): D1PreparedStatement[] {
    const statements: D1PreparedStatement[] = []
    if (input.tags !== undefined) {
      statements.push(this.db.prepare("DELETE FROM doc_tags WHERE doc_id = ?").bind(id))
      for (const tag of new Set(input.tags)) {
        statements.push(this.db.prepare("INSERT INTO doc_tags (doc_id, tag) VALUES (?, ?)").bind(id, tag))
      }
    }
    if (input.taskIds !== undefined) {
      statements.push(this.db.prepare("DELETE FROM doc_tasks WHERE doc_id = ?").bind(id))
      for (const taskId of new Set(input.taskIds)) statements.push(this.insertTaskLink(id, taskId))
    }
    return statements
  }
}
