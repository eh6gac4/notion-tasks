"use server"

import { revalidatePath } from "next/cache"
import { STATUS_OPTIONS } from "@/constants/styles"
import { requireAuth } from "@/lib/require-auth"
import { getDocStore, getTaskStore } from "@/lib/store"
import type { CreateDocInput, UpdateDocInput } from "@/types/doc"

function revalidateDoc(id: string) {
  revalidatePath("/docs")
  revalidatePath(`/docs/${id}`)
}

export async function createDocAction(input: CreateDocInput) {
  await requireAuth()
  const doc = await (await getDocStore()).createDoc(input)
  revalidateDoc(doc.id)
  return doc
}

export async function updateDocAction(id: string, input: UpdateDocInput) {
  await requireAuth()
  const doc = await (await getDocStore()).updateDoc(id, input)
  revalidateDoc(doc.id)
  return doc
}

export async function archiveDocAction(id: string) {
  await requireAuth()
  await (await getDocStore()).archiveDoc(id)
  revalidateDoc(id)
}

export async function getDocsForTaskAction(taskId: string) {
  await requireAuth()
  return (await (await getDocStore()).getDocsForTask(taskId)).map(({ id, title }) => ({ id, title }))
}

export async function findDocsToLinkAction(taskId: string, query: string) {
  await requireAuth()
  return (await (await getDocStore()).listDocs({ query }))
    .filter(({ taskIds }) => !taskIds.includes(taskId))
    .slice(0, 50)
    .map(({ id, title }) => ({ id, title }))
}

export async function linkDocToTaskAction(id: string, taskId: string) {
  await requireAuth()
  const doc = await (await getDocStore()).updateDoc(id, {}, { linkTaskId: taskId })
  revalidateDoc(id)
  return { id: doc.id, title: doc.title }
}

export async function listDocTaskOptionsAction() {
  await requireAuth()
  return (await getTaskStore()).getTasks({ statuses: [...STATUS_OPTIONS, "アーカイブ済み"], includeNullStatus: true })
}
