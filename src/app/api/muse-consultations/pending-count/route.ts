import { getTaskStore } from "@/lib/store"

export async function GET() {
  const consultations = await (await getTaskStore()).listPendingConsultations()
  return Response.json({ pending: consultations.length })
}
