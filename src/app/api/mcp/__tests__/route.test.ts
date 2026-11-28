// @vitest-environment node
import { randomBytes } from "node:crypto"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server"
import { readFileSync } from "node:fs"
import { POST, GET } from "../route"
import { resetMockTasks } from "@/lib/mock-tasks"
import { getTaskStore } from "@/lib/store"
import { createFakeD1 } from "@/lib/store/__tests__/fakeD1"

const { isDevMode, getContext } = vi.hoisted(() => ({ isDevMode: vi.fn(), getContext: vi.fn() }))
vi.mock("@/lib/require-auth", () => ({ isDevMode }))
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: getContext }))
let token: string

beforeEach(() => {
  token = randomBytes(32).toString("hex")
  vi.stubEnv("MCP_TOKEN", token)
  isDevMode.mockReturnValue(true)
  resetMockTasks()
})
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks() })

function request(body: unknown, authorization: string | null = `Bearer ${token}`) {
  const headers: Record<string, string> = { "Content-Type": "application/json" }
  if (authorization !== null) headers.Authorization = authorization
  return new Request("https://example.com/api/mcp", { method: "POST", headers, body: JSON.stringify(body) })
}
async function rpc(method: string, params?: unknown) {
  return (await POST(request({ jsonrpc: "2.0", id: 1, method, params }))).json()
}
async function call(name: string, args: Record<string, unknown> = {}) {
  const response = await rpc("tools/call", { name, arguments: args })
  expect(response.result.isError).toBe(false)
  return JSON.parse(response.result.content[0].text)
}

describe("MCP route", () => {
  it("requires a Bearer token and fails closed when unconfigured", async () => {
    const body = { jsonrpc: "2.0", id: 1, method: "ping" }
    expect((await POST(request(body, null))).status).toBe(401)
    expect((await POST(request(body, `Bearer ${randomBytes(16).toString("hex")}`))).status).toBe(401)
    expect((await POST(request(body, `Basic ${token}`))).status).toBe(401)
    vi.stubEnv("MCP_TOKEN", "")
    expect((await POST(request(body))).status).toBe(503)
  })

  it("initializes statelessly and responds with JSON", async () => {
    const response = await POST(request({ jsonrpc: "2.0", id: "init", method: "initialize" }))
    expect(response.headers.get("content-type")).toContain("application/json")
    expect(response.headers.has("mcp-session-id")).toBe(false)
    expect(await response.json()).toEqual({ jsonrpc: "2.0", id: "init", result: {
      protocolVersion: "2025-03-26", capabilities: { tools: {} },
      serverInfo: { name: "notion-tasks-mcp", version: "1.0.0" },
    } })
    expect((await rpc("ping")).result).toEqual({})
  })

  it("lists the five tools and snake_case schemas", async () => {
    const { result } = await rpc("tools/list")
    expect(result.tools.map((tool: { name: string }) => tool.name)).toEqual([
      "list_tasks", "get_task", "create_task", "update_task", "complete_task",
    ])
    expect(result.tools[2].inputSchema.required).toEqual(["title"])
    expect(result.tools[2].inputSchema.properties).toHaveProperty("due_date")
    expect(result.tools[2].inputSchema.properties.status.enum).toContain("アーカイブ済み")
  })

  it.each(["memory", "D1"])("creates, lists, updates and completes tasks through %s", async (backend) => {
    if (backend === "D1") {
      isDevMode.mockReturnValue(false)
      getContext.mockReturnValue({ env: { DB: createFakeD1() } })
    }
    const task = await call("create_task", { title: "  MCP task  ", description: "unique-body", due_date: "2026-12-01" })
    expect(task).toMatchObject({ title: "MCP task", description: "unique-body", due_date: "2026-12-01", status: "未着手" })
    expect(await call("get_task", { id: task.id })).toEqual(task)
    expect(await call("list_tasks", { query: "UNIQUE-BODY", limit: 1 })).toEqual([task])
    const updated = await call("update_task", { id: task.id, description: "changed", status: "バックログ" })
    expect(updated).toMatchObject({ title: task.title, due_date: task.due_date, description: "changed", status: "バックログ" })
    expect(await call("list_tasks", { status: "バックログ", query: "MCP task" })).toEqual([updated])
    const completed = await call("complete_task", { id: task.id })
    expect(completed.status).toBe("完了")
    expect(await call("list_tasks", { query: "MCP task" })).toEqual([])
    expect(await call("list_tasks", { status: "完了", query: "MCP task" })).toEqual([completed])
  })

  it("includes null status in D1 without changing default store filtering", async () => {
    isDevMode.mockReturnValue(false)
    getContext.mockReturnValue({ env: { DB: createFakeD1() } })
    const store = await getTaskStore()
    const task = await store.createTask({ title: "unset status" })
    expect(task.status).toBeNull()
    expect(await store.getTasks()).toEqual([])
    expect(await call("list_tasks")).toEqual([expect.objectContaining({ id: task.id, status: null })])
  })

  it("acknowledges notifications without executing tools", async () => {
    const response = await POST(request({ jsonrpc: "2.0", method: "tools/call", params: { name: "create_task", arguments: { title: "notification task" } } }))
    expect(response.status).toBe(202)
    expect(await response.text()).toBe("")
    expect(await call("list_tasks", { query: "notification task" })).toEqual([])
  })

  it.each([
    ["create_task", { title: "  " }],
    ["create_task", { title: "x", status: "done" }],
    ["create_task", { title: "x", due_date: "2026-02-30" }],
    ["update_task", { id: "missing", title: "x" }],
    ["get_task", { id: "missing" }],
    ["list_tasks", { limit: 0 }],
    ["list_tasks", { query: 1 }],
    ["unknown_tool", {}],
  ])("returns tool errors for %s %j", async (name, args) => {
    const { result } = await rpc("tools/call", { name, arguments: args })
    expect(result.isError).toBe(true)
    expect(result.content[0]).toMatchObject({ type: "text", text: expect.any(String) })
  })

  it("rejects malformed requests, batches and unknown methods", async () => {
    expect((await POST(request([]))).status).toBe(400)
    expect((await POST(request({ jsonrpc: "1.0", id: 1, method: "ping" }))).status).toBe(400)
    const malformed = request({})
    const response = await POST(new Request(malformed, { body: "{" }))
    expect((await response.json()).error.code).toBe(-32700)
    expect((await rpc("unknown")).error.code).toBe(-32601)
    expect((await rpc("tools/call", {})).error.code).toBe(-32602)
  })

  it("rejects foreign origins and does not offer SSE", async () => {
    const req = request({ jsonrpc: "2.0", id: 1, method: "ping" })
    req.headers.set("Origin", "https://other.example")
    expect((await POST(req)).status).toBe(403)
    expect(GET(new Request("https://example.com/api/mcp", { headers: { Authorization: `Bearer ${token}` } })).status).toBe(405)
  })

  it("excludes only the MCP endpoint from session middleware", () => {
    const source = readFileSync("middleware.ts", "utf8")
    const matcher = JSON.parse(source.match(/matcher: (\[.*\]),/)![1])
    for (const url of ["/api/mcp", "/api/mcp/"]) {
      expect(unstable_doesMiddlewareMatch({ config: { matcher }, nextConfig: {}, url })).toBe(false)
    }
    for (const url of ["/", "/api/mcp-other", "/api/mcp/private", "/api/passkeys"]) {
      expect(unstable_doesMiddlewareMatch({ config: { matcher }, nextConfig: {}, url })).toBe(true)
    }
  })
})
