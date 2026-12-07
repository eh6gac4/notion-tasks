import type { Task, TaskStatus, TaskComment, TaskAttachment, CreateTaskInput, UpdateTaskInput, MuseConsultation } from "@/types/task"

const now = new Date().toISOString()

const INITIAL_TASKS: Task[] = [
  {
    id: "mock-1",
    title: "【DEV】ルーターのファームウェア更新",
    icon: { type: "emoji", emoji: "🌐" },
    status: "未着手",
    priority: "high",
    due: "2026-04-25",
    tags: ["Network"],
    location: null,
    assignees: [],
    source: null,
    sourceUrl: null,
    parentTaskIds: [],
    childTaskIds: [],
    prevTaskIds: [],
    nextTaskIds: ["mock-4"],
    createdTime: now,
    lastEditedTime: now,
    attachments: [],
  },
  {
    id: "mock-2",
    title: "【DEV】技術ブログ記事を書く",
    icon: { type: "emoji", emoji: "✍️" },
    status: "未着手",
    priority: "medium",
    due: null,
    tags: ["Blog", "Tech"],
    location: null,
    assignees: [],
    source: null,
    sourceUrl: null,
    parentTaskIds: [],
    childTaskIds: ["mock-3"],
    prevTaskIds: [],
    nextTaskIds: [],
    createdTime: now,
    lastEditedTime: now,
    attachments: [],
  },
  {
    id: "mock-3",
    title: "【DEV】ドラフト作成",
    icon: { type: "emoji", emoji: "📝" },
    status: "未着手",
    priority: "low",
    due: null,
    tags: ["Blog"],
    location: null,
    assignees: [],
    source: null,
    sourceUrl: null,
    parentTaskIds: ["mock-2"],
    childTaskIds: [],
    prevTaskIds: [],
    nextTaskIds: [],
    createdTime: now,
    lastEditedTime: now,
    attachments: [],
  },
  {
    id: "mock-4",
    title: "【DEV】家計簿の月次集計",
    icon: null,
    status: "進行中",
    priority: "high",
    due: "2026-04-30T18:00:00.000+09:00",
    tags: ["Finance"],
    location: null,
    assignees: [],
    source: null,
    sourceUrl: null,
    parentTaskIds: [],
    childTaskIds: [],
    prevTaskIds: ["mock-1"],
    nextTaskIds: ["mock-5"],
    createdTime: now,
    lastEditedTime: now,
    attachments: [],
  },
  {
    id: "mock-5",
    title: "【DEV】サーバー監視ダッシュボード改善",
    icon: { type: "emoji", emoji: "🖥️" },
    status: "進行中",
    priority: "medium",
    due: null,
    tags: ["Tech", "Operation"],
    location: null,
    assignees: [],
    source: null,
    sourceUrl: null,
    parentTaskIds: [],
    childTaskIds: [],
    prevTaskIds: ["mock-4"],
    nextTaskIds: [],
    createdTime: now,
    lastEditedTime: now,
    attachments: [],
  },
  {
    id: "mock-6",
    title: "【DEV】デプロイ手順の見直し",
    icon: null,
    status: "確認中",
    priority: "medium",
    due: null,
    tags: ["Operation"],
    location: null,
    assignees: [],
    source: null,
    sourceUrl: null,
    parentTaskIds: [],
    childTaskIds: [],
    prevTaskIds: [],
    nextTaskIds: [],
    createdTime: now,
    lastEditedTime: now,
    attachments: [],
  },
  {
    id: "mock-7",
    title: "【DEV】外付けHDD整理",
    icon: { type: "emoji", emoji: "💾" },
    status: "一時中断",
    priority: "low",
    due: null,
    tags: ["Operation"],
    location: null,
    assignees: [],
    source: null,
    sourceUrl: null,
    parentTaskIds: [],
    childTaskIds: [],
    prevTaskIds: [],
    nextTaskIds: [],
    createdTime: now,
    lastEditedTime: now,
    attachments: [],
  },
  {
    id: "mock-8",
    title: "【DEV】DNS設定変更（完了済みサンプル）",
    icon: null,
    status: "完了",
    priority: "high",
    due: "2026-04-10",
    tags: ["Network"],
    location: null,
    assignees: [],
    source: null,
    sourceUrl: null,
    parentTaskIds: [],
    childTaskIds: [],
    prevTaskIds: [],
    nextTaskIds: [],
    createdTime: now,
    lastEditedTime: now,
    attachments: [],
  },
  {
    id: "mock-9",
    title: "【DEV】画像付きサンプル（ambient agent 経由想定）",
    icon: { type: "emoji", emoji: "🖼️" },
    status: "進行中",
    priority: "medium",
    due: null,
    tags: ["Tech"],
    location: null,
    assignees: [],
    source: null,
    sourceUrl: null,
    parentTaskIds: [],
    childTaskIds: [],
    prevTaskIds: [],
    nextTaskIds: [],
    createdTime: now,
    lastEditedTime: now,
    attachments: [],
  },
  {
    id: "mock-10",
    title: "【DEV】タイトルしかないタスク",
    icon: null,
    status: "未着手",
    priority: null,
    due: null,
    tags: [],
    location: null,
    assignees: [],
    source: null,
    sourceUrl: null,
    parentTaskIds: [],
    childTaskIds: [],
    prevTaskIds: [],
    nextTaskIds: [],
    createdTime: now,
    lastEditedTime: now,
    attachments: [],
  },
]

