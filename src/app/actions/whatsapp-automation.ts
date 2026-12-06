"use server";

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { result } from "@/lib/action-result";
import type { ActionState } from "@/domain/validation";

const schema = z.object({
  conversation_id: z.uuid(),
  mode: z.enum(["AUTOMATION", "HUMAN"]),
  expected_revision: z
    .string()
    .regex(/^(0|[1-9][0-9]*)$/)
    .transform(Number)
    .pipe(z.number().int().min(0).max(2147483646)),
});

export async function setConversationAutomation(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return { error: "Controle inválido. Atualize a página." };
  const db = await createClient();
  const { data, error } = await db.rpc("set_whatsapp_conversation_automation", {
    p_conversation_id: parsed.data.conversation_id,
    p_mode: parsed.data.mode,
    p_expected_revision: parsed.data.expected_revision,
  });
  if (error)
    return {
      error:
        error.code === "PT409" || error.code === "40001"
          ? "A automação foi alterada por outra operação. Atualize a página."
          : "Não foi possível alterar a automação. Verifique se a conversa está aberta, sem lead ou envio pendente para retomar.",
    };
  if (!data) return { error: "Não foi possível confirmar a alteração." };
  return result(
    null,
    data.mode === "HUMAN"
      ? "Automação pausada."
      : "Automação retomada. A próxima mensagem solicitará novamente a etapa atual.",
  );
}
