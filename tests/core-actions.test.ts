import { beforeEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
const m = vi.hoisted(() => ({
  rpc: vi.fn(),
  createUser: vi.fn(),
  deleteUser: vi.fn(),
  profile: vi.fn(),
  employee: vi.fn(),
  guard: vi.fn(),
}));
vi.mock("../src/lib/auth", () => ({ requireAdmin: m.guard }));
vi.mock("../src/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: { admin: m },
    rpc: m.rpc,
    from: () => query(m.profile),
  }),
}));
vi.mock("../src/lib/supabase/server", () => ({
  createClient: () => ({ rpc: m.rpc, from: () => query(m.employee) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Error(url);
  },
}));
import { createEmployee, updateEmployee } from "../src/app/actions/employees";
import { createLead, editLead } from "../src/app/actions/leads";
function editForm() {
  const data = form();
  data.set("lead_id", id);
  data.set("expected_revision", "3");
  return data;
}
it("edição requer ADMIN e uma revisão válida", async () => {
  m.guard.mockRejectedValueOnce(Error("negado"));
  await expect(editLead({}, editForm())).rejects.toThrow("negado");
  const input = editForm();
  input.set("expected_revision", "");
  expect((await editLead({}, input)).error).toBeTruthy();
  expect(m.rpc).not.toHaveBeenCalled();
});
it("edição envia somente campos permitidos e não repete após conflito", async () => {
  const input = editForm();
  input.set("assigned_employee_id", randomUUID());
  input.set("status", "CLOSED_WON");
  input.set("actor_id", id);
  m.rpc.mockResolvedValueOnce({ error: { code: "PT409" } });
  expect((await editLead({}, input)).error).toContain("ficha mudou");
  expect(m.rpc).toHaveBeenCalledTimes(1);
  expect(m.rpc).toHaveBeenCalledWith("edit_lead", {
    p_name: "Teste",
    p_email: email,
    p_city: "",
    p_phone: "(11) 90000-0000",
    p_state: "",
    p_notes: "",
    p_product_id: product,
    p_expected_revision: 3,
    p_lead_id: id,
  });
});
it("volta à ficha somente após confirmação de mudança", async () => {
  m.rpc
    .mockResolvedValueOnce({ data: false })
    .mockResolvedValueOnce({ data: true });
  expect((await editLead({}, editForm())).error).toContain("Nenhuma alteração");
  await expect(editLead({}, editForm())).rejects.toThrow("/leads/" + id);
});
function query(fn: typeof m.profile) {
  return { select: () => ({ eq: () => ({ maybeSingle: fn }) }) };
}
const email = "teste@example.com",
  id = randomUUID(),
  product = randomUUID();
function form() {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    name: "Teste",
    phone: "(11) 90000-0000",
    email,
    city: "",
    state: "",
    notes: "",
    request_id: randomUUID(),
    product_id: product,
    password: randomUUID(),
    products: product,
  }))
    f.set(k, v);
  return f;
}
beforeEach(() => {
  vi.resetAllMocks();
  m.createUser.mockResolvedValue({ data: { user: { id } } });
  m.profile.mockResolvedValue({ data: null });
  m.rpc.mockResolvedValue({ error: { code: "P0001" } });
  m.deleteUser.mockResolvedValue({ error: null });
});
it("somente ADMIN edita com revisão e a confirmação de reativação é explícita", async () => {
  const input = form();
  input.set("id", id);
  m.guard.mockRejectedValueOnce(Error("negado"));
  await expect(updateEmployee({}, input)).rejects.toThrow("negado");
  expect((await updateEmployee({}, input)).error).toBeTruthy();
  expect(m.rpc).not.toHaveBeenCalled();
  input.set("expected_revision", "7");
  input.set("confirm_reactivation", "on");
  m.rpc.mockResolvedValueOnce({ error: { code: "PT409", message: "interno" } });
  expect((await updateEmployee({}, input)).error).toContain("Recarregue");
  expect(m.rpc).toHaveBeenCalledTimes(1);
  expect(m.rpc).toHaveBeenCalledWith(
    "update_employee",
    expect.objectContaining({
      p_expected_revision: 7,
      p_active: true,
      p_confirm_reactivation: true,
    }),
  );
});
it.each([100, 101, 356])(
  "desativa sem perder as %i especialidades",
  async (n) => {
    const input = form();
    input.set("id", id);
    input.set("expected_revision", "0");
    for (let i = 1; i < n; i++) input.append("products", randomUUID());
    m.rpc.mockResolvedValueOnce({ error: null });
    expect((await updateEmployee({}, input)).success).toBeTruthy();
    expect(m.rpc).toHaveBeenCalledWith(
      "update_employee",
      expect.objectContaining({
        p_active: false,
        p_confirm_reactivation: false,
        p_products: input.getAll("products"),
      }),
    );
  },
);
it("ADMIN é exigido antes de qualquer gravação", async () => {
  m.guard.mockRejectedValue(Error("negado"));
  await expect(createEmployee({}, form())).rejects.toThrow("negado");
  await expect(createLead({}, form())).rejects.toThrow("negado");
  expect(m.createUser).not.toHaveBeenCalled();
  expect(m.rpc).not.toHaveBeenCalled();
});
it("falha de Auth não provisiona nem remove", async () => {
  m.createUser.mockRejectedValue(Error("rede"));
  expect((await createEmployee({}, form())).error).toContain("sem confirmação");
  expect(m.rpc).not.toHaveBeenCalled();
  expect(m.deleteUser).not.toHaveBeenCalled();
});
it("rejeição SQL e ausência confirmada permitem compensar somente o novo UUID", async () => {
  expect((await createEmployee({}, form())).error).toContain("não concluído");
  expect(m.deleteUser).toHaveBeenCalledWith(id);
});
it("falha de compensação pede conferência", async () => {
  m.deleteUser.mockResolvedValue({ error: { message: "interno" } });
  expect((await createEmployee({}, form())).error).toContain("sem confirmação");
  expect(m.deleteUser).toHaveBeenCalledTimes(1);
});
it("resposta perdida com commit confirmado preserva o funcionário", async () => {
  m.rpc.mockRejectedValue(Error("rede"));
  m.profile.mockResolvedValue({ data: { role: "AGENT" } });
  m.employee.mockResolvedValue({ data: { email, active: true } });
  expect((await createEmployee({}, form())).success).toBeTruthy();
  expect(m.rpc).toHaveBeenCalledTimes(1);
  expect(m.deleteUser).not.toHaveBeenCalled();
});
it.each(["rede", "leitura", "perfil"])(
  "inconclusivo por %s nunca remove acesso",
  async (reason) => {
    if (reason === "rede") m.rpc.mockResolvedValue({ error: { code: "" } });
    if (reason === "leitura") m.profile.mockResolvedValue({ error: {} });
    if (reason === "perfil")
      m.profile.mockResolvedValue({ data: { role: "ADMIN" } });
    expect((await createEmployee({}, form())).error).toContain(
      "sem confirmação",
    );
    expect(m.deleteUser).not.toHaveBeenCalled();
  },
);
it("mantém a chave após perda da resposta e trata PT409", async () => {
  const f = form();
  m.rpc
    .mockRejectedValueOnce(Error("rede"))
    .mockResolvedValueOnce({ error: { code: "PT409" } })
    .mockResolvedValueOnce({ data: id });
  expect((await createLead({}, f)).error).toContain("confirmar");
  expect((await createLead({}, f)).error).toContain("outros dados");
  await expect(createLead({}, f)).rejects.toThrow("/leads/" + id);
  expect(m.rpc).toHaveBeenCalledTimes(3);
  for (const call of m.rpc.mock.calls)
    expect(call).toEqual([
      "create_lead_once",
      expect.objectContaining({ p_request_id: f.get("request_id") }),
    ]);
});
it("sem chave ou telefone válido não grava", async () => {
  const f = form();
  f.delete("request_id");
  expect((await createLead({}, f)).error).toBeTruthy();
  const g = form();
  g.set("phone", "--------");
  expect((await createLead({}, g)).error).toContain("telefone");
  expect(m.rpc).not.toHaveBeenCalled();
});
