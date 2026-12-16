"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireActor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/domain/validation";
const input = z.object({
  lead_id: z.uuid(),
  notice_key: z
    .string()
    .max(80)
    .regex(/^(A:[0-9]+|F:[0-9]+:[0-9a-f-]{36}:[0-9]+)$/),
});
export async function markRead(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireActor();
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Aviso inválido. Atualize a página." };
  const db = await createClient();
  const uncertain = {
    error: "Não foi possível confirmar a leitura. Atualize as notificações.",
  };
  try {
    const { error } = await db.rpc("mark_notification_read", {
      p_lead_id: parsed.data.lead_id,
      p_notice_key: parsed.data.notice_key,
    });
    if (error) {
      if (error.code === "PT409" || error.code === "42501") {
        revalidatePath("/notifications");
        return { error: "Aviso indisponível. Confira a lista atualizada." };
      }
      return uncertain;
    }
  } catch {
    return uncertain;
  }
  revalidatePath("/notifications");
  return { success: "Aviso lido." };
}
