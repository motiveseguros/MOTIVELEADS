import type {
  AutomationEvent,
  ConversationAutomation,
} from "@/domain/whatsapp-automation";
import { setConversationAutomation } from "@/app/actions/whatsapp-automation";
import { ActionForm } from "./action-form";
import { dateTime } from "@/lib/utils";

export function WhatsAppAutomationPanel({
  conversationId,
  open,
  hasLead,
  intakeActive,
  state,
  events,
  pendingDispatch,
}: {
  conversationId: string;
  open: boolean;
  hasLead: boolean;
  intakeActive: boolean;
  state: ConversationAutomation | null;
  events: AutomationEvent[];
  pendingDispatch: boolean;
}) {
  const paused = state?.mode === "HUMAN";
  const canChange =
    open && (!paused || (!hasLead && intakeActive && !pendingDispatch));
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>Controle da automação</h2>
      </div>
      <div className="panel-body space-y-4">
        <p className="text-sm font-semibold">
          {paused ? "Pausada · atendimento humano" : "Automação permitida"}
        </p>
        <p className="muted text-xs">
          {paused
            ? "As mensagens continuam sendo recebidas. A coleta e novas respostas preparadas estão pausadas; os dados já coletados são preservados."
            : state?.resume_pending
              ? "Aguardando nova mensagem para perguntar novamente a etapa atual. Mensagens recebidas durante a pausa não serão usadas como respostas."
              : "O envio também depende das permissões de transporte da conta. Este controle não inicia envios."}
        </p>
        {pendingDispatch && (
          <p className="text-sm">
            Há uma tentativa em processamento ou reconciliação. Pausar não
            desfaz um envio já iniciado; a retomada aguarda a resolução dessa
            tentativa.
          </p>
        )}
        {canChange ? (
          <ActionForm
            key={state?.revision ?? 0}
            action={setConversationAutomation}
            label={
              paused ? "Retomar automação" : "Pausar para atendimento humano"
            }
          >
            <input
              type="hidden"
              name="conversation_id"
              value={conversationId}
            />
            <input
              type="hidden"
              name="mode"
              value={paused ? "AUTOMATION" : "HUMAN"}
            />
            <input
              type="hidden"
              name="expected_revision"
              value={state?.revision ?? 0}
            />
            <p className="muted text-xs mb-3">
              {paused
                ? "Retomar não reenviará perguntas antigas. A próxima mensagem do contato receberá uma nova pergunta da etapa atual."
                : "Pausar cancela perguntas que ainda não começaram a ser enviadas."}
            </p>
          </ActionForm>
        ) : (
          <p className="muted text-xs">
            A retomada exige conversa aberta, coleta elegível, ausência de lead
            e de tentativa pendente.
          </p>
        )}
        {events.length > 0 && (
          <ol
            aria-label="Histórico da automação"
            className="space-y-2 text-xs muted"
          >
            {events.map((event) => (
              <li key={event.id}>
                {event.action === "PAUSED"
                  ? "Pausada por ADMIN"
                  : "Retomada por ADMIN"}{" "}
                · {dateTime(event.created_at)}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
