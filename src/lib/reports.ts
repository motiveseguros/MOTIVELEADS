import "server-only";
import { createClient } from "./supabase/server";
import {
  reportRows,
  groupRows,
  total,
  type ReportFilters,
} from "@/domain/reports";

export async function commercialReport(f: ReportFilters) {
  const db = await createClient();
  const { data, error } = await db.rpc("commercial_report", {
    p_start: f.start,
    p_end: f.end,
    p_product_id: f.product || null,
    p_employee_id: f.employee || null,
  });
  const rows = reportRows.safeParse(data);
  if (error || !rows.success)
    throw Error("Falha ao carregar os indicadores comerciais.");
  const first = rows.data[0];
  return {
    totals: total(rows.data),
    lines: groupRows(rows.data, f.group),
    scope: {
      employee: f.employee
        ? (first?.employee_name ?? "Sem resultados")
        : "Todos os autorizados",
      product: f.product
        ? (first?.product_name ?? "Sem resultados")
        : "Todos os produtos",
    },
  };
}
