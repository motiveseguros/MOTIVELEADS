import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { localInput, type Appointment } from "../src/domain/agenda";
import { recordActivity } from "../src/app/actions/agenda";
import { LeadActivity } from "../src/components/lead-activity";
import { HistoryList } from "../src/components/history-list";
import Agenda from "../src/app/(panel)/agenda/page";

const m = vi.hoisted(() => ({
  rpc: vi.fn(),
  actor: vi.fn(),
  appointments: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("../src/lib/auth", () => ({ requireActor: m.actor }));
vi.mock("../src/lib/supabase/server", () => ({
  createClient: () => ({ rpc: m.rpc }),
}));
vi.mock("next/cache", () => ({ revalidatePath: m.refresh }));
vi.mock("../src/lib/agenda", () => ({ appointments: m.appointments }));
vi.mock("../src/lib/data", () => ({ pageNumber: () => 1 }));
vi.mock("../src/components/reminders", () => ({ Reminders: () => null }));
const leadId = randomUUID(),
  requestId = randomUUID();
const item: Appointment = {
  id: randomUUID(),
  revision: 1,
  lead_id: leadId,
  lead_name: "Cliente sintético",
  owner_name: "Equipe",
  due_at: "2099-01-16T01:30:00Z",
  purpose: "<script>teste</script>",
  bucket: "TODAY",
};
function form(action = "SCHEDULE") {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    action,
    note: " Retornar ",
    lead_id: leadId,
    request_id: requestId,
    due_local: "2099-01-15T22:30",
    actor_id: randomUUID(),
    assigned_employee_id: randomUUID(),
  }))
    f.set(k, v);
  return f;
}
beforeEach(() => {
  vi.resetAllMocks();
  m.actor.mockResolvedValue({ profile: { role: "AGENT" } });
  m.rpc.mockResolvedValue({ error: null });
});
it("mantém o horário de Brasília na passagem de dia UTC", () => {
  expect(localInput(item.due_at)).toBe("2099-01-15T22:30");
  expect(localInput("2099-01-16T03:00:00Z")).toBe("2099-01-16T00:00");
});
it("valida sessão antes da RPC e ignora falsa autoria", async () => {
  m.actor.mockRejectedValueOnce(Error("negado"));
  await expect(recordActivity({}, form())).rejects.toThrow("negado");
  expect(m.rpc).not.toHaveBeenCalled();
  const result = await recordActivity({}, form());
  expect(result.success).toContain("agendado");
  expect(result.nextRequestId).toBeTruthy();
  expect(result.nextRequestId).not.toBe(requestId);
  expect(m.rpc).toHaveBeenCalledWith("record_lead_activity", {
    p_lead_id: leadId,
    p_action: "SCHEDULE",
    p_note: "Retornar",
    p_request_id: requestId,
    p_due_local: "2099-01-15T22:30",
    p_followup_id: null,
    p_expected_revision: null,
  });
});
it.each([
  ["note", "    "],
  ["note", "x".repeat(501)],
  ["due_local", "2099-02-30T12:00"],
  ["due_local", "2099-01-12T12:00Z"],
  ["action", "COMPLETE"],
  ["action", "CANCEL"],
  ["action", "RESCHEDULE"],
  ["action", "DELETE"],
])("recusa %s inválido", async (k, v) => {
  const f = form();
  f.set(k, v);
  expect((await recordActivity({}, f)).error).toBeTruthy();
  expect(m.rpc).not.toHaveBeenCalled();
});
it("conflito conserva chave, sem repetir ou vazar detalhes", async () => {
  const f = form("COMPLETE");
  f.set("followup_id", item.id);
  f.set("expected_revision", "1");
  m.rpc.mockResolvedValue({ error: { code: "PT409", message: "interno" } });
  const response = await recordActivity({ nextRequestId: requestId }, f);
  expect(response.error).toContain("Atualize");
  expect(response.error).not.toContain("interno");
  expect(response.nextRequestId).toBe(requestId);
  expect(m.rpc).toHaveBeenCalledTimes(1);
  expect(m.refresh).not.toHaveBeenCalled();
});
it("ficha alterna agendamento e gestão da pendência", () => {
  const empty = renderToStaticMarkup(
    createElement(LeadActivity, { leadId, pending: null }),
  );
  expect(empty).toContain("Agendar retorno");
  expect(empty).toContain("Registrar interação");
  expect(empty).not.toContain("Cancelar retorno");
  const active = renderToStaticMarkup(
    createElement(LeadActivity, { leadId, pending: item }),
  );
  expect(active).toContain("Reagendar");
  expect(active).toContain("Concluir retorno");
  expect(active).toContain("Motivo do cancelamento");
  expect(active).toContain("2099-01-15T22:30");
  expect(active).not.toContain("<script>teste");
});
it("agenda filtra o período e abre a ficha no retorno", async () => {
  m.appointments.mockResolvedValue({ items: [item], total: 30 });
  const html = renderToStaticMarkup(
    await Agenda({ searchParams: Promise.resolve({ period: "TODAY" }) }),
  );
  expect(m.appointments).toHaveBeenCalledWith(1, "TODAY");
  expect(html).toContain("/leads/" + leadId + "#retornos");
  expect(html).toContain("period=TODAY");
  expect(html).not.toContain("<script>teste");
});
it("histórico mostra a mudança de prazo e escapa o texto", () => {
  const html = renderToStaticMarkup(
    createElement(HistoryList, {
      employees: [],
      events: [
        {
          action: "RESCHEDULE",
          actor_id: null,
          id: randomUUID(),
          lead_id: leadId,
          created_at: item.due_at,
          data: {
            previous_due_at: item.due_at,
            due_at: "2099-01-16T15:00:00Z",
            note: item.purpose,
          },
        },
      ],
    }),
  );
  expect(html).toContain("Prazo anterior");
  expect(html).toContain("Retorno reagendado");
  expect(html).toContain("&lt;script&gt;");
});