// 完了/中止カラムのスクロールパフォーマンス検証用に大量ダミーを生成。
// dev モード (mock store) のみで使われる。
function generateBulkTasks(
  count: number,
  status: "完了" | "中止",
  prefix: string
): Task[] {
  const tags = ["Tech", "Operation", "Network", "Blog", "Finance"]
  const priorities: Array<"high" | "medium" | "low" | null> = ["high", "medium", "low", null]
  const result: Task[] = []
  for (let i = 1; i <= count; i++) {
    const idx = i - 1
    result.push({
      id: `mock-${prefix}-${String(i).padStart(3, "0")}`,
      title: `[BULK] ${status}タスク #${String(i).padStart(3, "0")}`,
      icon: idx % 3 === 0 ? { type: "emoji", emoji: "✅" } : null,
      status,
      priority: priorities[idx % priorities.length],
      due: idx % 4 === 0 ? "2026-04-15" : null,
      tags: idx % 5 === 0 ? [] : [tags[idx % tags.length]],
      location: null,
      assignees: [],
      source: null,
      sourceUrl: null,
      parentTaskIds: [],
      childTaskIds: [],
      prevTaskIds: [],
      nextTaskIds: [],
      createdTime: now,
      lastEditedTime: now,
      attachments: [],
    })
  }
  return result
}

INITIAL_TASKS.push(
  ...generateBulkTasks(100, "完了", "done"),
  ...generateBulkTasks(100, "中止", "cancel")
)

let store: Task[] = INITIAL_TASKS.map((t) => ({ ...t }))
let nextId = 100

const mockBlockStore = new Map<string, string>([
  ["mock-1", "## 作業メモ\n\n- ファームウェアバージョン確認\n- バックアップ取得後に適用"],
  ["mock-2", "## 構成\n\n- 導入\n- 本題\n- まとめ"],
  ["mock-9", "## 概要\n\nambient agent から画像付きで投げられた想定のサンプル。\n\n![参考スクリーンショット](https://picsum.photos/seed/tasks-1/600/400)\n\n## 補足\n\n複数枚も表示できる。\n\n![図解](https://picsum.photos/seed/tasks-2/600/300)\n\n- 編集して保存しても画像は保持される\n- 画像は ![alt](url) の markdown としてレンダリングされる"],
])

let mockCommentNextId = 2
const initialMockComments: [string, TaskComment[]][] = [
  ["mock-1", [
    { id: "c-1", text: "ファームウェア 3.2.1 を確認。公式サイトに最新版あり。", author: "自分", createdTime: "2026-04-24T10:00:00.000Z" },
  ]],
  ["mock-4", [
    { id: "c-2", text: "4月分の入力完了。残りは通信費の確認のみ。", author: "自分", createdTime: "2026-04-24T09:30:00.000Z" },
  ]],
]
const mockCommentStore = new Map(initialMockComments)
const mockConsultationStore = new Map<string, MuseConsultation>()

