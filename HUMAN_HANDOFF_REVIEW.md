# Atendimento humano por conversa — revisão local

Data: 03/12/2026. Branch: phase-human-handoff-review. Base: 88be54bcfbca2e26bca06f1abb562ef803e827ba. Revisão P1 sobre d086664. Somente a branch de revisão é publicada; Preview bloqueado, sem main, tag, migration remota, dry-run ou envio.

## Correção P1 — locks implícitos de foreign keys

O achado foi confirmado em PostgreSQL 17.11, não apenas por leitura. Restaurando localmente a RPC de handoff de d086664 e a ingestão da 015, uma barreira BEFORE INSERT em outbound_events parou a pausa após obter conversation/job e antes da FK. A segunda conexão entrou na ingestão, obteve account UPDATE e esperou a conversa. Ao liberar a barreira, a FK da pausa pediu account KEY SHARE: houve SQLSTATE **40P01**. O cenário original executou uma vez; nenhuma chamada externa.

A revisão anterior verificava concorrentes depois que uma RPC terminava, ainda sem commit. Isso não exercitava o intervalo interno que formava esse ciclo. A nova suíte testa esse intervalo explicitamente.

Correções concentradas na 016, que ainda não foi aplicada:

1. Helpers privados lock_whatsapp_conversation e lock_whatsapp_job leem a identidade sem lock e adquirem **account SHARE → conversation UPDATE → job UPDATE**. Revalidam conta/conversa/contato/draft sob lock e recusam mudança concorrente com 40001. Sem EXECUTE para anon/authenticated/service_role; não são endpoints.
2. Pausa/retomada usam o primeiro helper, seguido de automation e jobs. Cancelamento, recuperação, falhas FAKE/META e aceitação FAKE usavam job → event FK → account; passam a usar o segundo helper. Aceitação META já tinha ordem correta, agora compartilha a revalidação. Begin mantém seu gate/ordem/config e revalida identidade. Conversão manual ganha account SHARE antes da conversa, preservando require_admin, idempotência, lead e auditoria.
3. Ingestão e ativação usam **account NO KEY UPDATE** em vez de UPDATE. Continuam mutuamente exclusivas e incompatíveis com o SHARE dos workers. Esse gate não altera chaves da conta e é compatível com o KEY SHARE implícito de uma FK. É necessário para o encerramento administrativo direto: seu trigger de linha já começa com a conversa bloqueada, portanto adquirir account SHARE nesse trigger apenas deslocaria o deadlock. Não foram removidas constraints, triggers ou auditoria; não há locks globais nem retry.
4. A sobreposição close × inbound revelou também P0002: INSERT ON CONFLICT podia aguardar a conversa antiga e depois não encontrar OPEN. A ingestão agora seleciona/bloqueia/revalida OPEN primeiro e insere somente se nenhuma sobreviver ao lock. O gate da conta serializa os criadores. Após close concorrente, surge uma nova conversa; não há retry, perda de inbound ou reabertura da antiga.

