import { type NextRequest } from "next/server"
import { auth } from "@/auth"
import { isDevMode } from "@/lib/require-auth"
import { getTaskStore } from "@/lib/store"

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ taskId: string }> },
) {
  try {
    if (!isDevMode()) {
      const session = await auth()
      if (!session?.user) {
        return Response.json({ error: "ログインが必要です" }, { status: 401 })
      }
    }

    const { taskId } = await params
    const formData = await req.formData()
    const file = formData.get("file")
    if (!(file instanceof File)) {
      return Response.json({ error: "ファイルが見つかりません" }, { status: 400 })
    }

    const attachments = await (await getTaskStore()).uploadTaskAttachment(taskId, file)
    // updateTag は Server Action 専用のため、ここでは呼ばない。
    return Response.json({ attachments })
  } catch (e) {
    console.error("[api/tasks/attachments] failed:", e)
    const error = e instanceof Error ? e.message : String(e)
    return Response.json({ error }, { status: error.includes("上限") ? 413 : 500 })
  }
}
