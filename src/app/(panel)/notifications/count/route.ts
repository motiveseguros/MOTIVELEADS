import { requireActor } from "@/lib/auth";
import { unreadCount } from "@/lib/notifications";

export async function GET() {
  await requireActor();
  const headers = { "Cache-Control": "private, no-store" };
  try {
    return Response.json({ count: await unreadCount() }, { headers });
  } catch {
    return Response.json({ count: null }, { status: 503, headers });
  }
}
