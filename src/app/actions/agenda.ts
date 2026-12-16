"use server";
import { requireActor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { result } from "@/lib/action-result";
import { activitySchema } from "@/domain/agenda";
import { eventLabels } from "@/domain/types";
import type { ActionState } from "@/domain/validation";
import { randomUUID } from "node:crypto";
export async function recordActivity(
  previous: ActionState,
  form: FormData,
): Promise<ActionState> {
  const state = await saveActivity(form);
  return {
    ...state,
    nextRequestId: state.success ? randomUUID() : previous.nextRequestId,
  };
}
async function saveActivity(form: FormData): Promise<ActionState> {
  await requireActor();
  const parsed = activitySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return {
      error:
        "Confira o registro, a data e o horário. O texto deve ter de 1 a 500 caracteres.",
    };
  const d = parsed.data;
  const db = await createClient();
  const uncertain = {
    error:
      "Não foi possível confirmar. Confira a agenda e o histórico antes de repetir.",
  };
  try {
    const { error } = await db.rpc("record_lead_activity", {
      p_lead_id: d.lead_id,
      p_action: d.action,
      p_request_id: d.request_id,
      p_note: d.note,
      p_due_local: "due_local" in d ? d.due_local : null,
      p_followup_id: "followup_id" in d ? d.followup_id : null,
      p_expected_revision:
        "expected_revision" in d ? d.expected_revision : null,
    });
    if (error?.code === "PT409")
      return {
        error:
          "O retorno ou registro já mudou. Atualize a ficha antes de continuar.",
      };
    if (error?.code === "42501")
      return { error: "Acesso indisponível. Confira a atribuição do lead." };
    if (error?.code === "P0001") return result(error);
    if (error) return uncertain;
  } catch {
    return uncertain;
  }
  return result(null, eventLabels[d.action] + ".");
}
