import "server-only";
import { createClient } from "../supabase/server";

/** Session client: ADMIN RLS remains the authority for operational controls. */
export async function automationDetail(conversationId: string) {
  const db = await createClient();
  const [state, events, pending] = await Promise.all([
    db
      .from("whatsapp_conversation_automation")
      .select("*")
      .eq("conversation_id", conversationId)
      .maybeSingle(),
    db
      .from("whatsapp_automation_events")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("revision", { ascending: false })
      .limit(5),
    db
      .from("whatsapp_outbound_jobs")
      .select("id", { count: "exact", head: true })
      .eq("conversation_id", conversationId)
      .in("status", ["PROCESSING", "RECONCILIATION_REQUIRED"]),
  ]);
  if (state.error || events.error || pending.error)
    throw new Error("Falha ao carregar controle da automação.");
  return {
    state: state.data,
    events: events.data ?? [],
    pendingDispatch: (pending.count ?? 0) > 0,
  };
}
