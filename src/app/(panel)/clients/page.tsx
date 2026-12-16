import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { clientList, linkingLead } from "@/lib/clients";
import { pageNumber } from "@/lib/data";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/fields";

export default async function Clients({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; lead?: string }>;
}) {
  const actor = await requireActor();
  const admin = actor.profile.role === "ADMIN";
  const params = await searchParams;
  const lead = await linkingLead(params.lead, admin);
  const q = (params.q ?? lead?.phone ?? "").trim().slice(0, 254);
  const page = pageNumber(params.page);
  const { clients, total } = await clientList(page, q);
  const suffix = lead ? "?lead=" + lead.id : "";
  return (
    <>
      <PageHeader
        title={lead ? "Vincular cliente" : "Clientes"}
        description={
          lead
            ? "Confira os contatos da oportunidade e selecione uma ficha para revisar."
            : "Consulte os cadastros e suas oportunidades comerciais."
        }
        action={
          admin ? (
            <Button asChild>
              <Link href={"/clients/create" + suffix}>Cadastrar cliente</Link>
            </Button>
          ) : undefined
        }
      />
      {lead && (
        <p className="notice mb-4 bg-secondary wrap-anywhere">
          Oportunidade · {lead.name} · {lead.phone} ·{" "}
          <Link className="text-link" href={"/leads/" + lead.id}>
            Voltar sem vincular
          </Link>
        </p>
      )}
      <section className="panel">
        <form className="filters flex-wrap" method="get">
          {lead && <input name="lead" type="hidden" value={lead.id} />}
          <Field
            key={q}
            name="q"
            label="Nome, telefone ou e-mail"
            defaultValue={q}
            maxLength={254}
          />
          <Button variant="outline">Buscar</Button>
          {q && (
            <Link
              className="text-link p-2"
              href={lead ? "/clients" + suffix + "&q=" : "/clients"}
            >
              Limpar busca
            </Link>
          )}
        </form>
        {!clients.length ? (
          <div className="empty">
            <h3>
              {page > 1
                ? "Página sem registros"
                : q
                  ? "Nenhum cliente encontrado"
                  : "Nenhum cliente disponível"}
            </h3>
            <p>
              {q
                ? "Confira a grafia ou pesquise outro contato."
                : admin
                  ? "Cadastre um cliente ou comece pela ficha de um lead."
                  : "Os clientes das oportunidades atribuídas a você aparecerão aqui."}
            </p>
          </div>
        ) : (
          <ul>
            {clients.map((client) => (
              <li key={client.id}>
                <Link
                  className="client-row"
                  href={"/clients/" + client.id + suffix}
                >
                  <div>
                    <strong>{client.name}</strong>
                    <p className="muted text-xs">
                      {[client.city, client.state].filter(Boolean).join(" / ")}
                    </p>
                  </div>
                  <div>
                    {client.phone}
                    <p className="muted text-xs">{client.email}</p>
                  </div>
                  <span className="text-link">
                    {lead ? "Revisar vínculo" : "Abrir ficha"} →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pagination
          base="/clients"
          page={page}
          total={total}
          params={{
            ...(params.q !== undefined ? { q } : {}),
            ...(lead ? { lead: lead.id } : {}),
          }}
        />
      </section>
    </>
  );
}
