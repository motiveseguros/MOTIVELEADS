"use server";
import { requireActor, requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  employeeSchema,
  employeeEditSchema,
  availabilitySchema,
  type ActionState,
} from "@/domain/validation";
import { result } from "@/lib/action-result";
export async function setAvailability(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireActor();
  const p = availabilitySchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "Disponibilidade inválida." };
  const db = await createClient();
  return result(
    (
      await db.rpc("set_availability", {
        p_employee_id: p.data.employee_id,
        p_availability: p.data.availability,
      })
    ).error,
  );
}
export async function createEmployee(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const p = employeeSchema.safeParse({
    ...Object.fromEntries(form),
    products: form.getAll("products"),
  });
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  const pending = {
    error:
      "Cadastro sem confirmação. Peça ao administrador para conferir o e-mail em Acessos e Equipe antes de repetir.",
  };
  let admin: ReturnType<typeof createAdminClient>;
  let userId: string;
  try {
    admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: d.email,
      password: d.password,
      email_confirm: true,
    });
    if (error && error.status && error.status >= 400 && error.status < 500)
      return {
        error:
          "Não foi possível criar o acesso. Verifique se o e-mail já existe e a política de senha.",
      };
    if (error || !data.user) return pending;
    userId = data.user.id;
  } catch {
    return pending;
  }
  let committed = false;
  let rejected = false;
  try {
    const provision = await admin.rpc("provision_employee", {
      p_profile_id: userId,
      p_name: d.name,
      p_email: d.email,
      p_phone: d.phone,
      p_products: d.products,
      p_role: "AGENT",
    });
    committed = !provision.error && !!provision.data;
    rejected = ["P0001", "23505", "23503", "23514", "22023"].includes(
      provision.error?.code ?? "",
    );
  } catch {
    // A lost response can follow a successful commit. Never replay the RPC.
  }
  if (!committed) {
    try {
      const profile = await admin
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .maybeSingle();
      if (profile.error) return pending;
      if (profile.data) {
        if (profile.data.role !== "AGENT") return pending;
        const session = await createClient();
        const employee = await session
          .from("employees")
          .select("active,email")
          .eq("profile_id", userId)
          .maybeSingle();
        if (
          employee.error ||
          !employee.data?.active ||
          employee.data.email !== d.email
        )
          return pending;
      } else {
        if (!rejected) return pending;
        const rollback = await admin.auth.admin.deleteUser(userId);
        if (rollback.error) return pending;
        return {
          error:
            "Cadastro não concluído. Verifique os produtos e tente novamente.",
        };
      }
    } catch {
      return pending;
    }
  }
  return result(
    null,
    "Funcionário cadastrado. O acesso já pode ser utilizado.",
  );
}
export async function updateEmployee(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const reactivate = form.get("confirm_reactivation") === "on";
  const p = employeeEditSchema.safeParse({
    ...Object.fromEntries(form),
    active: form.get("active") === "on" || reactivate,
    confirm_reactivation: reactivate,
    products: form.getAll("products"),
  });
  if (!p.success) return { error: p.error.issues[0].message };
  const d = p.data;
  const db = await createClient();
  const { error } = await db.rpc("update_employee", {
    p_id: d.id,
    p_expected_revision: d.expected_revision,
    p_confirm_reactivation: d.confirm_reactivation,
    p_name: d.name,
    p_phone: d.phone,
    p_active: d.active,
    p_products: d.products,
  });
  if (error?.code === "PT409")
    return {
      error:
        "O cadastro mudou. Nenhuma alteração foi salva. Recarregue a página e confira o acesso antes de continuar.",
    };
  return result(error);
}
