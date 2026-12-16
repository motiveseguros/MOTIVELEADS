import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { catalog } from "@/lib/data";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { LeadFields } from "@/components/lead-fields";
import { createLead } from "@/app/actions/leads";
export default async function CreateLead() {
  const actor = await requireActor();
  if (actor.profile.role !== "ADMIN") notFound();
  const products = (await catalog()).filter((p) => p.active);
  return (
    <>
      <PageHeader
        title="Cadastrar lead"
        description="Registre uma oportunidade. A atribuição será feita no próximo passo."
        action={
          <Link href="/leads" className="text-link">
            ← Voltar aos leads
          </Link>
        }
      />
      <section className="panel max-w-3xl">
        <div className="panel-body">
          <ActionForm
            action={createLead}
            label="Criar oportunidade"
            requestId={randomUUID()}
          >
            <LeadFields products={products} />
            {!products.length && (
              <p className="notice error">
                Cadastre um produto ativo antes de criar leads.
              </p>
            )}
          </ActionForm>
        </div>
      </section>
    </>
  );
}