export function resetMockTasks() {
  store = INITIAL_TASKS.map((t) => ({ ...t }))
  nextId = 100
  mockCommentStore.clear()
  for (const [id, comments] of initialMockComments) mockCommentStore.set(id, comments)
  mockCommentNextId = 2
  mockConsultationStore.clear()
}

export function getMockTasks(statuses?: TaskStatus[]): Task[] {
  if (!statuses) return [...store]
  return store.filter((t) => t.status !== null && statuses.includes(t.status))
}

export function getMockTask(id: string): Task | undefined {
  return store.find((t) => t.id === id)
}

/** id のタスクが持つ relation 配列 field に targetId を追加する（片方向のリレーション同期）。 */
function linkMockRelation(id: string | undefined, targetId: string, field: "childTaskIds" | "prevTaskIds" | "nextTaskIds") {
  if (!id) return
  const t = store.find((t) => t.id === id)
  if (t && !t[field].includes(targetId)) {
    t[field] = [...t[field], targetId]
  }
}

export function createMockTask(input: CreateTaskInput): Task {
  const ts = new Date().toISOString()
  const task: Task = {
    id: `mock-${++nextId}`,
    title: input.title,
    icon: null,
    status: input.status ?? "未着手",
    priority: input.priority ?? null,
    due: input.due ?? null,
    tags: input.tags ?? [],
    location: input.location ?? null,
    assignees: [],
    source: input.source ?? null,
    sourceUrl: input.sourceUrl ?? null,
    parentTaskIds: input.parentTaskId ? [input.parentTaskId] : [],
    childTaskIds: [],
    prevTaskIds: input.prevTaskId ? [input.prevTaskId] : [],
    nextTaskIds: input.nextTaskId ? [input.nextTaskId] : [],
    createdTime: ts,
    lastEditedTime: ts,
    attachments: [],
  }
  store.push(task)
  // 双方向リレーション: 片方を設定したら相手側にも反映する。
  linkMockRelation(input.parentTaskId, task.id, "childTaskIds")
  linkMockRelation(input.prevTaskId, task.id, "nextTaskIds")
  linkMockRelation(input.nextTaskId, task.id, "prevTaskIds")
  if (input.body?.trim()) mockBlockStore.set(task.id, input.body)
  return task
}

export function getMockTaskBlocks(id: string): string {
  return mockBlockStore.get(id) ?? ""
}

export function updateMockTaskBlocks(id: string, content: string): void {
  mockBlockStore.set(id, content)
}

export function getMockTaskComments(id: string): TaskComment[] {
  return mockCommentStore.get(id) ?? []
}

export function addMockTaskComment(id: string, text: string, author = "自分"): TaskComment {
  const comment: TaskComment = {
    id: `c-${++mockCommentNextId}`,
    text,
    author,
    createdTime: new Date().toISOString(),
  }
  const existing = mockCommentStore.get(id) ?? []
  mockCommentStore.set(id, [...existing, comment])
  return comment
}

export function createMockConsultation(taskId: string, question: string): MuseConsultation {
  if (!getMockTask(taskId)) throw new Error(`Task not found: ${taskId}`)
  const consultation: MuseConsultation = {
    id: crypto.randomUUID(),
    taskId,
    question,
    status: "pending",
    answer: null,
    actionsTaken: null,
    createdTime: new Date().toISOString(),
    answeredTime: null,
  }
  mockConsultationStore.set(consultation.id, consultation)
  return consultation
}

export function getMockConsultation(id: string): MuseConsultation | null {
  return mockConsultationStore.get(id) ?? null
}

function byConsultationTime(a: MuseConsultation, b: MuseConsultation): number {
  return a.createdTime.localeCompare(b.createdTime)
}

export function listMockConsultationsForTask(taskId: string): MuseConsultation[] {
  return Array.from(mockConsultationStore.values())
    .filter((consultation) => consultation.taskId === taskId)
    .sort(byConsultationTime)
}

