import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import {
  groupRows,
  parseFilters,
  rate,
  reportCsv,
  total,
  values,
  type ReportFilters,
  type ReportRow,
} from "../src/domain/reports";
import Reports from "../src/app/(panel)/reports/page";
import { GET } from "../src/app/(panel)/reports/export/route";
const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  rpc: vi.fn(),
  team: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("../src/lib/auth", () => ({ requireActor: mocks.actor }));
vi.mock("../src/lib/supabase/server", () => ({
  createClient: () => ({ rpc: mocks.rpc }),
}));
vi.mock("../src/lib/data", () => ({
  catalog: async () => [],
  team: mocks.team,
  pageNumber: (page: string) => Number(page) || 1,
}));
const employee = randomUUID(),
  product = randomUUID();
const f: ReportFilters = {
  start: "2026-12-01",
  end: "2026-12-16",
  employee: "",
  product: "",
  group: "employee",
};
function row(fields: Partial<ReportRow> = {}): ReportRow {
  return {
    employee_id: employee,
    employee_name: "Agente",
    product_id: product,
    product_name: "Produto sintético",
    ...total([]),
    ...fields,
  };
}
const request = (query: string) =>
  new Request("http://localhost/reports/export?" + query);
beforeEach(() => {
  vi.resetAllMocks();
  mocks.actor.mockResolvedValue({
    profile: { role: "ADMIN" },
    employee: { id: employee },
  });
  mocks.team.mockResolvedValue({ employees: [] });
  mocks.rpc.mockResolvedValue({ data: [row({ won: 1 })] });
});
it("o mês padrão acompanha Brasília ao virar o ano", () => {
  expect(parseFilters({}, new Date("2027-01-01T02:59:00Z")).data).toMatchObject(
    { start: "2026-12-01", end: "2026-12-31" },
  );
});
it.each([
  "start=2026-02-30&end=2026-12-16",
  "start=2026-12-01&end=2026-11-30",
  "employee=abc",
  "group=x",
  "product=a",
  "start=2026-12-01&start=2026-12-03",
])("não amplia filtros inválidos %s", async (bad) => {
  const response = await GET(request(bad));
  expect(response.status).toBe(400);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("calcula taxa ponderada no total e diferencia falta de base de zero", () => {
  expect(rate(total([]))).toBe("Sem base");
  expect(rate(row({ lost: 2 }))).toBe("0,0%");
  const rows = [row({ won: 1 }), row({ lost: 3, employee_id: randomUUID() })];
  expect(rate(total(rows))).toBe("25,0%");
  expect(groupRows(rows, "employee")).toHaveLength(2);
  expect(groupRows(rows, "product")).toMatchObject([
    { metrics: { won: 1, lost: 3 } },
  ]);
  expect(groupRows(rows, "detail")).toHaveLength(2);
  expect(
    values(row({ in_progress: 2, unassigned: 1, assigned: 3, overdue: 1 }))[0],
  ).toBe(6);
});
it.each(["=1+2", "+1", "-1", "@teste", "\t=1", " \u200b@teste", "＝1"])(
  "protege rótulos de planilha %s",
  (name) => {
    const csv = reportCsv(
      groupRows([row({ employee_name: name })], "employee"),
      f,
      { employee: "Todos", product: "Todos" },
    );
    expect(csv.split("\r\n")[1]).toContain(";\"'");
  },
);
it("escapa delimitadores e quebras sem exportar IDs", () => {
  const csv = reportCsv(
    groupRows([row({ employee_name: 'Equipe; "A"\nTeste' })], "employee"),
    f,
    { employee: "Todos", product: "Todos" },
  );
  expect(csv).toContain('"Equipe; ""A"" Teste"');
  expect(csv).not.toContain(employee);
  expect(csv).not.toContain(product);
  expect(csv.split("\r\n")).toHaveLength(3);
});
it("tela e CSV consultam o mesmo filtro e exportam todas as páginas", async () => {
  const rows = Array.from({ length: 31 }, (_, i) =>
    row({
      employee_id: randomUUID(),
      employee_name: "Equipe " + String(i).padStart(2, "0"),
      won: i,
      lost: 1,
    }),
  );
  mocks.rpc.mockResolvedValue({ data: rows });
  const filters = { ...f, product };
  const html = renderToStaticMarkup(
    await Reports({ searchParams: Promise.resolve(filters) }),
  );
  expect(html).toContain("31 registros");
  expect(html).toContain("Equipe 24");
  expect(html).not.toContain("Equipe 30");
  const response = await GET(request(new URLSearchParams(filters).toString()));
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  const lines = (await response.text()).trim().split("\r\n");
  expect(lines).toHaveLength(32);
  expect(lines[31]).toContain("Equipe 30");
  expect(lines[31]).toContain("Produto sintético");
  expect(mocks.rpc.mock.calls[0]).toEqual([
    "commercial_report",
    {
      p_start: f.start,
      p_end: f.end,
      p_employee_id: null,
      p_product_id: product,
    },
  ]);
  expect(mocks.rpc.mock.calls[0]).toEqual(mocks.rpc.mock.calls[1]);
});
it("AGENT não consulta equipe nem exporta filtro alheio", async () => {
  mocks.actor.mockResolvedValue({
    profile: { role: "AGENT" },
    employee: { id: employee },
  });
  const html = renderToStaticMarkup(
    await Reports({ searchParams: Promise.resolve(f) }),
  );
  expect(html).toContain("Meu desempenho");
  expect(html).not.toContain('name="employee"');
  expect(mocks.team).not.toHaveBeenCalled();
  expect((await GET(request("employee=" + randomUUID()))).status).toBe(403);
  expect(mocks.rpc).toHaveBeenCalledTimes(1);
});
it("erro de leitura não vira planilha com zeros nem revela detalhes", async () => {
  mocks.rpc.mockResolvedValue({ data: null, error: { message: "interno" } });
  const response = await GET(request(""));
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("interno");
});
it("não exporta sem sessão", async () => {
  mocks.actor.mockRejectedValue(Error("sessão ausente"));
  await expect(GET(request(""))).rejects.toThrow("sessão ausente");
  expect(mocks.rpc).not.toHaveBeenCalled();
});
