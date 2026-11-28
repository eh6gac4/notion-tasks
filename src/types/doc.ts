export type Doc = {
  id: string
  title: string
  body: string
  tags: string[]
  taskIds: string[]
  parentId: string | null
  archived: boolean
  createdTime: string
  lastEditedTime: string
}

export type CreateDocInput = {
  title: string
  body?: string
  tags?: string[]
  taskIds?: string[]
  parentId?: string | null
}

export type UpdateDocInput = Partial<CreateDocInput>
