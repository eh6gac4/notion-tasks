// @vitest-environment node
import { expect, it, vi } from "vitest"
import { GET } from "./route"

const { listPendingConsultations } = vi.hoisted(() => ({ listPendingConsultations: vi.fn() }))
vi.mock("@/lib/store", () => ({ getTaskStore: async () => ({ listPendingConsultations }) }))

it.each([0, 2])("returns only the public pending count (%i)", async (pending) => {
  listPendingConsultations.mockResolvedValue(Array.from({ length: pending }, () => ({ question: "Private question" })))
  const response = await GET()

  expect(response.status).toBe(200)
  expect(response.headers.get("content-type")).toContain("application/json")
  expect(await response.json()).toEqual({ pending })
})
