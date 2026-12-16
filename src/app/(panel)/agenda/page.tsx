import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { appointments } from "@/lib/agenda";
import { pageNumber } from "@/lib/data";
import { dateTime } from "@/lib/utils";
import { bucketLabels } from "@/domain/agenda";
import { PageHeader } from "@/components/page-header";
import { Reminders } from "@/components/reminders";
import { Pagination } from "@/components/pagination";

export default async function Agenda({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; page?: string }>;
}) {
  const actor = await requireActor();
  const { period, page: raw } = await searchParams;
  const bucket =
    period === "OVERDUE" || period === "TODAY" || period === "UPCOMING"
      ? period
      : undefined;
  const page = pageNumber(raw);
  const { items, total } = await appointments(page, bucket);
  return (
    <>
      <PageHeader
        title="Agenda de retornos"
        description="Horário de Brasília. Hoje mostra o restante do dia. Prazos vencidos aparecem em Atrasados."
        action={
          <Link href="/leads" className="text-link">
            Abrir leads para agendar →
          </Link>
        }
      />
      <Reminders agenda active={bucket} />
      <section className="panel">
        <div className="panel-heading">
          <h2>
            {bucket ? bucketLabels[bucket] : "Todos os retornos pendentes"}
          </h2>
        </div>
        {!items.length ? (
          <div className="empty">
            <h3>
              {page > 1
                ? "Sem registros nesta página"
                : "Nenhum retorno neste período"}
            </h3>
            <p>
              Para marcar um contato, abra a ficha de um lead em andamento ou
              ainda aberto.
            </p>
            <Link className="text-link" href="/agenda">
              Ver toda a agenda
            </Link>
          </div>
        ) : (
          <ol>
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  className="agenda-item"
                  href={"/leads/" + item.lead_id + "#retornos"}
                >
                  <div>
                    <span className={"return-tag " + item.bucket}>
                      {item.bucket === "OVERDUE"
                        ? "Atrasado"
                        : item.bucket === "TODAY"
                          ? "Hoje"
                          : "Próximo"}
                    </span>
                    <time
                      dateTime={item.due_at}
                      className="block mt-2 font-semibold"
                    >
                      {dateTime(item.due_at)}
                    </time>
                  </div>
                  <div>
                    <strong>{item.lead_name}</strong>
                    <p className="mt-1 whitespace-pre-wrap">{item.purpose}</p>
                    {actor.profile.role === "ADMIN" && (
                      <p className="muted text-xs mt-2">
                        {item.owner_name ?? "Sem responsável · Administração"}
                      </p>
                    )}
                  </div>
                  <span className="text-link">Ver retorno →</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
        <Pagination
          page={page}
          total={total}
          base="/agenda"
          params={bucket ? { period: bucket } : {}}
        />
      </section>
    </>
  );
}
