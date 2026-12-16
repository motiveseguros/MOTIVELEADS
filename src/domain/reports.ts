import { z } from "zod";
import { localInput } from "./agenda";

const filterId = z.union([z.literal(""), z.uuid()]).default("");
const day = z.iso.date().refine((value) => !value.startsWith("0000"));
const filters = z
  .object({
    start: day,
    end: day,
    employee: filterId,
    product: filterId,
    group: z.enum(["employee", "product", "detail"]).default("employee"),
  })
  .refine((f) => f.start <= f.end);
export type ReportFilters = z.infer<typeof filters>;
export type ReportQuery = Record<string, string | string[] | undefined>;
export function parseFilters(query: ReportQuery, now = new Date()) {
  const today = localInput(now.toISOString()).slice(0, 10);
  return filters.safeParse({
    ...query,
    start: query.start ?? today.slice(0, 8) + "01",
    end: query.end ?? today,
  });
}

const count = z.int().nonnegative();
const measures = z.object({
  unassigned: count,
  assigned: count,
  in_progress: count,
  overdue: count,
  won: count,
  lost: count,
  interactions: count,
  completed: count,
});
export type Measures = z.infer<typeof measures>;
const row = measures.extend({
  employee_id: z.uuid().nullable(),
  employee_name: z.string().nullable(),
  product_id: z.uuid(),
  product_name: z.string(),
});
export const reportRows = z.array(row);
export type ReportRow = z.infer<typeof row>;
const fields = measures.keyof().options;
export function total(rows: Measures[]): Measures {
  const sum = {
    unassigned: 0,
    assigned: 0,
    in_progress: 0,
    overdue: 0,
    won: 0,
    lost: 0,
    interactions: 0,
    completed: 0,
  };
  for (const item of rows)
    for (const field of fields) sum[field] += item[field];
  return sum;
}
export const openCount = (r: Measures) =>
  r.unassigned + r.assigned + r.in_progress;
export function rate(r: Measures) {
  const closed = r.won + r.lost;
  return closed
    ? ((100 * r.won) / closed).toFixed(1).replace(".", ",") + "%"
    : "Sem base";
}
export type Line = { key: string; label: string; metrics: Measures };
export function groupRows(rows: ReportRow[], group: ReportFilters["group"]) {
  const groups = new Map<string, { label: string; rows: ReportRow[] }>();
  for (const r of rows) {
    const employee = r.employee_id ?? "none";
    const key =
      group === "product"
        ? r.product_id
        : group === "employee"
          ? employee
          : employee + "/" + r.product_id;
    const person = r.employee_name ?? "Sem responsável";
    const label =
      group === "product"
        ? r.product_name
        : group === "employee"
          ? person
          : person + " · " + r.product_name;
    const entry = groups.get(key) ?? { label, rows: [] };
    entry.rows.push(r);
    groups.set(key, entry);
  }
  return Array.from(groups, ([key, entry]) => ({
    key,
    label: entry.label,
    metrics: total(entry.rows),
  })).sort(
    (a, b) =>
      a.label.localeCompare(b.label, "pt-BR") || a.key.localeCompare(b.key),
  );
}
export const groupNames = {
  employee: "Funcionário",
  product: "Produto",
  detail: "Funcionário e produto",
};
export const columns = [
  "Em aberto",
  "Sem responsável",
  "Distribuídos",
  "Em atendimento",
  "Retornos atrasados",
  "Interações",
  "Retornos concluídos",
  "Ganhos",
  "Perdas",
  "Taxa de fechamento",
];
export function values(r: Measures) {
  return [
    openCount(r),
    r.unassigned,
    r.assigned,
    r.in_progress,
    r.overdue,
    r.interactions,
    r.completed,
    r.won,
    r.lost,
    rate(r),
  ];
}
function csvCell(value: string | number) {
  const clean = String(value).replace(/[\u0000-\u001f\u007f]/g, " ");
  const safe = /^[\s\p{Cf}]*[=+@\-＝＋＠－]/u.test(clean) ? "'" + clean : clean;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function reportCsv(
  lines: Line[],
  f: ReportFilters,
  scope: { employee: string; product: string },
) {
  const rows = [
    [
      "Início (Brasília)",
      "Fim (Brasília)",
      "Filtro de funcionário",
      "Filtro de produto",
      groupNames[f.group],
      ...columns,
    ],
    ...lines.map((line) => [
      f.start,
      f.end,
      scope.employee,
      scope.product,
      line.label,
      ...values(line.metrics),
    ]),
  ];
  return (
    "\uFEFF" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n") + "\r\n"
  );
}
