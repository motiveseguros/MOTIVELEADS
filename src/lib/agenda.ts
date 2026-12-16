import "server-only";
import { createClient } from "./supabase/server";
import type { Bucket } from "@/domain/agenda";
export async function pendingReturn(leadId: string) {
  const db = await createClient();
  const { data, error } = await db
    .from("followup_agenda")
    .select("*")
    .eq("lead_id", leadId)
    .maybeSingle();
  if (error) throw Error("Falha ao consultar o próximo retorno.");
  return data;
}
export async function appointments(page: number, bucket?: Bucket) {
  const db = await createClient();
  let query = db
    .from("followup_agenda")
    .select("*", { count: "exact" })
    .order("due_at")
    .order("id");
  if (bucket) query = query.eq("bucket", bucket);
  const { data, error, count } = await query.range(
    (page - 1) * 25,
    page * 25 - 1,
  );
  if (error) throw Error("Falha ao carregar a agenda.");
  return { items: data, total: count ?? 0 };
}
export async function reminderCounts() {
  const db = await createClient();
  async function count(bucket: Bucket) {
    const response = await db
      .from("followup_agenda")
      .select("id", { count: "exact", head: true })
      .eq("bucket", bucket);
    if (response.error) throw Error("Falha ao carregar os lembretes.");
    return response.count ?? 0;
  }
  const [OVERDUE, TODAY, UPCOMING] = await Promise.all([
    count("OVERDUE"),
    count("TODAY"),
    count("UPCOMING"),
  ]);
  return { OVERDUE, TODAY, UPCOMING };
}
