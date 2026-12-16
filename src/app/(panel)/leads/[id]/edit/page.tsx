import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireActor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { catalog } from "@/lib/data";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { LeadFields } from "@/components/lead-fields";
import { editLead } from "@/app/actions/leads";

export default async function EditLead({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireActor();
  const { id } = await params;
  if (actor.profile.role !== "ADMIN" || !z.uuid().safeParse(id).success)
    notFound();
  const db = await createClient();
  const { data: lead, error } = await db
    .from("leads")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Falha ao carregar a ficha.");
  if (!lead || lead.status === "CLOSED_WON" || lead.status === "CLOSED_LOST")
    notFound();
  const products = (await catalog()).filter(
    (p) => p.active || p.id === lead.product_id,
  );
  return (
    <>
      <PageHeader
        title="Editar ficha"
        eyebrow={"LEAD · " + lead.id.slice(0, 8).toUpperCase()}
        description="O status e o responsável serão mantidos. A alteração ficará registrada no histórico."
        action={
          <Link className="text-link" href={"/leads/" + id}>
            ← Voltar ao lead sem salvar
          </Link>
        }
      />
      <section className="panel max-w-3xl">
        <div className="panel-body">
          <ActionForm
            key={lead.id + ":" + lead.revision}
            action={editLead}
            label="Salvar alterações"
            preserveValues
          >
            <input type="hidden" name="lead_id" value={id} />
            <input
              type="hidden"
              name="expected_revision"
              value={lead.revision}
            />
            <LeadFields products={products} lead={lead} />
            {lead.assigned_employee_id && (
              <p className="muted text-sm">
                Para trocar o produto, o responsável precisa atender a nova
                especialidade.
              </p>
            )}
          </ActionForm>
        </div>
      </section>
    </>
  );
}
