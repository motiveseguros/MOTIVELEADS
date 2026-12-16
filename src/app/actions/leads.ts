"use server";
import { redirect } from "next/navigation";
import { requireActor, requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  manualLeadSchema,
  editLeadSchema,
  assignmentSchema,
  transitionSchema,
  type ActionState,
} from "@/domain/validation";
import { result } from "@/lib/action-result";
export async function createLead(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const p = manualLeadSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  const db = await createClient();
  const uncertain = {
    error:
      "Não foi possível confirmar o cadastro. Reenvie os mesmos dados neste formulário ou consulte a lista de leads.",
  };
  let leadId: string;
  try {
    const { data, error } = await db.rpc("create_lead_once", {
      p_request_id: d.request_id,
      p_name: d.name,
      p_phone: d.phone,
      p_email: d.email,
      p_city: d.city,
      p_state: d.state,
      p_product_id: d.product_id,
      p_notes: d.notes,
    });
    if (error?.code === "PT409")
      return {
        error:
          "Este cadastro já foi concluído com outros dados. Confira a lista de leads antes de iniciar outra oportunidade.",
      };
    if (error?.code) return result(error);
    if (error || !data) return uncertain;
    leadId = data;
  } catch {
    return uncertain;
  }
  result(null);
  redirect("/leads/" + leadId);
}
export async function editLead(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const parsed = editLeadSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return {
      error: "Confira os campos da ficha, incluindo telefone, e-mail e UF.",
    };
  const d = parsed.data;
  const db = await createClient();
  const uncertain = {
    error:
      "Não foi possível confirmar a alteração. Reabra a ficha e confira os dados antes de tentar novamente.",
  };
  try {
    const { data, error } = await db.rpc("edit_lead", {
      p_lead_id: d.lead_id,
      p_expected_revision: d.expected_revision,
      p_name: d.name,
      p_phone: d.phone,
      p_email: d.email,
      p_city: d.city,
      p_state: d.state,
      p_product_id: d.product_id,
      p_notes: d.notes,
    });
    if (error?.code === "PT409")
      return {
        error:
          "Esta ficha mudou desde que você a abriu. Nenhuma edição foi salva. Volte ao lead e confira a versão atual antes de editar novamente.",
      };
    if (error?.code === "23514")
      return { error: "Confira o formato e o tamanho dos campos." };
    if (error?.code) return result(error);
    if (error || data === null) return uncertain;
    if (!data) return { error: "Nenhuma alteração para salvar." };
  } catch {
    return uncertain;
  }
  result(null);
  redirect("/leads/" + d.lead_id);
}
export async function assignLead(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const p = assignmentSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Selecione um funcionário compatível." };
  const db = await createClient();
  return result(
    (
      await db.rpc("assign_lead", {
        p_lead_id: p.data.lead_id,
        p_employee_id: p.data.employee_id,
        p_expected_employee_id: p.data.expected_employee_id || null,
      })
    ).error,
    "Responsável atualizado e histórico registrado.",
  );
}
export async function transitionLead(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireActor();
  const p = transitionSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Status inválido." };
  const db = await createClient();
  return result(
    (
      await db.rpc("transition_lead", {
        p_lead_id: p.data.lead_id,
        p_status: p.data.status,
        p_expected_status: p.data.expected_status,
      })
    ).error,
    "Status atualizado e histórico registrado.",
  );
}
