# Atendimento humano por conversa — revisão local

Auditoria integral de 06/12/2026 concluída sobre o SHA-256 `5880899ae71bb5e4c310f519818349559f6fc6e2fdc9cc3941f8ec5b7d50890a`: [AUDIT_MIGRATION017.md](AUDIT_MIGRATION017.md). Nenhum novo bloqueador identificado na 017. Inclui comparação nativa de upgrade, dados/catálogos e duas provas TCP adicionais de identidade em begin. Aprovação técnica não autoriza aplicação remota ou transporte.

## Revisão atual — 017 completa, 06/12/2026

Após a auditoria complementar, o usuário autorizou avançar para a correção local dos conflitos restantes. A migration 017 **ainda não aplicada** agora substitui oito funções da 016, alterando somente os **13 raises explícitos de 40001 para PT409**: um de revisão, quatro de identidade (helpers e begin) e oito de claim/dispatch/resultado. Os nomes/assinaturas, condições, locks, operações SQL, ACLs/OIDs e SECURITY DEFINER/search_path permanecem iguais. Nenhuma captura de exceção foi introduzida: erros de serialização genuínos do PostgreSQL não são reclassificados.

A alteração fica em `202612060017_whatsapp_handoff_revision_conflict.sql`, na branch local `phase-human-handoff-conflict-review`. Migrations 001–016 preservadas. Não há commit/push, dry-run, db push, deploy, tag ou alteração remota decorrente desta revisão. As seções seguintes registram o diagnóstico e o escopo inicial, agora ampliado por esta seção.

### Contrato e proteção preservados

- Revisão/identidade/claim incompatíveis retornam HTTP 409/PT409. O chamador precisa observar o estado atual; não repetir automaticamente a mesma requisição.
- begin continua recusando token revogado, lease expirado, dispatch iniciado e identidade alterada. As mesmas guardas continuam antes de marcar dispatch; nenhum provider foi conectado aos testes.
- accept/fail continuam recusando confirmação impossível; dispatch, tokens, attempts e evidência permanecem intactos após rollback. RECOVERY_REQUIRED no worker e RECONCILIATION_REQUIRED no banco não autorizam reenvio.
- Helpers continuam privados. ADMIN/AGENT/anon não executam as cinco RPCs técnicas; service_role não executa o controle de handoff. Nenhuma permissão nova.
- Store e worker não exigem mudança: o store rejeita erro RPC e o worker preserva a política de recuperação. Nenhuma mudança de lógica comercial ou de transporte.

### Provas da revisão ampliada

O teste de upgrade 016→017 compara integralmente registros e catálogo (OID, ACL, source, SECURITY DEFINER e search_path), exigindo exatamente oito corpos modificados apenas pela substituição dos 13 códigos. Banco novo continua coberto por 001→017.

A suíte HTTP real local usa PostgREST 14.18 e PostgreSQL 17.11, JWTs exclusivamente sintéticos e instrumentação local não transacional para contar entradas SQL. Agora contém **31 cenários**, incluindo os sete originais e 24 técnicos: negações por papel nas cinco RPCs, tokens inválidos, confirmação/falha antes de begin, lease expirado, token revogado por HUMAN e supersede, begin repetido, persistência após lease expirado e resultado em reconciliação. Cada rejeição de conflito exige HTTP 409/PT409, uma entrada SQL, snapshot inalterado e nenhum backend ativo remanescente. Chamadas recusadas por grant exigem zero entradas SQL.

O cenário de begin repetido preserva exatamente um evento DISPATCH_STARTED local. O cenário de lease expirado após begin mantém a evidência, e recuperação local coloca o job em RECONCILIATION_REQUIRED; accept/fail subsequentes são recusados sem reenvio. Nenhuma mensagem OUTBOUND ou chamada Meta é criada nessa suíte HTTP. Barreiras de identidade/locks e concorrência real permanecem nas seis suítes TCP anteriores, com expectativas atualizadas para PT409.

Resultados finais: **650 testes em 31 arquivos e 114 cenários PostgreSQL nativos aprovados** (31 HTTP e 83 regressões). Lint, typecheck, build, format e format:check com exit 0. Catálogo local após 001→017: zero raises explícitos 40001 na aplicação. Detalhes em [VALIDATION.md](VALIDATION.md). Esses testes não substituem login Supabase Auth, homologação remota ou prova de entrega WhatsApp. O harness remoto permanece bloqueado até revisão e aplicação autorizadas; nenhum transporte será ativado nesta etapa.

---

## Correção 017 — conflito de revisão e PostgREST (06/12/2026)

Branch local `phase-human-handoff-conflict-review`, base `775a85c197d4bb46db24eb439495850b542deb2d`. A 016 foi aplicada e o código publicado com autorização anterior; a homologação foi suspensa no teste remoto de revisão obsoleta. A seção de 03/12 abaixo permanece como histórico da correção de locks. **Esta 017 não foi aplicada, publicada ou homologada remotamente.**

