import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { getClient, clientEvents, linkingLead } from "@/lib/clients";
import { listLeads, pageNumber, catalog, team } from "@/lib/data";
import { dateTime } from "@/lib/utils";
import { LeadsTable } from "@/components/leads-table";
import { Pagination } from "@/components/pagination";
import { PageHeader } from "@/components/page-header";
import { ClientForm, ClientLinkForm } from "@/components/client-forms";
const labels = {
  CREATED: "Cadastro criado",
  EDITED: "Dados atualizados",
  LINKED: "Oportunidade vinculada",
  UNLINKED: "Oportunidade desvinculada",
};
export default async function ClientDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lead?: string; page?: string }>;
}) {
  const actor = await requireActor();
  const admin = actor.profile.role === "ADMIN";
  const client = await getClient((await params).id);
  const search = await searchParams;
  const lead = await linkingLead(search.lead, admin);
  const page = pageNumber(search.page);
  const [{ leads, total }, products, { employees }, events] = await Promise.all(
    [
      listLeads(page, undefined, "", client.id),
      catalog(),
      team(),
      admin ? clientEvents(client.id) : [],
    ],
  );
  return (
    <>
      <PageHeader
        eyebrow={"CLIENTE · " + client.id.slice(0, 8).toUpperCase()}
        title={client.name}
        description={"Cadastro de " + dateTime(client.created_at)}
        action={
          <Link
            className="text-link"
            href={lead ? "/clients?lead=" + lead.id : "/clients"}
          >
            ← Voltar aos clientes
          </Link>
        }
      />
      <div className="space-y-6">
        <section className="panel">
          <div className="panel-heading">
            <h2>Dados de contato</h2>
          </div>
          <div className="panel-body">
            <dl className="details">
              <div>
                <dt>Telefone</dt>
                <dd>{client.phone}</dd>
              </div>
              <div>
                <dt>E-mail</dt>
                <dd>{client.email ?? "Não informado"}</dd>
              </div>
              <div>
                <dt>Localidade</dt>
                <dd>
                  {[client.city, client.state].filter(Boolean).join(" / ") ||
                    "Não informada"}
                </dd>
              </div>
            </dl>
            {admin && !lead && (
              <details className="return-form mt-5">
                <summary>Editar cliente</summary>
                <p className="muted text-sm mb-4">
                  Os dados registrados nas oportunidades serão preservados.
                </p>
                <ClientForm client={client} />
              </details>
            )}
          </div>
        </section>
        {lead && (
          <section className="panel">
            <div className="panel-heading">
              <h2>Confirmar vínculo com a oportunidade</h2>
            </div>
            <div className="panel-body space-y-4">
              <p className="wrap-anywhere">
                {lead.name} · {lead.phone} · {lead.email || "Sem e-mail"} ·{" "}
                {lead.id.slice(0, 8).toUpperCase()}
              </p>
              <ClientLinkForm link client={client} lead={lead} />
            </div>
          </section>
        )}
        <section className="panel">
          <div className="panel-heading">
            <h2>Oportunidades vinculadas</h2>
            <span className="muted text-xs">{total} visíveis</span>
          </div>
          {leads.length ? (
            <LeadsTable
              leads={leads}
              products={products}
              employees={employees}
            />
          ) : (
            <div className="empty">
              <p>
                {admin
                  ? "Abra um lead e escolha Vincular cliente para associar uma oportunidade."
                  : "Nenhuma oportunidade visível."}
              </p>
            </div>
          )}
          <Pagination
            page={page}
            total={total}
            base={"/clients/" + client.id}
            params={lead ? { lead: lead.id } : {}}
          />
        </section>
        {admin && (
          <section className="panel">
            <div className="panel-heading">
              <h2>Últimos registros do cliente</h2>
            </div>
            <ol className="panel-body space-y-4">
              {events.map((event) => (
                <li key={event.id} className="text-sm">
                  <strong>{labels[event.action]}</strong>{" "}
                  {event.lead_id && (
                    <Link
                      className="text-link"
                      href={"/leads/" + event.lead_id}
                    >
                      · {event.lead_id.slice(0, 8).toUpperCase()}
                    </Link>
                  )}
                  {event.shared_contact_confirmed && (
                    <p>Contato compartilhado confirmado</p>
                  )}
                  <p className="muted text-xs">
                    {employees.find((e) => e.profile_id === event.actor_id)
                      ?.name ?? "Administração"}{" "}
                    · {dateTime(event.created_at)}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </>
  );
}
