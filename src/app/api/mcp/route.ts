import { createHash, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { STATUS_STYLES } from "@/constants/styles"
import { getTaskStore, type TaskStore } from "@/lib/store"
import type { Task, TaskStatus, UpdateTaskInput } from "@/types/task"

const statuses = Object.keys(STATUS_STYLES) as TaskStatus[]
const fields = {
  title: { type: "string", minLength: 1 },
  description: { type: "string", description: "Task body in Markdown" },
  due_date: { type: "string", format: "date", description: "YYYY-MM-DD" },
  status: { type: "string", enum: statuses },
}
const idField = { type: "string", minLength: 1 }
const schema = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object", properties, required, additionalProperties: false,
})
const toolDefinitions = [
  {
    name: "list_tasks",
    description: "List tasks in app store order (priority, due date, creation time in D1). Defaults to all statuses except 完了, including unset status. Query searches title and description.",
    inputSchema: schema({ status: fields.status, query: { type: "string" }, limit: { type: "integer", minimum: 1 } }),
  },
  { name: "get_task", description: "Get a task and its Markdown description.", inputSchema: schema({ id: idField }, ["id"]) },
  { name: "create_task", description: "Create a task. Default status is 未着手.", inputSchema: schema(fields, ["title"]) },
  { name: "update_task", description: "Update only the supplied task fields.", inputSchema: schema({ id: idField, ...fields }, ["id"]) },
  { name: "complete_task", description: "Set task status to 完了.", inputSchema: schema({ id: idField }, ["id"]) },
]

class ToolError extends Error {}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

function authorize(request: Request) {
  // Match the existing server auth configuration; Workers exposes secrets via process.env.
  const token = process.env.MCP_TOKEN
  if (!token) return NextResponse.json({ error: "MCP is not configured" }, { status: 503 })
  const supplied = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]
  // Hash first so timingSafeEqual always compares equal-length buffers.
  const digest = (value: string) => createHash("sha256").update(value).digest()
  const matches = timingSafeEqual(digest(supplied ?? ""), digest(token))
  if (!supplied || !matches) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } })
  }
  const origin = request.headers.get("origin")
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 })
  }
}

async function serializeTask(store: TaskStore, task: Task) {
  const { due, ...rest } = task
  return { ...rest, due_date: due, description: await store.getTaskBlocks(task.id) }
}

function validateArguments(name: string, args: unknown): Record<string, unknown> {
  const definition = toolDefinitions.find((tool) => tool.name === name)
  if (!definition) throw new ToolError("Unknown tool")
  if (!isObject(args)) throw new ToolError("arguments must be an object")
  for (const key of Object.keys(args)) {
    if (!Object.hasOwn(definition.inputSchema.properties, key)) throw new ToolError(`Unknown argument: ${key}`)
    if (key === "limit") {
      if (!Number.isSafeInteger(args[key]) || (args[key] as number) < 1) throw new ToolError("limit must be a positive integer")
    } else if (typeof args[key] !== "string") {
      throw new ToolError(`${key} must be a string`)
    }
  }
  for (const key of definition.inputSchema.required) {
    if (typeof args[key] !== "string" || !args[key].trim()) throw new ToolError(`${key} is required`)
  }
  if (typeof args.title === "string" && !args.title.trim()) throw new ToolError("title must not be empty")
  if (args.status !== undefined && !statuses.includes(args.status as TaskStatus)) throw new ToolError("Invalid status")
  if (typeof args.due_date === "string") {
    const date = new Date(`${args.due_date}T00:00:00.000Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.due_date) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== args.due_date) {
      throw new ToolError("due_date must be a valid YYYY-MM-DD date")
    }
  }
  return args
}

async function callTool(name: string, rawArgs: unknown) {
  const args = validateArguments(name, rawArgs)
  const store = await getTaskStore()
  if (name === "list_tasks") {
    const tasks = await store.getTasks({
      statuses: args.status ? [args.status as TaskStatus] : statuses.filter((status) => status !== "完了"),
      includeNullStatus: args.status === undefined,
    })
    const query = (args.query as string | undefined)?.toLocaleLowerCase()
    const result = []
    for (const task of tasks) {
      const item = await serializeTask(store, task)
      if (query && !`${item.title}\n${item.description}`.toLocaleLowerCase().includes(query)) continue
      result.push(item)
      if (args.limit !== undefined && result.length >= (args.limit as number)) break
    }
    return result
  }
  const input: UpdateTaskInput = {}
  if (typeof args.title === "string") input.title = args.title.trim()
  if (typeof args.description === "string") input.body = args.description
  if (typeof args.due_date === "string") input.due = args.due_date
  if (args.status !== undefined) input.status = args.status as TaskStatus
  if (name === "create_task") {
    const task = await store.createTask({ ...input, title: input.title!, status: input.status ?? "未着手" })
    return serializeTask(store, task)
  }
  const id = args.id as string
  const existing = await store.getTask(id)
  if (!existing) throw new ToolError("Task not found")
  if (name === "get_task") return serializeTask(store, existing)
  // The UI edits Markdown through updateTaskBlocks; the dev store also uses this path.
  const { body: markdown, ...properties } = input
  const task = await store.updateTask(id, name === "complete_task" ? { status: "完了" } : properties)
  if (markdown !== undefined) await store.updateTaskBlocks(id, markdown)
  return serializeTask(store, (await store.getTask(id)) ?? task)
}

function rpcError(id: unknown, code: number, message: string, status = 200) {
  return NextResponse.json({ jsonrpc: "2.0", id, error: { code, message } }, { status })
}

export async function POST(request: Request) {
  const denied = authorize(request)
  if (denied) return denied
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return rpcError(null, -32700, "Parse error", 400)
  }
  if (!isObject(body) || body.jsonrpc !== "2.0" || typeof body.method !== "string" ||
      (Object.hasOwn(body, "id") && typeof body.id !== "string" && typeof body.id !== "number")) {
    return rpcError(null, -32600, "Invalid Request", 400)
  }
  // Notifications never execute tools and never produce JSON-RPC responses.
  if (!Object.hasOwn(body, "id")) return new Response(null, { status: 202 })
  if (body.params !== undefined && !isObject(body.params)) return rpcError(body.id, -32602, "Invalid params")
  let result: unknown
  switch (body.method) {
    case "initialize":
      result = { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "notion-tasks-mcp", version: "1.0.0" } }
      break
    case "ping":
      result = {}
      break
    case "tools/list":
      result = { tools: toolDefinitions }
      break
    case "tools/call": {
      const params = body.params as Record<string, unknown> | undefined
      if (typeof params?.name !== "string") return rpcError(body.id, -32602, "Tool name is required")
      try {
        result = { content: [{ type: "text", text: JSON.stringify(await callTool(params.name, params.arguments === undefined ? {} : params.arguments)) }], isError: false }
      } catch (error) {
        // Validation errors are useful to clients; never expose database/binding errors or secrets.
        const message = error instanceof ToolError
          ? error.message : "Task operation failed"
        result = { content: [{ type: "text", text: message }], isError: true }
      }
      break
    }
    default:
      return rpcError(body.id, -32601, "Method not found")
  }
  return NextResponse.json({ jsonrpc: "2.0", id: body.id, result })
}

export function GET(request: Request) {
  return authorize(request) ?? NextResponse.json({ error: "Method not allowed" }, { status: 405, headers: { Allow: "POST" } })
}
