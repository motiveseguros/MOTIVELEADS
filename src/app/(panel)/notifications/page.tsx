import Link from "next/link";
import { CalendarClock, UserRoundPlus, CheckCheck } from "lucide-react";
import { requireActor } from "@/lib/auth";
import { pageNumber } from "@/lib/data";
import { notifications, unreadCount } from "@/lib/notifications";
import { dateTime } from "@/lib/utils";
import { markRead } from "@/app/actions/notifications";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { ActionForm } from "@/components/action-form";
import { AgendaRefresh } from "@/components/agenda-refresh";
import type { CommercialNotification } from "@/domain/types";

function Notice({ item }: { item: CommercialNotification }) {
  const followup = item.kind === "FOLLOWUP";
  const Icon = followup ? CalendarClock : UserRoundPlus;
  return (
    <li className={"notification-item" + (item.read_at ? "" : " unread")}>
      <Icon aria-hidden="true" size={20} />
      <div className="min-w-0 wrap-anywhere">
        <div className="flex gap-2 items-center flex-wrap">
          <strong>
            {followup ? "Retorno comercial" : "Oportunidade atribuída a você"}
          </strong>
          {followup && (
            <span
              className={"return-tag " + (item.overdue ? "OVERDUE" : "TODAY")}
            >
              {item.overdue ? "Atrasado" : "Hoje"}
            </span>
          )}
          {!item.read_at && <span className="return-tag">Não lida</span>}
        </div>
        <p className="mt-1 text-sm">
          {item.lead_name} ·{" "}
          <time dateTime={item.event_at}>{dateTime(item.event_at)}</time>
        </p>
        <Link
          prefetch={false}
          className="text-link inline-block mt-2"
          href={"/leads/" + item.lead_id + (followup ? "#retornos" : "")}
        >
          {followup ? "Ver retorno" : "Abrir oportunidade"} →
        </Link>
      </div>
      {item.read_at ? (
        <span className="muted text-xs">Lida em {dateTime(item.read_at)}</span>
      ) : (
        <ActionForm action={markRead} label="Marcar como lida">
          <input type="hidden" name="lead_id" value={item.lead_id} />
          <input type="hidden" name="notice_key" value={item.notice_key} />
        </ActionForm>
      )}
    </li>
  );
}
export default async function Notifications({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; view?: string }>;
}) {
  await requireActor();
  const params = await searchParams;
  const page = pageNumber(params.page);
  const only = params.view === "unread";
  const [{ items, total }, count] = await Promise.all([
    notifications(page, only),
    only ? null : unreadCount(),
  ]);
  const unread = count ?? total;
  return (
    <>
      <AgendaRefresh />
      <PageHeader
        title="Notificações"
        description="Atribuições que aguardam atendimento e retornos de hoje ou atrasados. A leitura não altera o lead nem conclui o retorno."
        action={
          <Link
            href="/agenda"
            className="text-link inline-flex min-h-10 items-center"
          >
            Abrir agenda →
          </Link>
        }
      />
      <section className="panel">
        <nav className="notification-tabs" aria-label="Filtrar notificações">
          <Link href="/notifications" aria-current={!only ? "page" : undefined}>
            Todas as ativas
          </Link>
          <Link
            href="/notifications?view=unread"
            aria-current={only ? "page" : undefined}
          >
            Não lidas ({unread})
          </Link>
        </nav>
        {items.length ? (
          <ul>
            {items.map((item) => (
              <Notice key={item.lead_id + ":" + item.notice_key} item={item} />
            ))}
          </ul>
        ) : (
          <div className="empty">
            <CheckCheck size={28} />
            <h3>
              {page > 1
                ? "Fim da lista"
                : only
                  ? "Nenhuma notificação não lida"
                  : "Nenhuma notificação ativa"}
            </h3>
            {only || page > 1 ? (
              <Link href="/notifications" className="text-link">
                Ver todas as ativas
              </Link>
            ) : (
              <p>Novas atribuições e retornos pendentes aparecerão aqui.</p>
            )}
          </div>
        )}
        <Pagination
          base="/notifications"
          page={page}
          total={total}
          params={only ? { view: "unread" } : {}}
        />
      </section>
      <p className="muted text-xs mt-4">
        Horário de Brasília. Os avisos saem da lista ao iniciar o atendimento,
        resolver o retorno ou perder a atribuição.
      </p>
    </>
  );
}
