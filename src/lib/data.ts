import "server-only";
import { createClient } from "./supabase/server";
import type { LeadStatus } from "@/domain/types";

// PostgREST may return fewer rows than the requested range.
async function allRows<T>(
  load: (
    start: number,
    end: number,
  ) => PromiseLike<{ data: T[] | null; count: number | null; error: unknown }>,
) {
  const rows: T[] = [];
  let total: number | undefined;
  do {
    const { data, count, error } = await load(rows.length, rows.length + 499);
    if (
      error ||
      !data ||
      count === null ||
      (total !== undefined && count !== total) ||
      (!data.length && rows.length < count)
    )
      throw Error("Falha ao carregar a lista completa. Atualize a página.");
    total = count;
    rows.push(...data);
  } while (rows.length < total);
  return rows;
}
export async function catalog() {
  const db = await createClient();
  return allRows((start, end) =>
    db
      .from("products")
      .select("*", { count: "exact" })
      .order("name")
      .order("id")
      .range(start, end),
  );
}
export async function employeeForEdit(id: string) {
  const db = await createClient();
  // Read revision first. Any concurrent replacement of specialties invalidates this form.
  const { data: employee, error } = await db
    .from("employees")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw Error("Falha ao carregar funcionário.");
  if (!employee) return null;
  const links = await allRows((start, end) =>
    db
      .from("employee_products")
      .select("product_id", { count: "exact" })
      .eq("employee_id", id)
      .order("product_id")
      .range(start, end),
  );
  return { employee, selected: links.map((link) => link.product_id) };
}
export async function team() {
  const db = await createClient();
  const [employees, specialties] = await Promise.all([
    allRows((start, end) =>
      db
        .from("employees")
        .select("*", { count: "exact" })
        .order("name")
        .order("id")
        .range(start, end),
    ),
    allRows((start, end) =>
      db
        .from("employee_products")
        .select("*", { count: "exact" })
        .order("employee_id")
        .order("product_id")
        .range(start, end),
    ),
  ]);
  return { employees, specialties };
}
export async function listLeads(
  page: number,
  status?: LeadStatus,
  query = "",
  clientId?: string,
) {
  const db = await createClient();
  let request = db
    .from("leads")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (status) request = request.eq("status", status);
  if (clientId) request = request.eq("client_id", clientId);
  if (query)
    request = request.ilike("name", "%" + query.replace(/[%_]/g, "") + "%");
  const { data, count, error } = await request.range(
    (page - 1) * 25,
    page * 25 - 1,
  );
  if (error) throw new Error("Falha ao carregar leads.");
  return { leads: data, total: count ?? 0 };
}
export async function metrics() {
  const db = await createClient();
  const statuses = [
    "NEW",
    "ASSIGNED",
    "IN_PROGRESS",
    "CLOSED_WON",
    "CLOSED_LOST",
  ] as const;
  const counts = await Promise.all(
    statuses.map((status) =>
      db
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("status", status),
    ),
  );
  const available = await db
    .from("employees")
    .select("id", { count: "exact", head: true })
    .eq("active", true)
    .eq("availability", "AVAILABLE");
  if (counts.some((r) => r.error) || available.error)
    throw new Error("Falha ao carregar indicadores.");
  return {
    new: counts[0].count ?? 0,
    assigned: counts[1].count ?? 0,
    progress: counts[2].count ?? 0,
    closed: (counts[3].count ?? 0) + (counts[4].count ?? 0),
    available: available.count ?? 0,
  };
}
export async function history(page = 1, leadId?: string) {
  const db = await createClient();
  let request = db
    .from("lead_events")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (leadId) request = request.eq("lead_id", leadId);
  const { data, count, error } = await request.range(
    (page - 1) * 25,
    page * 25 - 1,
  );
  if (error) throw new Error("Falha ao carregar histórico.");
  return { events: data, total: count ?? 0 };
}
export function pageNumber(value: string | undefined) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 100000 ? n : 1;
}
