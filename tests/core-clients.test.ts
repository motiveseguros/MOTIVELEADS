import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { saveClient, linkClient } from "../src/app/actions/clients";
import ClientDetail from "../src/app/(panel)/clients/[id]/page";
import CreateClient from "../src/app/(panel)/clients/create/page";
import Clients from "../src/app/(panel)/clients/page";
const m = vi.hoisted(() => ({
  rpc: vi.fn(),
  actor: vi.fn(),
  admin: vi.fn(),
  audit: vi.fn(),
  opportunities: vi.fn(),
  get: vi.fn(),
  linking: vi.fn(),
  list: vi.fn(),
}));
vi.mock("../src/lib/auth", () => ({
  requireAdmin: m.admin,
  requireActor: m.actor,
}));
vi.mock("../src/lib/supabase/server", () => ({
  createClient: () => ({ rpc: m.rpc }),
}));
vi.mock("../src/lib/clients", () => ({
  clientEvents: m.audit,
  getClient: m.get,
  linkingLead: m.linking,
  clientList: m.list,
}));
vi.mock("../src/lib/data", () => ({
  catalog: async () => [],
  team: async () => ({ employees: [] }),
  listLeads: m.opportunities,
  pageNumber: () => 1,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw Error("404");
  },
  redirect: (url: string) => {
    throw Error(url);
  },
}));
const id = randomUUID(),
  lead = randomUUID(),
  key = randomUUID();
const person = {
  id,
  revision: 1,
  name: "Cliente <script>teste</script>",
  phone: "(11) 90000-0001",
  city: "Vitória",
  email: "teste@example.com",
  state: "ES",
  created_at: "2026-12-16T14:00:00Z",
};
const detail = () =>
  ClientDetail({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve({}),
  });
function form(fields: Record<string, string> = {}) {
  const f = new FormData();
  for (const [name, value] of Object.entries(fields)) f.set(name, value);
  return f;
}
const register = () =>
  form({
    request_id: key,
    name: " Cliente ",
    phone: person.phone,
    email: person.email,
    city: person.city,
    state: "es",
    actor_id: randomUUID(),
  });
const link = () =>
  form({
    lead_id: lead,
    expected_revision: "0",
    client_id: id,
    client_revision: "1",
    operation: "link",
    confirmed: "on",
    actor_id: randomUUID(),
  });
beforeEach(() => {
  vi.resetAllMocks();
  m.actor.mockResolvedValue({ profile: { role: "ADMIN" } });
  m.get.mockResolvedValue(person);
  m.linking.mockResolvedValue(null);
  m.opportunities.mockResolvedValue({ leads: [], total: 0 });
  m.audit.mockResolvedValue([]);
  m.list.mockResolvedValue({ clients: [person], total: 1 });
});
it("guarda ADMIN antes das duas operações", async () => {
  m.admin.mockRejectedValue(Error("negado"));
  await expect(saveClient({}, register())).rejects.toThrow("negado");
  await expect(linkClient({}, link())).rejects.toThrow("negado");
  expect(m.rpc).not.toHaveBeenCalled();
});
it("cadastro envia campos normalizados sem autoria e não vincula por telefone", async () => {
  m.rpc.mockResolvedValue({ data: id });
  const f = register();
  f.set("lead_id", lead);
  await expect(saveClient({}, f)).rejects.toThrow(
    "/clients/" + id + "?lead=" + lead,
  );
  expect(m.rpc).toHaveBeenCalledTimes(1);
  expect(m.rpc).toHaveBeenCalledWith("save_client", {
    p_request_id: key,
    p_client_id: null,
    p_expected_revision: null,
    p_name: "Cliente",
    p_phone: person.phone,
    p_city: person.city,
    p_email: person.email,
    p_state: "ES",
    p_confirm_shared: false,
  });
});
it("telefone inválido ou edição sem revisão não gravam", async () => {
  const f = register();
  f.set("client_id", id);
  expect((await saveClient({}, f)).error).toBeTruthy();
  f.set("expected_revision", "0");
  f.set("phone", "--------");
  expect((await saveClient({}, f)).error).toBeTruthy();
  expect(m.rpc).not.toHaveBeenCalled();
});
it("vínculo requer confirmação e conflito não repete", async () => {
  const f = link();
  f.delete("confirmed");
  expect((await linkClient({}, f)).error).toBeTruthy();
  expect(m.rpc).not.toHaveBeenCalled();
  m.rpc.mockResolvedValue({ error: { code: "PT409", message: "interno" } });
  const r = await linkClient({}, link());
  expect(r.error).toContain("Atualize");
  expect(r.error).not.toContain("interno");
  expect(m.rpc).toHaveBeenCalledTimes(1);
  expect(m.rpc).toHaveBeenCalledWith("set_lead_client", {
    p_lead_id: lead,
    p_expected_revision: 0,
    p_client_id: id,
    p_client_revision: 1,
    p_link: true,
  });
});
it("não vaza erros de transporte nem repete escrita", async () => {
  m.rpc.mockRejectedValue(Error("interno"));
  expect((await saveClient({}, register())).error).toContain("confirmar");
  expect((await linkClient({}, link())).error).toContain("confirmar");
  expect(m.rpc).toHaveBeenCalledTimes(2);
});
it("AGENT consulta oportunidades sem ler auditoria geral ou acessar edição", async () => {
  m.actor.mockResolvedValue({ profile: { role: "AGENT" } });
  const html = renderToStaticMarkup(await detail());
  expect(html).not.toContain("Editar cliente");
  expect(html).not.toContain("<script>teste");
  expect(m.audit).not.toHaveBeenCalled();
  expect(m.opportunities).toHaveBeenCalledWith(1, undefined, "", id);
  await expect(
    CreateClient({ searchParams: Promise.resolve({}) }),
  ).rejects.toThrow("404");
  const list = renderToStaticMarkup(
    await Clients({ searchParams: Promise.resolve({}) }),
  );
  expect(list).not.toContain("Cadastrar cliente");
  expect(list).toContain("/clients/" + id);
});
it("ADMIN revisa o vínculo separadamente da edição", async () => {
  const html = renderToStaticMarkup(await detail());
  expect(html).toContain("Editar cliente");
  expect(html).toContain("Últimos registros do cliente");
  m.linking.mockResolvedValue({ ...person, id: lead });
  const confirm = renderToStaticMarkup(await detail());
  expect(confirm).toContain("Vincular cliente");
  expect(confirm).toContain('name="confirmed"');
  expect(confirm).not.toContain("Editar cliente");
});
