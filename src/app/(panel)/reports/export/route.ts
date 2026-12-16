import { requireActor } from "@/lib/auth";
import { commercialReport } from "@/lib/reports";
import { parseFilters, reportCsv } from "@/domain/reports";
export async function GET(request: Request) {
  const actor = await requireActor();
  const params = new URL(request.url).searchParams;
  const parsed = parseFilters(Object.fromEntries(params));
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (
    !parsed.success ||
    Array.from(params.keys()).some((key) => params.getAll(key).length > 1)
  )
    return new Response("Filtros inválidos.", { status: 400, headers });
  const f = parsed.data;
  if (
    actor.profile.role !== "ADMIN" &&
    f.employee &&
    f.employee !== actor.employee.id
  )
    return new Response("Acesso negado.", { status: 403, headers });
  try {
    const { lines, scope } = await commercialReport(f);
    return new Response(reportCsv(lines, f, scope), {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="motive-' + f.start + "-" + f.end + '.csv"',
      },
    });
  } catch {
    return new Response("Não foi possível gerar o relatório.", {
      status: 503,
      headers,
    });
  }
}
