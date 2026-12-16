"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { result } from "@/lib/action-result";
import {
  clientSchema,
  linkClientSchema,
  type ActionState,
} from "@/domain/validation";

const uncertain = {
  error:
    "Não foi possível confirmar a operação. Confira a ficha antes de repetir.",
};
const stale = {
  error:
    "A ficha ou o vínculo mudou. Atualize a página e confira os dados antes de continuar.",
};

export async function saveClient(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const parsed = clientSchema.safeParse({
    ...Object.fromEntries(form),
    confirm_shared: form.get("confirm_shared") === "on",
  });
  if (!parsed.success)
    return { error: "Confira nome, telefone, e-mail e UF antes de salvar." };
  const d = parsed.data;
  const db = await createClient();
  let clientId: string;
  try {
    const { data, error } = await db.rpc("save_client", {
      p_request_id: d.request_id,
      p_client_id: d.client_id ?? null,
      p_expected_revision: d.expected_revision ?? null,
      p_name: d.name,
      p_phone: d.phone,
      p_email: d.email,
      p_city: d.city,
      p_state: d.state,
      p_confirm_shared: d.confirm_shared,
    });
    if (error?.code === "PT409") return stale;
    if (error?.code === "P0001") return result(error);
    if (error || !data) return uncertain;
    clientId = data;
  } catch {
    return uncertain;
  }
  result(null);
  redirect("/clients/" + clientId + (d.lead_id ? "?lead=" + d.lead_id : ""));
}

export async function linkClient(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const parsed = linkClientSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return { error: "Confira as fichas e confirme a operação." };
  const d = parsed.data;
  const db = await createClient();
  try {
    const { error } = await db.rpc("set_lead_client", {
      p_lead_id: d.lead_id,
      p_expected_revision: d.expected_revision,
      p_client_id: d.client_id,
      p_client_revision: d.client_revision,
      p_link: d.operation === "link",
    });
    if (error?.code === "PT409") return stale;
    if (error) return uncertain;
  } catch {
    return uncertain;
  }
  result(null);
  redirect("/leads/" + d.lead_id);
}
