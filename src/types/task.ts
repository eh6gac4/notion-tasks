export type TaskStatus =
  | "バックログ"
  | "未着手"
  | "進行中"
  | "確認中"
  | "一時中断"
  | "完了"
  | "中止"
  | "対応不要"
  | "アーカイブ済み"

export type TaskPriority = "high" | "medium" | "low"

// タスクのアイコン。
// - emoji: ネイティブ絵文字 (string)
// - url: 画像 URL
export type TaskIcon =
  | { type: "emoji"; emoji: string }
  | { type: "url"; url: string }

export type Task = {
  id: string
  title: string
  icon: TaskIcon | null
  status: TaskStatus | null
  priority: TaskPriority | null
  due: string | null
  tags: string[]
  location: string | null
  assignees: string[]
  source: string | null
  sourceUrl: string | null
  parentTaskIds: string[]
  childTaskIds: string[]
  prevTaskIds: string[]
  nextTaskIds: string[]
  createdTime: string
  lastEditedTime: string
  attachments: TaskAttachment[]
}

export type CreateTaskInput = {
  title: string
  status?: TaskStatus
  priority?: TaskPriority | null
  due?: string | null
  tags?: string[]
  location?: string | null
  body?: string
  source?: string
  sourceUrl?: string
  parentTaskId?: string
  prevTaskId?: string
  nextTaskId?: string
}

export type UpdateTaskInput = {
  title?: string
  status?: TaskStatus
  priority?: TaskPriority | null
  due?: string | null
  tags?: string[]
  location?: string | null
  body?: string
  source?: string
  sourceUrl?: string
  parentTaskIds?: string[]
  prevTaskIds?: string[]
  nextTaskIds?: string[]
}

export type TaskAttachment = {
  /** ファイル名 */
  name: string
  /** 安定 proxy URL (/api/file/[pageId]/[index]) */
  url: string
  /** 拡張子から判定した画像フラグ */
  isImage: boolean
}

export type TaskComment = {
  id: string
  text: string
  author: string
  createdTime: string
}

export type MuseConsultation = {
  id: string
  taskId: string
  question: string
  status: "pending" | "answered"
  answer: string | null
  actionsTaken: string | null
  createdTime: string
  answeredTime: string | null
}

export type DueDateMode = "any" | "with" | "overdue" | "without"

export type AdvancedFilter = {
  tags: string[]
  dueDate: DueDateMode
  priorities: TaskPriority[]
}

export type SortKey = "default" | "due" | "priority"
export type SortDirection = "asc" | "desc"
export type SortConfig = { key: SortKey; direction: SortDirection }