Compatibilidade dos modos fundamentada na [documentação PostgreSQL 17](https://www.postgresql.org/docs/17/explicit-locking.html): NO KEY UPDATE é incompatível com SHARE e consigo mesmo, mas compatível com KEY SHARE. A prova prática está nos testes TCP, inclusive encerramento e workers distintos.

### Ordem final auditada

| Caminho                                 | Ordem relevante                                                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Pausa/retomada                          | leitura de identidade → account SHARE → conversation UPDATE → automation → jobs → eventos/FKs                               |
| Cancelar/recuperar/falhar/aceitar       | leitura de identidade → account SHARE → conversation UPDATE → job UPDATE → evento; META também grava message/pending status |
| Claim/begin                             | account SHARE → conversation UPDATE (SKIP LOCKED no claim) → config SHARE → job UPDATE → evento                             |
| Conversão manual                        | ADMIN → account SHARE → conversation UPDATE → lead/histórico → invalidação/jobs/eventos                                     |
| Ingestão                                | contas NO KEY UPDATE em ordem → contato → conversa UPDATE → mensagem/intake/jobs/eventos                                    |
| Ativação                                | account NO KEY UPDATE → config UPDATE → evento; não bloqueia conversa                                                       |
| Encerramento privilegiado direto        | conversa já bloqueada pelo UPDATE → jobs → FK account KEY SHARE, compatível com o gate da ingestão                          |
| Helpers de intake/expiração/invalidação | executados sob os locks do chamador; continuam privados, sem novos grants                                                   |

FKs para conversation/job/message/contact/profile também foram revisadas. Eventos referenciam o job já bloqueado; a confirmação grava message sob a conversa bloqueada; ingestão e confirmação ficam mutuamente cercadas pelo gate da conta. Nenhuma nova operação de edição/exclusão de identidades ou profiles foi exposta. Transações administrativas externas que pré-bloqueiem filhos antes de chamar as RPCs devem respeitar o mesmo protocolo; não se promete imunidade a sequências arbitrárias de SQL do proprietário.

### Prova nativa adicional

Comando permanente: **pnpm test:handoff:locks**. Usa o mesmo harness local isolado e conexões TCP independentes. Triggers criados somente no banco de teste param a primeira RPC em eventos/FKs ou update da conversa; pg_blocking_pids comprova as arestas de espera antes de liberar a barreira. Triggers de teste não fazem parte da migration.

Os cenários incluem pausa/inbound nas duas ordens; pausa/recuperação e cancelamento nas duas ordens; pausa/aceitação/falha FAKE e META nas duas ordens; retomada/inbound nas duas ordens; cada antigo mutador de job contra inbound; conversão e encerramento antes da invalidação contra inbound; rollback integral da pausa; outro worker avançando antes de a RPC pausada terminar; revalidação de identidade após espera na conta. Não há retry, aumento de timeout ou captura silenciosa de 40P01. Resultados finais em VALIDATION.md.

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

Substitui as quatro funções internas de intake/validade e, nesta correção, dez funções públicas existentes para ordenar/revalidar locks e compatibilizar o encerramento, conforme a tabela acima. CREATE OR REPLACE preserva ACLs; a comparação de upgrade confirma grants anteriores intactos. As funções privadas mantêm SECURITY DEFINER/search_path vazio e nenhum EXECUTE de API.

Novas tabelas: SELECT autenticado com RLS ADMIN, sem DML direto para anon/authenticated/service_role. AGENT responsável continua acessando somente dados comerciais permitidos. Migrations 001–015 não foram alteradas.

Estado, cancelamentos e auditoria continuam atômicos. Erro na auditoria reverte a pausa inteira; erro na criação da nova pergunta reverte inbound, turno, flag de retomada e enqueue. A ordem incompleta descrita em d086664 foi substituída pela ordem que inclui os locks de FK acima.

## Arquivos desta revisão

- Banco: supabase/migrations/202612020016_whatsapp_human_handoff.sql.
- Domínio/tipos: src/domain/whatsapp-automation.ts, src/domain/whatsapp-outbound.ts, src/lib/database.types.ts.
- Servidor: src/app/actions/whatsapp-automation.ts, src/lib/whatsapp/automation-queries.ts.
- UI: src/components/whatsapp-automation-panel.tsx, src/components/whatsapp-intake-panel.tsx, src/app/(panel)/conversations/[id]/page.tsx.
- Testes novos: tests/whatsapp-human-handoff.test.ts, tests/whatsapp-human-handoff-upgrade.test.ts, tests/whatsapp-human-handoff-concurrency.mjs, tests/whatsapp-automation-action.test.ts, tests/whatsapp-automation-ui.test.ts.
- Correção P1: tests/whatsapp-handoff-lock-order.mjs e verificação adicional dos grants dos helpers no teste de upgrade; SQL somente na 016. UI e contratos funcionais não mudaram nesta correção.
- Testes ajustados: tests/whatsapp-intake-ui.test.ts, tests/whatsapp-ui.test.ts, tests/conversation-conversion-ui.test.ts. Mocks incluem a nova consulta ADMIN; a prova de escape distingue conteúdo externo do script de formulário gerado pelo React.
- Configuração/documentação: package.json, vercel.json, README.md, AGENTS.md, VALIDATION.md e este relatório.

## Verificação e limites

Resultados finais em [VALIDATION.md](VALIDATION.md). Além dos 13 cenários de handoff e 42 anteriores, a revisão P1 acrescenta barreiras intermediárias TCP. PGlite cobre criação completa e upgrade 015→016; não é usado como prova de concorrência.

Sem chamadas Meta nos testes. Recibos/wamids usados nas fixtures são sintéticos, somente locais. Não há credencial nova ou alteração de .env.local.

Pendências antes de qualquer liberação: revisão do diff/016, autorização para aplicação, homologação real Auth/PostgREST/UI. Não declarar coexistência ou entrega do número oficial homologadas. A pausa só controla operações que passam por este banco; não cancela um POST cujo begin já venceu. Mensagens inéditas recebidas depois da retomada seguem a ordem de processamento existente, sem reordenação retroativa por timestamp.
