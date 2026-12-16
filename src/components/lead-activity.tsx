import { randomUUID } from "node:crypto";
import { ActionForm } from "./action-form";
import { Field } from "./fields";
import { recordActivity } from "@/app/actions/agenda";
import {
  bucketLabels,
  localInput,
  type Activity,
  type Appointment,
} from "@/domain/agenda";
import { dateTime } from "@/lib/utils";

const forms = {
  INTERACTION: [
    "Registrar interação",
    "O que foi conversado?",
    "Registrar interação",
  ],
  SCHEDULE: ["Agendar retorno", "Objetivo do contato", "Agendar retorno"],
  RESCHEDULE: ["Reagendar", "Objetivo do contato", "Salvar novo prazo"],
  COMPLETE: ["Concluir retorno", "Resultado do contato", "Concluir retorno"],
  CANCEL: [
    "Cancelar retorno",
    "Motivo do cancelamento",
    "Confirmar cancelamento",
  ],
};
function ActivityForm({
  leadId,
  action,
  pending,
}: {
  leadId: string;
  action: Activity;
  pending?: Appointment;
}) {
  const [title, label, submit] = forms[action];
  return (
    <details className="return-form">
      <summary>{title}</summary>
      <ActionForm
        action={recordActivity}
        requestId={randomUUID()}
        label={submit}
        destructive={action === "CANCEL"}
      >
        <input type="hidden" name="lead_id" value={leadId} />
        <input type="hidden" name="action" value={action} />
        {pending && (
          <>
            <input type="hidden" name="followup_id" value={pending.id} />
            <input
              type="hidden"
              name="expected_revision"
              value={pending.revision}
            />
          </>
        )}
        {(action === "SCHEDULE" || action === "RESCHEDULE") && (
          <Field
            type="datetime-local"
            name="due_local"
            label="Data e hora de Brasília"
            required
            defaultValue={pending ? localInput(pending.due_at) : undefined}
          />
        )}
        <label className="field">
          <span>{label}</span>
          <textarea
            name="note"
            required
            maxLength={500}
            defaultValue={
              action === "RESCHEDULE" ? pending?.purpose : undefined
            }
          />
        </label>
      </ActionForm>
    </details>
  );
}
export function LeadActivity({
  leadId,
  pending,
}: {
  leadId: string;
  pending: Appointment | null;
}) {
  return (
    <section key={leadId} className="panel" id="retornos">
      <div className="panel-heading">
        <h2>Contatos e retornos</h2>
      </div>
      <div className="panel-body">
        {pending ? (
          <div key={pending.id + ":" + pending.revision}>
            <div className="mb-4">
              <span className={"return-tag " + pending.bucket}>
                {pending.bucket === "OVERDUE"
                  ? "Atrasado"
                  : pending.bucket === "UPCOMING"
                    ? "Próximo"
                    : bucketLabels.TODAY}
              </span>
              <strong className="block mt-2 text-sm">
                {dateTime(pending.due_at)} · Brasília
              </strong>
              <p className="text-sm mt-1 whitespace-pre-wrap">
                {pending.purpose}
              </p>
            </div>
            {(["COMPLETE", "RESCHEDULE", "CANCEL"] as const).map((action) => (
              <ActivityForm
                key={action}
                action={action}
                pending={pending}
                leadId={leadId}
              />
            ))}
          </div>
        ) : (
          <>
            <p className="muted text-sm mb-3">Nenhum retorno pendente.</p>
            <ActivityForm action="SCHEDULE" leadId={leadId} />
          </>
        )}
        <ActivityForm action="INTERACTION" leadId={leadId} />
      </div>
    </section>
  );
}