export function listMockPendingConsultations(): MuseConsultation[] {
  return Array.from(mockConsultationStore.values())
    .filter((consultation) => consultation.status === "pending")
    .sort(byConsultationTime)
}

export function answerMockConsultation(id: string, answer: string, actionsTaken?: string): MuseConsultation {
  const consultation = getMockConsultation(id)
  if (!consultation) throw new Error(`Consultation not found: ${id}`)
  const text = actionsTaken?.trim() ? `${answer}\n\n【実施した操作】\n${actionsTaken}` : answer
  const comment = addMockTaskComment(consultation.taskId, text, "ミウ")
  const updated: MuseConsultation = {
    ...consultation,
    status: "answered",
    answer,
    actionsTaken: actionsTaken ?? null,
    answeredTime: comment.createdTime,
  }
  mockConsultationStore.set(id, updated)
  return updated
}

const SEED_TAG_OPTIONS = ["Network", "Blog", "Operation", "Finance", "Tech", "買い物🛍️"]

export function getMockTagOptions(): string[] {
  const fromStore = store.flatMap((t) => t.tags)
  return Array.from(new Set([...SEED_TAG_OPTIONS, ...fromStore]))
}

// ---------- 添付ファイル (dev モック) ----------

/** dev 環境でアップロードされた添付ファイルをタスクごとに保持する */
const mockAttachmentStore = new Map<string, TaskAttachment[]>()

export function getMockTaskAttachments(taskId: string): TaskAttachment[] {
  return mockAttachmentStore.get(taskId) ?? []
}

export function addMockTaskAttachment(taskId: string, file: File): TaskAttachment[] {
  const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|avif)$/i
  const attachment: TaskAttachment = {
    name: file.name,
    // dev モックではオブジェクト URL の代わりに placeholder を使う
    url: `/api/file/mock/${taskId}/${(mockAttachmentStore.get(taskId) ?? []).length}`,
    isImage: IMAGE_EXT.test(file.name),
  }
  const existing = mockAttachmentStore.get(taskId) ?? []
  const updated = [...existing, attachment]
  mockAttachmentStore.set(taskId, updated)
  return updated
}

export function removeMockTaskAttachment(taskId: string, index: number): TaskAttachment[] {
  const existing = mockAttachmentStore.get(taskId) ?? []
  const updated = existing.filter((_, i) => i !== index)
  mockAttachmentStore.set(taskId, updated)
  return updated
}

export function updateMockTask(id: string, input: UpdateTaskInput): Task | null {
  const idx = store.findIndex((t) => t.id === id)
  if (idx === -1) return null
  const ts = new Date().toISOString()
  store[idx] = {
    ...store[idx],
    ...(input.title !== undefined && { title: input.title }),
    ...(input.status !== undefined && { status: input.status }),
    ...(input.priority !== undefined && { priority: input.priority }),
    ...(input.due !== undefined && { due: input.due }),
    ...(input.tags !== undefined && { tags: input.tags }),
    ...(input.location !== undefined && { location: input.location }),
    ...(input.source !== undefined && { source: input.source }),
    ...(input.sourceUrl !== undefined && { sourceUrl: input.sourceUrl }),
    lastEditedTime: ts,
  }
  // 双方向 relation の同期模倣: 旧親の childTaskIds から自分を抜き、新親に追加する。
  if (input.parentTaskIds !== undefined) {
    const prevParents = store[idx].parentTaskIds
    for (const pid of prevParents) {
      const p = store.find((t) => t.id === pid)
      if (p) p.childTaskIds = p.childTaskIds.filter((c) => c !== id)
    }
    store[idx] = {
      ...store[idx],
      parentTaskIds: input.parentTaskIds,
    }
    for (const pid of input.parentTaskIds) {
      const parent = store.find((t) => t.id === pid)
      if (parent && !parent.childTaskIds.includes(id)) {
        parent.childTaskIds = [...parent.childTaskIds, id]
      }
    }
  }
  return store[idx]
}
