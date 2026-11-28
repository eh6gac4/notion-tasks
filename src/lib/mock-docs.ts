import type { Doc } from "@/types/doc"
import { getMockTask } from "@/lib/mock-tasks"
import type { DocStore } from "@/lib/store/types"

const sample: Doc = {
  id: "mock-doc-1",
  title: "作業メモ",
  body: "## 作業の準備\n\n- [ ] 最新の手順を確認する\n- [ ] バックアップを取る",
  tags: ["手順"],
  taskIds: ["mock-1"],
  parentId: null,
  archived: false,
  createdTime: "2026-04-24T10:00:00.000Z",
  lastEditedTime: "2026-04-24T10:00:00.000Z",
}

export function createMockDocStore(): DocStore {
  const docs = new Map([[sample.id, structuredClone(sample)]])

  function requiredDoc(id: string): Doc {
    const doc = docs.get(id)
    if (!doc) throw new Error(`Doc not found: ${id}`)
    return doc
  }

  function save(doc: Doc): Doc {
    if (doc.parentId !== null && !docs.has(doc.parentId)) throw new Error("Parent doc not found")
    if (doc.taskIds.some((id) => !getMockTask(id))) throw new Error("Task not found")
    doc.tags = [...new Set(doc.tags)].sort()
    doc.taskIds = [...new Set(doc.taskIds)].sort()
    docs.set(doc.id, doc)
    return structuredClone(doc)
  }

  return {
    async listDocs({ query, tag, includeArchived } = {}) {
      const needle = query?.trim().toLowerCase()
      return [...docs.values()]
        .filter((doc) => includeArchived || !doc.archived)
        .filter((doc) => !needle || doc.title.toLowerCase().includes(needle) || doc.body.toLowerCase().includes(needle))
        .filter((doc) => tag === undefined || doc.tags.includes(tag))
        .sort((a, b) => b.lastEditedTime.localeCompare(a.lastEditedTime) || a.id.localeCompare(b.id))
        .map((doc) => structuredClone(doc))
    },
    async getDoc(id) {
      const doc = docs.get(id)
      return doc ? structuredClone(doc) : null
    },
    async createDoc(input) {
      const now = new Date().toISOString()
      return save({
        id: crypto.randomUUID(), title: input.title, body: input.body ?? "",
        tags: input.tags ?? [], taskIds: input.taskIds ?? [], parentId: input.parentId ?? null,
        archived: false, createdTime: now, lastEditedTime: now,
      })
    },
    async updateDoc(id, input, { linkTaskId } = {}) {
      const doc = requiredDoc(id)
      const taskIds = input.taskIds ?? doc.taskIds
      return save({
        ...doc,
        title: input.title ?? doc.title,
        body: input.body ?? doc.body,
        tags: input.tags ?? doc.tags,
        taskIds: linkTaskId === undefined ? taskIds : [...taskIds, linkTaskId],
        parentId: input.parentId === undefined ? doc.parentId : input.parentId,
        lastEditedTime: new Date().toISOString(),
      })
    },
    async archiveDoc(id) {
      const doc = requiredDoc(id)
      if (doc.archived) return structuredClone(doc)
      return save({ ...doc, archived: true, lastEditedTime: new Date().toISOString() })
    },
    async getDocsForTask(taskId) {
      return (await this.listDocs()).filter((doc) => doc.taskIds.includes(taskId))
    },
    async getTagOptions() {
      return [...new Set((await this.listDocs()).flatMap((doc) => doc.tags))].sort()
    },
  }
}

export const mockDocStore = createMockDocStore()
