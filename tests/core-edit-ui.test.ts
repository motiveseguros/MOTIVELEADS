import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { expect, it, vi } from "vitest";
import { HistoryList } from "../src/components/history-list";
import { LeadsTable } from "../src/components/leads-table";
import EditLead from "../src/app/(panel)/leads/[id]/edit/page";
import type { Lead } from "../src/domain/types";
const mocks = vi.hoisted(() => ({ actor: vi.fn(), lead: vi.fn() }));
vi.mock("../src/lib/auth", () => ({ requireActor: mocks.actor }));
vi.mock("../src/app/actions/leads", () => ({ editLead: vi.fn() }));
vi.mock("../src/lib/data", () => ({ catalog: async () => [product] }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw Error("404");
  },
}));
vi.mock("../src/lib/supabase/server", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: mocks.lead }) }),
    }),
  }),
}));
const date = "2026-12-16T12:00:00Z";
const product = {
  id: randomUUID(),
  name: "Produto sintético",
  active: true,
  created_at: date,
};
const lead: Lead = {
  id: randomUUID(),
  revision: 4,
  phone: "11900000000",
  email: null,
  city: null,
  state: null,
  product_id: product.id,
  assigned_at: null,
  assigned_employee_id: null,
  created_at: date,
  updated_at: date,
  status: "NEW",
  name: "Cliente sintético",
  notes: "<script>inofensivo</script>",
  assignment_revision: 0,
  client_id: null,
  creation_source: "MANUAL",
};
const page = () => EditLead({ params: Promise.resolve({ id: lead.id }) });
it("URL de edição bloqueia agente e ficha fechada", async () => {
  mocks.actor
    .mockResolvedValueOnce({ profile: { role: "AGENT" } })
    .mockResolvedValueOnce({ profile: { role: "ADMIN" } });
  await expect(page()).rejects.toThrow("404");
  expect(mocks.lead).not.toHaveBeenCalled();
  mocks.lead.mockResolvedValueOnce({ data: { ...lead, status: "CLOSED_WON" } });
  await expect(page()).rejects.toThrow("404");
});
it("ADMIN recebe ficha preenchida e revisão sem campos de propriedade", async () => {
  mocks.actor.mockResolvedValueOnce({ profile: { role: "ADMIN" } });
  mocks.lead.mockResolvedValueOnce({ data: lead });
  const html = renderToStaticMarkup(await page());
  expect(html).toContain('name="expected_revision" value="4"');
  expect(html).toContain(lead.name);
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain('name="status"');
  expect(html).not.toContain('name="assigned_employee_id"');
});
it("histórico apresenta transições e alterações com nomes legíveis", () => {
  const event = {
    id: randomUUID(),
    lead_id: lead.id,
    actor_id: randomUUID(),
    created_at: date,
  };
  const html = renderToStaticMarkup(
    createElement(HistoryList, {
      employees: [],
      events: [
        {
          ...event,
          action: "EDITED",
          data: {
            changed_fields: ["phone", "product_id"],
            previous_product_name: "Anterior",
            product_name: "Atual",
          },
        },
        {
          ...event,
          id: randomUUID(),
          action: "STARTED",
          data: { previous_status: "ASSIGNED", status: "IN_PROGRESS" },
        },
      ],
    }),
  );
  expect(html).toContain("Distribuído → Em atendimento");
  expect(html).toContain("Telefone, Produto");
  expect(html).toContain("Anterior → Atual");
});
it("lista mantém nome clicável e rótulos de celular", () => {
  const html = renderToStaticMarkup(
    createElement(LeadsTable, {
      leads: [lead],
      employees: [],
      products: [product],
    }),
  );
  expect(html).toContain("/leads/" + lead.id);
  expect(html).toContain('class="mobile-label">Responsável');
});