### Diagnóstico e contenção

A RPC usava `40001` para rejeitar uma revisão esperada antiga. Esse SQLSTATE representa falha de serialização, não um conflito permanente da requisição. No staging com PostgREST **14.18**, a execução Auth ADMIN parou nesse teste; consultas sucessivas identificaram sessões repetindo a RPC. O Supabase [documenta o loop de retries de 40001 no PostgREST 14](https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b). As duas sessões identificadas foram encerradas com autorização específica; conferência posterior confirmou ausência da atividade e preservação integral dos históricos.

Limitação da evidência original: o harness interrompido não persistiu o código/status HTTP da resposta nem o registro parcial ADMIN. Não se afirma que o cliente recebeu 40001. A versão, a função instalada e a atividade reiterada foram observadas separadamente. Não houve repetição remota deliberada para reproduzir o loop.

### Alteração mínima

`202612060017_whatsapp_handoff_revision_conflict.sql` faz CREATE OR REPLACE da RPC existente, alterando **somente** o código da rejeição de revisão de `40001` para `PT409`. O contrato HTTP passa a 409. Nenhuma alteração na ordem account SHARE → conversation UPDATE → automation → jobs, revalidação de identidade, require_admin, auth.uid, grants, RLS, estados, drafts ou eventos. A versão aplicada da 016 permanece intacta.

A Server Action reconhece PT409 e apresenta a mensagem controlada para atualizar a página. O tratamento de apresentação de 40001 continua por compatibilidade; não há retry de aplicação. Testes verificam uma única chamada RPC e nenhuma revalidação em erro.

### Provas permanentes

- Banco novo: suíte existente carrega 001→017 e mantém os casos de autorização, rollback, pausa/retomada, fencing e replay.
- Upgrade 016→017: dados completos, OIDs, ACLs, SECURITY DEFINER, search_path e demais funções intactos; somente o corpo da RPC tem a troca exata do código; repetição mantém auditoria e revisão, conflito retorna PT409.
- `pnpm test:handoff:http`: PostgreSQL nativo local + executável oficial PostgREST. Exige `OUTBOUND_TEST_DATABASE_URL` loopback/banco vazio e `POSTGREST_TEST_BINARY`; não carrega `.env.local`. JWTs HMAC são fictícios e exclusivos desse processo, não sessões Supabase Auth.
- Uma sequência não transacional, instrumentada apenas na cópia local da função, conta entradas SQL mesmo quando há rollback. Uma requisição de revisão obsoleta deve responder HTTP 409/PT409, entrar uma única vez, preservar todos os dados e deixar zero backends ativos da role de teste. Não há retry do cliente ou repetição da requisição de conflito. O timeout de 3s é limite de falha do teste, não mitigação do bug.
- HTTP também cobre pausa, retry idempotente, retomada, AGENT negado antes da revisão, anon/service_role sem EXECUTE, RLS técnica e validação inválida preservada.
- As seis suítes PostgreSQL de concorrência e barreiras da revisão anterior são reexecutadas. Resultados em VALIDATION.md.

### Inventário separado dos outros 40001

Resultado local da correção: **650/650 testes em 31 arquivos**, **90/90 cenários PostgreSQL nativos** (7 HTTP PostgREST + 83 regressões anteriores), lint, typecheck e build aprovados. O conflito HTTP respondeu 409/PT409 com uma entrada SQL e nenhum backend ativo remanescente; snapshots integrais preservados. Detalhes em [VALIDATION.md](VALIDATION.md). A correção permanece sem publicação/aplicação remota; a homologação Auth real está pendente.

As definições efetivas ainda contêm 12 raises de 40001, todos herdados da 016. Não foram substituídos automaticamente:

| Função                                  | Raises | Condição / alcance                                                                  |
| --------------------------------------- | -----: | ----------------------------------------------------------------------------------- |
| app_private.lock_whatsapp_conversation  |      1 | Identidade mudou enquanto aguardava lock; helper privado usado também por RPC ADMIN |
| app_private.lock_whatsapp_job           |      1 | Identidade do job mudou durante espera; helper privado                              |
| public.accept_fake_whatsapp_outbound    |      2 | Claim inválido ou confirmação impossível; service_role, FAKE apenas teste           |
| public.fail_whatsapp_outbound_job       |      1 | Tentativa inválida; service_role                                                    |
| public.accept_meta_whatsapp_outbound    |      2 | Claim inválido ou tentativa exige reconciliação; service_role                       |
| public.fail_meta_whatsapp_outbound_job  |      1 | Tentativa exige reconciliação; service_role                                         |
| public.begin_whatsapp_outbound_dispatch |      4 | Identidade alterada, claim expirado/inválido ou dispatch já iniciado; service_role  |

