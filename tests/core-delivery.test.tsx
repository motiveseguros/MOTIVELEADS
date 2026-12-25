import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { ActionForm, type FormAction } from "../src/components/action-form";
import {
  matchesApplied,
  ReportFilters,
} from "../src/components/report-filters";
import { Pagination } from "../src/components/pagination";

it("mantém o POST nativo da ação de servidor antes da hidratação", async () => {
  const { createServerReference } = createRequire(import.meta.url)(
    "next/dist/compiled/react-server-dom-webpack/client.node",
  ) as { createServerReference: (id: string) => FormAction };
  const stream = await renderToReadableStream(
    <ActionForm action={createServerReference("fixture")}>
      <input name="email" />
    </ActionForm>,
  );
  const html = await new Response(stream).text();
  expect(html).toContain('method="POST"');
  expect(html).toContain('name="$ACTION_');
  expect(html).not.toContain("javascript:");
});
const filters = {
  start: "2026-12-01",
  end: "2026-12-23",
  employee: "",
  product: "",
  group: "employee",
};
describe("Escopo do CSV", () => {
  it.each(Object.keys(filters) as (keyof typeof filters)[])(
    "exige aplicar ou desfazer alteração de %s",
    (key) => {
      const data = new FormData();
      for (const [k, v] of Object.entries(filters)) data.set(k, v);
      expect(matchesApplied(data, filters)).toBe(true);
      data.set(key, "alterado");
      expect(matchesApplied(data, filters)).toBe(false);
      expect(matchesApplied(data, { ...filters, [key]: "alterado" })).toBe(
        true,
      );
      data.set(key, filters[key]);
      expect(matchesApplied(data, filters)).toBe(true);
    },
  );
  it("não aceita a perda de um filtro de funcionário aplicado", () => {
    const data = new FormData();
    for (const [k, v] of Object.entries(filters)) data.set(k, v);
    data.delete("employee");
    expect(matchesApplied(data, { ...filters, employee: "funcionario" })).toBe(
      false,
    );
  });
  it("não fornece link antigo antes da hidratação nem exportação vazia", () => {
    const view = (canExport: boolean) =>
      renderToStaticMarkup(
        <ReportFilters applied={filters} canExport={canExport}>
          <button>Aplicar</button>
        </ReportFilters>,
      );
    expect(view(true)).toContain('disabled=""');
    expect(view(true)).not.toContain('href="/reports/export');
    expect(view(false)).not.toContain("Exportar CSV");
  });
});
it("flexiona o total de registros", () => {
  for (const total of [0, 1, 2])
    expect(
      renderToStaticMarkup(<Pagination total={total} page={1} base="/leads" />),
    ).toContain(total === 1 ? "1 registro ·" : "registros ·");
});
