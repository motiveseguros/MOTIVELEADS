import Link from "next/link";
import { randomUUID } from "node:crypto";
import type { Client, Lead } from "@/domain/types";
import { ActionForm } from "./action-form";
import { ContactFields } from "./lead-fields";
import { linkClient, saveClient } from "@/app/actions/clients";
type Candidate = Pick<
  Lead,
  "id" | "revision" | "phone" | "name" | "email" | "city" | "state"
>;

export function ClientForm({
  client,
  lead,
}: {
  client?: Client;
  lead?: Candidate | null;
}) {
  return (
    <ActionForm
      key={client?.revision ?? lead?.id}
      requestId={randomUUID()}
      action={saveClient}
      label={client ? "Salvar alterações" : "Cadastrar cliente"}
    >
      {client && (
        <>
          <input name="client_id" type="hidden" value={client.id} />
          <input
            name="expected_revision"
            type="hidden"
            value={client.revision}
          />
        </>
      )}
      {lead && <input name="lead_id" type="hidden" value={lead.id} />}
      <ContactFields contact={client ?? lead ?? undefined} />
      <div className="muted text-sm">
        <p>
          Se o telefone ou e-mail já estiver cadastrado,{" "}
          <Link className="text-link" target="_blank" href="/clients">
            consulte os clientes em outra aba
          </Link>{" "}
          antes de prosseguir.
        </p>
        <label className="flex gap-2 mt-3 items-start">
          <input className="mt-1" type="checkbox" name="confirm_shared" />
          Conferi os cadastros e confirmo que pessoas diferentes compartilham
          este contato.
        </label>
      </div>
    </ActionForm>
  );
}
export function ClientLinkForm({
  client,
  lead,
  link,
}: {
  client: Client;
  lead: Candidate;
  link: boolean;
}) {
  return (
    <ActionForm
      key={lead.id + ":" + lead.revision + ":" + client.revision}
      action={linkClient}
      label={link ? "Vincular cliente" : "Desvincular cliente"}
      destructive={!link}
    >
      <input name="lead_id" type="hidden" value={lead.id} />
      <input name="client_id" type="hidden" value={client.id} />
      <input name="expected_revision" type="hidden" value={lead.revision} />
      <input name="client_revision" type="hidden" value={client.revision} />
      <input name="operation" type="hidden" value={link ? "link" : "unlink"} />
      <label className="flex gap-2 items-start text-sm">
        <input className="mt-1" name="confirmed" type="checkbox" required />
        {link
          ? "Confirmo que é a mesma pessoa. O responsável pela oportunidade terá acesso à ficha deste cliente."
          : "Confirmo a remoção apenas do vínculo. As duas fichas serão preservadas."}
      </label>
    </ActionForm>
  );
}