Esses raises explícitos também podem ser interpretados como retentáveis pela versão afetada. A 017 resolve o conflito de revisão reproduzido, **não autoriza transporte/worker e não encerra a auditoria global desses caminhos**. Antes de habilitar outbound, é necessário escopo próprio para revisar os contratos de erros desses endpoints sem enfraquecer fencing ou classificar erros reais do motor como conflitos de negócio. Alterações de identidade por SQL privilegiado permanecem fora do fluxo normal da UI, mas o risco dos helpers é registrado.

### Auditoria complementar dos erros remanescentes — 06/12/2026

Conferência executada carregando 001→017 em banco PGlite local vazio e consultando as definições efetivas em pg_proc, em vez de somar ocorrências históricas das migrations. Resultado: **12 raises explícitos / 7 funções**. Todas continuam SECURITY DEFINER com search_path vazio. Os dois helpers têm EXECUTE negado a anon/authenticated/service_role; as cinco RPCs técnicas permitem somente service_role entre esses papéis. A leitura do catálogo não é prova HTTP nem teste de concorrência. Nenhuma conexão remota nesta auditoria.

**Achado residual P1 para liberação de outbound:** conflitos permanentes de claim/dispatch usam o SQLSTATE de serialização. Não é apenas um cenário de payload inválido artificial: os testes nativos existentes de supersede e pausa revogam o token, e begin com o token antigo retorna 40001. Lease expirado e dispatch já iniciado também não se resolvem repetindo o mesmo pedido. Em PostgREST 14 afetado, esses erros podem manter uma requisição em retries internos, antes de o worker receber a falha controlada. A evidência desta extensão é catálogo, caminhos do código, testes SQL anteriores e o comportamento documentado pelo Supabase; não se afirma ter reproduzido via HTTP o loop de cada RPC técnica.

| Grupo                                                       | Exposição e consequência                                                                                                       | Tratamento a revisar antes de liberar                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| begin: token inválido/expirado ou dispatch iniciado         | Pode ocorrer após pausa/supersede ou atraso normal; worker aguarda a RPC antes de chamar provider                              | Rejeição não retentável; preservar todos os gates e zero provider quando begin falha                                           |
| accept_meta / fail_meta                                     | O POST externo já pode ter ocorrido; erro no registro deixa resultado dependente de reconciliação                              | Rejeição não retentável; manter RECOVERY_REQUIRED e proibição de resend                                                        |
| accept_fake / fail genérico                                 | Caminhos técnicos, inclusive resultado simulado; mesma semântica inadequada de código                                          | Manter contrato de erro explícito, idempotência e evidência; FAKE não é envio real                                             |
| Helpers de identidade e duas guardas de identidade em begin | Mudança concorrente por SQL privilegiado; helpers propagam erro por handoff, conversão, cancelamento, recuperação e resultados | Revalidar identidade continua obrigatório; distinguir rejeição explícita da aplicação de 40001 genuíno emitido pelo PostgreSQL |

O store usa RPCs via cliente Supabase e não trata 40001 especificamente; converte erros em mensagens sanitizadas. O worker não tem loop de retry e retorna RECOVERY_REQUIRED quando begin ou a persistência do resultado falham. Isso protege contra novo send no código, mas **não impede retry interno do PostgREST**, nem prova entrega ou reconciliação concluída. Os controles de acesso reduzem a exposição das RPCs técnicas; não corrigem a semântica do erro.

Os callers diretos encontrados no catálogo são: lock_whatsapp_conversation → lock_whatsapp_job, convert_conversation_to_lead e set_whatsapp_conversation_automation; lock_whatsapp_job → accept_fake, accept_meta, cancel, fail_meta, fail e recover. Não há concessão adicional de privilégio nesta análise. Os campos de identidade não são editáveis pelo fluxo comercial normal.

Recomendação: revisar os 12 raises em uma correção local de escopo explícito antes de liberar worker/outbound, preservando 001–016 e sem captura genérica de erros do motor. A prova deve incluir HTTP real para token revogado, lease expirado, begin repetido e confirmação/falha incompatível, uma entrada SQL por requisição, rollback/evidências preservados, negações por papel e regressão nativa. Não executar essas reproduções contra staging. A 017 atual continua limitada ao conflito de revisão; nenhum outro contrato SQL foi alterado nesta auditoria.

Referências conferidas em 06/12/2026: [Supabase — retries de 40001](https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b), [PostgREST 14 — códigos HTTP personalizados](https://docs.postgrest.org/en/v14/references/errors.html).

Sem novo db push/dry-run, merge, push, tag, deploy, alteração de transporte/credenciais ou chamada Meta nesta correção local. O estado remoto continua com a 016; a homologação real permanece pendente.

---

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
