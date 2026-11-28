// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { POST } from "../route"

const { uploadTaskAttachment, auth, isDevMode } = vi.hoisted(() => ({
  uploadTaskAttachment: vi.fn(),
  auth: vi.fn(),
  isDevMode: vi.fn(),
}))
vi.mock("@/lib/store", () => ({ getTaskStore: async () => ({ uploadTaskAttachment }) }))
vi.mock("@/auth", () => ({ auth }))
vi.mock("@/lib/require-auth", () => ({ isDevMode }))

const taskId = "11111111-1111-4111-8111-111111111111"
function request(file?: File | string) {
  const body = new FormData()
  if (file !== undefined) body.append("file", file)
  return POST(new NextRequest(`http://localhost/api/tasks/${taskId}/attachments`, {
    method: "POST",
    body,
  }), { params: Promise.resolve({ taskId }) })
}
const photo = () => new File(["image"], "photo.jpg", { type: "image/jpeg" })

beforeEach(() => {
  vi.resetAllMocks()
  auth.mockResolvedValue({ user: { name: "test" } })
  isDevMode.mockReturnValue(false)
})
afterEach(() => { vi.restoreAllMocks() })

describe("添付ファイルのアップロード", () => {
  it("保存した添付一覧を200で返す", async () => {
    const attachments = [{ name: "photo.jpg", url: "/api/file/example/0" }]
    uploadTaskAttachment.mockResolvedValue(attachments)
    const res = await request(photo())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ attachments })
    expect(uploadTaskAttachment).toHaveBeenCalledWith(taskId, expect.any(File))
    const file = uploadTaskAttachment.mock.calls[0][1] as File
    expect(file.name).toBe("photo.jpg")
    expect(await file.text()).toBe("image")
  })

  it.each([undefined, "not a file"])("ファイルがない場合は400を返す (%s)", async (file) => {
    const res = await request(file)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: "ファイルが見つかりません" })
    expect(uploadTaskAttachment).not.toHaveBeenCalled()
  })

  it.each([null, {}])("未認証の場合は401を返す (%s)", async (session) => {
    auth.mockResolvedValue(session)
    const res = await request(photo())
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: "ログインが必要です" })
    expect(res.headers.get("location")).toBeNull()
    expect(uploadTaskAttachment).not.toHaveBeenCalled()
  })

  it("開発モードでは認証を省略する", async () => {
    isDevMode.mockReturnValue(true)
    uploadTaskAttachment.mockResolvedValue([])
    expect((await request(photo())).status).toBe(200)
    expect(auth).not.toHaveBeenCalled()
  })

  it.each([["ファイルサイズの上限は20MBです", 413], ["保存に失敗しました", 500]])("保存エラー %s を%dで返す", async (message, status) => {
    const error = new Error(message)
    uploadTaskAttachment.mockRejectedValue(error)
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const res = await request(photo())
    expect(res.status).toBe(status)
    expect(await res.json()).toEqual({ error: message })
    expect(log).toHaveBeenCalledWith("[api/tasks/attachments] failed:", error)
  })
})
