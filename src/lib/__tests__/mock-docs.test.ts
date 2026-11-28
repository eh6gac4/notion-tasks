// @vitest-environment node
import { describe, expect, it } from "vitest"
import { createMockDocStore } from "@/lib/mock-docs"

describe("mock DocStore", () => {
  it("starts with a sample and creates, retrieves and partially updates documents", async () => {
    const store = createMockDocStore()
    expect(await store.listDocs()).not.toHaveLength(0)
    expect(await store.getDoc("missing")).toBeNull()

    const parent = await store.createDoc({ title: "Parent" })
    const doc = await store.createDoc({ title: "Child", body: "Markdown", tags: ["work", "work"], parentId: parent.id })
    expect(await store.getDoc(doc.id)).toMatchObject({ title: "Child", body: "Markdown", tags: ["work"], parentId: parent.id, archived: false })
    expect(await store.updateDoc(doc.id, { title: "Updated", parentId: null })).toMatchObject({
      title: "Updated", body: "Markdown", tags: ["work"], parentId: null, createdTime: doc.createdTime,
    })
  })

  it("searches title and body with an optional exact tag filter", async () => {
    const store = createMockDocStore()
    const inTitle = await store.createDoc({ title: "Needle", tags: ["guide"] })
    const inBody = await store.createDoc({ title: "Other", body: "A needle.", tags: ["draft"] })
    expect(await store.listDocs({ query: " NEEDLE " })).toEqual(expect.arrayContaining([inTitle, inBody]))
    expect(await store.listDocs({ query: "needle", tag: "draft" })).toEqual([inBody])
    expect(await store.listDocs({ query: "absent", tag: "guide" })).toEqual([])
    expect(await store.getTagOptions()).toContain("guide")
  })

  it("archives without deleting and excludes archived documents from default lists", async () => {
    const store = createMockDocStore()
    const doc = await store.createDoc({ title: "Archive me", tags: ["archive"], taskIds: ["mock-2"] })
    const archived = await store.archiveDoc(doc.id)
    expect(archived.archived).toBe(true)
    expect(await store.getDoc(doc.id)).toEqual(archived)
    expect(await store.listDocs({ query: doc.title })).toEqual([])
    expect(await store.listDocs({ tag: "archive", includeArchived: true })).toEqual([archived])
    expect(await store.getDocsForTask("mock-2")).toEqual([])
    expect(await store.getTagOptions()).not.toContain("archive")
  })

  it("adds links without overwriting other links and supports unlinking", async () => {
    const store = createMockDocStore()
    const doc = await store.createDoc({ title: "Links", taskIds: ["mock-2"] })
    expect(await store.getDocsForTask("mock-2")).toEqual([doc])
    await store.updateDoc(doc.id, {}, { linkTaskId: "mock-3" })
    const linked = await store.updateDoc(doc.id, {}, { linkTaskId: "mock-3" })
    expect(linked.taskIds).toEqual(["mock-2", "mock-3"])
    expect(await store.getDocsForTask("mock-3")).toEqual([linked])
    await expect(store.updateDoc(doc.id, { title: "Changed" }, { linkTaskId: "missing" })).rejects.toThrow()
    expect(await store.getDoc(doc.id)).toEqual(linked)
    await store.updateDoc(doc.id, { taskIds: ["mock-3"] })
    expect(await store.getDocsForTask("mock-2")).toEqual([])
  })
})
