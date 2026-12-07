import type { CreateDocInput, Doc, UpdateDocInput } from "@/types/doc"
import type {
  CreateTaskInput,
  MuseConsultation,
  Task,
  TaskAttachment,
  TaskComment,
  TaskStatus,
  UpdateTaskInput,
} from "@/types/task"
import type {
  CreateRecurringTaskInput,
  RecurringTask,
  UpdateRecurringTaskInput,
} from "@/types/recurring"

/** タスクの永続化層。D1 と開発用インメモリで共通の操作を定義する。 */
export interface TaskStore {
  getTasks(options?: { statuses?: TaskStatus[]; includeNullStatus?: boolean }): Promise<Task[]>
  getTask(id: string): Promise<Task | null>
  createTask(input: CreateTaskInput): Promise<Task>
  updateTask(id: string, input: UpdateTaskInput): Promise<Task>

  /** multi_select / select の選択肢一覧(フィルタ UI 用) */
  getTagOptions(): Promise<string[]>
  getLocationOptions(): Promise<string[]>

  /** タスク本文(Markdown)。 */
  getTaskBlocks(id: string): Promise<string>
  updateTaskBlocks(id: string, markdown: string): Promise<void>

  getTaskComments(id: string): Promise<TaskComment[]>
  createTaskComment(id: string, text: string, author?: string): Promise<TaskComment>

  createConsultation(taskId: string, question: string): Promise<MuseConsultation>
  getConsultation(id: string): Promise<MuseConsultation | null>
  listConsultationsForTask(taskId: string): Promise<MuseConsultation[]>
  listPendingConsultations(): Promise<MuseConsultation[]>
  answerConsultation(id: string, answer: string, actionsTaken?: string): Promise<MuseConsultation>

  /** 添付ファイル。戻り値は更新後の全件。 */
  uploadTaskAttachment(taskId: string, file: File): Promise<TaskAttachment[]>
  removeTaskAttachment(taskId: string, index: number): Promise<TaskAttachment[]>
}

export type GenerateResult = {
  /** 実際に作成したタスク数 */
  created: number
  /** ルールごとの内訳。ログと手動実行時の確認用 */
  perRule: Array<{ ruleId: string; title: string; dates: string[] }>
}

/**
 * 定期タスク(繰り返しルール)の永続化層インターフェース。
 *
 * 実装:
 * - `recurring-d1.ts`     : Cloudflare D1 (本番)
 * - `../mock-recurring.ts`: dev / e2e 用のインメモリ
 *
 * 発生日の計算と生成ポリシーは `src/lib/recurring-plan.ts` を両実装が共有する。
 */
export interface RecurringStore {
  listRules(): Promise<RecurringTask[]>
  getRule(id: string): Promise<RecurringTask | null>
  createRule(input: CreateRecurringTaskInput): Promise<RecurringTask>
  updateRule(id: string, input: UpdateRecurringTaskInput): Promise<RecurringTask>
  /** ルールだけを消す。生成済みのタスクは残す。 */
  deleteRule(id: string): Promise<void>
  /** 未生成の回をタスク化する。冪等。 */
  generateDueTasks(today: string): Promise<GenerateResult>
}

/** 添付ファイルの実体を返せる store(proxy route `/api/file/[pageId]/[index]` 用) */
export interface AttachmentReadableStore {
  readAttachment(
    taskId: string,
    index: number,
  ): Promise<{ data: ArrayBuffer; contentType: string; name: string } | null>
}

export type ListDocsOptions = { query?: string; tag?: string; includeArchived?: boolean }

export interface DocStore {
  listDocs(options?: ListDocsOptions): Promise<Doc[]>
  getDoc(id: string): Promise<Doc | null>
  createDoc(input: CreateDocInput): Promise<Doc>
  updateDoc(id: string, input: UpdateDocInput, options?: { linkTaskId?: string }): Promise<Doc>
  archiveDoc(id: string): Promise<Doc>
  getDocsForTask(taskId: string): Promise<Doc[]>
  getTagOptions(): Promise<string[]>
}
