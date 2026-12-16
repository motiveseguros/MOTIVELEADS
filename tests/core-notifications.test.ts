import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import Notifications from "../src/app/(panel)/notifications/page";
import { GET } from "../src/app/(panel)/notifications/count/route";
import { markRead } from "../src/app/actions/notifications";

const m = vi.hoisted(() => ({
  actor: vi.fn(),
  rpc: vi.fn(),
  refresh: vi.fn(),
  list: vi.fn(),
  count: vi.fn(),
}));
vi.mock("../src/lib/auth", () => ({ requireActor: m.actor }));
vi.mock("../src/lib/supabase/server", () => ({
  createClient: () => ({ rpc: m.rpc }),
}));
vi.mock("next/cache", () => ({ revalidatePath: m.refresh }));
vi.mock("../src/lib/notifications", () => ({
  notifications: m.list,
  unreadCount: m.count,
}));
vi.mock("../src/lib/data", () => ({ pageNumber: () => 1 }));
vi.mock("../src/components/agenda-refresh", () => ({
  AgendaRefresh: () => null,
}));
const id = randomUUID();
const item = {
  lead_id: id,
  lead_name: "<script>teste</script>",
  event_at: "2026-12-16T13:00:00Z",
  kind: "FOLLOWUP",
  overdue: true,
  notice_key: "F:1:" + randomUUID() + ":2",
  read_at: null,
};
function form(key = "A:1") {
  const data = new FormData();
  data.set("profile_id", randomUUID());
  data.set("lead_id", id);
  data.set("notice_key", key);
  return data;
}
beforeEach(() => {
  vi.resetAllMocks();
  m.actor.mockResolvedValue({ role: "AGENT" });
  m.count.mockResolvedValue(2);
});
it("usa a sessão sem aceitar outro destinatário", async () => {
  m.rpc.mockResolvedValue({ error: null });
  expect(await markRead({}, form(item.notice_key))).toHaveProperty("success");
  expect(m.rpc).toHaveBeenCalledWith("mark_notification_read", {
    p_lead_id: id,
    p_notice_key: item.notice_key,
  });
  expect(m.refresh).toHaveBeenCalledWith("/notifications");
});
it("não consulta o contador nem grava leitura sem sessão", async () => {
  m.actor.mockRejectedValue(Error("login"));
  await expect(GET()).rejects.toThrow("login");
  await expect(markRead({}, form())).rejects.toThrow("login");
  expect(m.count).not.toHaveBeenCalled();
  expect(m.rpc).not.toHaveBeenCalled();
});
it("recusa chave inválida antes da RPC", async () => {
  expect(await markRead({}, form("A:1!"))).toHaveProperty("error");
  expect(m.rpc).not.toHaveBeenCalled();
});
it("trata transferência sem repetir a leitura ou divulgar erro interno", async () => {
  m.rpc.mockResolvedValue({ error: { code: "PT409", message: "privado" } });
  expect(await markRead({}, form())).toEqual({
    error: "Aviso indisponível. Confira a lista atualizada.",
  });
  expect(m.rpc).toHaveBeenCalledTimes(1);
});
it("entrega somente o total privado e distingue falha de zero", async () => {
  const response = await GET();
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ count: 2 });
  m.count.mockRejectedValue(Error("privado"));
  const failed = await GET();
  expect(failed.status).toBe(503);
  expect(await failed.json()).toEqual({ count: null });
});
it("exibe prazo, escapa nome e preserva o filtro ao paginar", async () => {
  m.list.mockResolvedValue({ items: [item], total: 26 });
  const html = renderToStaticMarkup(
    await Notifications({ searchParams: Promise.resolve({ view: "unread" }) }),
  );
  expect(m.list).toHaveBeenCalledWith(1, true);
  expect(m.count).not.toHaveBeenCalled();
  for (const text of [
    "Atrasado",
    "&lt;script&gt;",
    "Marcar como lida",
    "/leads/" + id + "#retornos",
    "view=unread&amp;page=2",
  ])
    expect(html).toContain(text);
});
it("mantém a atribuição lida sem outra ação de leitura e mostra estado vazio", async () => {
  m.list
    .mockResolvedValueOnce({
      items: [{ ...item, kind: "ASSIGNMENT", read_at: item.event_at }],
      total: 1,
    })
    .mockResolvedValueOnce({ items: [], total: 0 });
  const render = async () =>
    renderToStaticMarkup(
      await Notifications({ searchParams: Promise.resolve({}) }),
    );
  const html = await render();
  expect(html).toContain("Oportunidade atribuída");
  expect(html).not.toContain("Marcar como lida");
  expect(await render()).toContain("Nenhuma notificação ativa");
});
