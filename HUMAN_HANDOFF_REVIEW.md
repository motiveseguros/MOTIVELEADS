# Atendimento humano por conversa — revisão local

Data: 03/12/2026. Branch: phase-human-handoff-review. Base: 88be54bcfbca2e26bca06f1abb562ef803e827ba. Preview bloqueado; sem publicação, tag, migration remota ou envio.

## Comportamento

ADMIN pode pausar a automação de uma conversa aberta. Inbounds continuam persistidos, mas a coleta não avança. Jobs ainda sem dispatch são cancelados com HUMAN_HANDOFF; token e lease são revogados na mesma transação, mantendo attempts e evidências. Uma tentativa já iniciada não é desfeita.

Retomar requer conversa aberta sem lead, intake ACTIVE ou inexistente e nenhuma tentativa PROCESSING/RECONCILIATION_REQUIRED. A revisão esperada protege abas antigas e a repetição da mesma transição não duplica eventos. A fronteira de drafts impede replay; mensagens recebidas durante a pausa não são reaplicadas. O próximo inbound inédito apenas prepara novamente a pergunta da etapa atual; o seguinte pode responder.

Modo da conversa é independente de LIVE/provider/execução. Não ativa conta, worker ou envio. Não implementa coexistência, sincronização com celular, importação de histórico, BSUID ou onboarding. O número em uso não foi alterado.

## Banco e autorização

A nova migration 202612020016_whatsapp_human_handoff.sql adiciona:

- whatsapp_conversation_automation: modo, revisão, fronteira, espera por inbound, autor e horário.
- whatsapp_automation_events: auditoria append-only pelas RPCs, com conversa, autor, ação, revisão, fronteira e horário.
- set_whatsapp_conversation_automation(uuid,text,integer): EXECUTE somente authenticated, com require_admin antes de qualquer leitura/retorno e autor auth.uid.
- Motivo de cancelamento HUMAN_HANDOFF.

Substitui quatro funções internas na própria 016: process_whatsapp_intake, complete_whatsapp_intake, whatsapp_job_is_current e enqueue_new_whatsapp_draft. A validade compartilhada é reavaliada pelas RPCs claim/begin existentes. Todas mantêm SECURITY DEFINER/search_path vazio e nenhum EXECUTE de API.

Novas tabelas: SELECT autenticado com RLS ADMIN, sem DML direto para anon/authenticated/service_role. AGENT responsável continua acessando somente dados comerciais permitidos. Migrations 001–015 não foram alteradas.

Lock: conversation → automation → jobs. Nenhum lock de conta é adquirido depois da conversa. Estado, cancelamentos e auditoria são atômicos. Erro na auditoria reverte a pausa inteira; erro na criação da nova pergunta reverte inbound, turno, flag de retomada e enqueue.

## Arquivos desta revisão

- Banco: supabase/migrations/202612020016_whatsapp_human_handoff.sql.
- Domínio/tipos: src/domain/whatsapp-automation.ts, src/domain/whatsapp-outbound.ts, src/lib/database.types.ts.
- Servidor: src/app/actions/whatsapp-automation.ts, src/lib/whatsapp/automation-queries.ts.
- UI: src/components/whatsapp-automation-panel.tsx, src/components/whatsapp-intake-panel.tsx, src/app/(panel)/conversations/[id]/page.tsx.
- Testes novos: tests/whatsapp-human-handoff.test.ts, tests/whatsapp-human-handoff-upgrade.test.ts, tests/whatsapp-human-handoff-concurrency.mjs, tests/whatsapp-automation-action.test.ts, tests/whatsapp-automation-ui.test.ts.
- Testes ajustados: tests/whatsapp-intake-ui.test.ts, tests/whatsapp-ui.test.ts, tests/conversation-conversion-ui.test.ts. Mocks incluem a nova consulta ADMIN; a prova de escape distingue conteúdo externo do script de formulário gerado pelo React.
- Configuração/documentação: package.json, vercel.json, README.md, AGENTS.md, VALIDATION.md e este relatório.

## Verificação e limites

Resultados finais em [VALIDATION.md](VALIDATION.md). PostgreSQL 17.11 local: 13 cenários novos e 42 de regressão, todos aprovados, com conexões independentes. PGlite cobre criação completa e upgrade 015→016; não é usado como prova de concorrência.

Sem chamadas Meta nos testes. Recibos/wamids usados nas fixtures são sintéticos, somente locais. Não há credencial nova ou alteração de .env.local.

Pendências antes de qualquer liberação: revisão do diff/016, autorização para aplicação, homologação real Auth/PostgREST/UI. Não declarar coexistência ou entrega do número oficial homologadas. A pausa só controla operações que passam por este banco; não cancela um POST cujo begin já venceu. Mensagens inéditas recebidas depois da retomada seguem a ordem de processamento existente, sem reordenação retroativa por timestamp.
