import "server-only";
import { createClient } from "./supabase/server";

export async function unreadCount() {
  const db = await createClient();
  const { error, count } = await db
    .from("commercial_notifications")
    .select("lead_id", { head: true, count: "exact" })
    .is("read_at", null);
  if (error || count === null) throw Error("Falha ao contar notificações.");
  return count;
}
export async function notifications(page: number, unreadOnly: boolean) {
  const db = await createClient();
  let query = db
    .from("commercial_notifications")
    .select("*", { count: "exact" });
  if (unreadOnly) query = query.is("read_at", null);
  const { data, count, error } = await query
    .order("read_at", { ascending: false, nullsFirst: true })
    .order("overdue", { ascending: false })
    .order("event_at")
    .order("lead_id")
    .order("notice_key")
    .range((page - 1) * 25, page * 25 - 1);
  if (error || count === null) throw Error("Falha ao consultar notificações.");
  return { items: data, total: count };
}
