import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/lib/auth";
import { linkingLead } from "@/lib/clients";
import { ClientForm } from "@/components/client-forms";
import { PageHeader } from "@/components/page-header";
export default async function CreateClient({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string }>;
}) {
  const actor = await requireActor();
  if (actor.profile.role !== "ADMIN") notFound();
  const lead = await linkingLead((await searchParams).lead, true);
  return (
    <>
      <PageHeader
        title="Cadastrar cliente"
        description={
          lead
            ? "Dados sugeridos pela oportunidade. O vínculo será confirmado separadamente na próxima tela."
            : "Crie uma ficha independente das oportunidades."
        }
        action={
          <Link
            className="text-link"
            href={lead ? "/clients?lead=" + lead.id : "/clients"}
          >
            ← Voltar à lista
          </Link>
        }
      />
      <section className="panel max-w-3xl">
        <div className="panel-body">
          <ClientForm lead={lead} />
        </div>
      </section>
    </>
  );
}
