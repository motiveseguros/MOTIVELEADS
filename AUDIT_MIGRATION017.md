# Auditoria integral da migration 017

Data: 06/12/2026. Escopo: correção local de conflitos do Human Handoff e outbox. Branch `phase-human-handoff-conflict-review`, base `775a85c197d4bb46db24eb439495850b542deb2d`; alterações ainda sem commit/publicação.

**Parecer: aprovada tecnicamente para preparação de revisão/preflight e eventual dry-run autorizado. Nenhum defeito P0/P1/P2/P3 novo identificado no conteúdo auditado da 017. Não autoriza aplicação remota, publicação, transporte ou envio.**

Arquivo auditado: `supabase/migrations/202612060017_whatsapp_handoff_revision_conflict.sql`.

SHA-256: `5880899ae71bb5e4c310f519818349559f6fc6e2fdc9cc3941f8ec5b7d50890a`.

## Método e resultado estrutural

Foi comparado cada CREATE OR REPLACE com sua definição exata na 016. O resultado contém oito funções e **somente 13 trocas de errcode='40001' por errcode='PT409'**. Fora das funções há apenas comentários: nenhum INSERT/UPDATE/DELETE executado pela migration, backfill, GRANT/REVOKE, alteração de tabela, trigger, constraint ou policy. As migrations 001–016 foram comparadas byte a byte com Git `775a85c` e permanecem idênticas.

Além da comparação textual e da revisão das condições/locks, foi executado upgrade **001→016→017 em PostgreSQL nativo 17.11 local**, com dados sintéticos anteriores, em uma transação. Foi comparado o catálogo completo de funções (incluindo OID, proprietário, atributos, ACL e source), relações, constraints, políticas RLS e triggers. Somente os 13 códigos nos corpos das oito funções mudaram. As demais propriedades e todos os registros comparados permaneceram idênticos.

Não foram modificados os arquivos SQL/TS da implementação durante esta auditoria. As provas adicionais foram executadas por scripts de auditoria no diretório de trabalho, sem conexão ao Supabase remoto.

## Os 13 conflitos

Todos continuam abortando a operação; não foram convertidos em sucesso ou retorno silencioso. A mudança diferencia uma rejeição explícita da aplicação de uma falha de serialização genuína do PostgreSQL. Nenhum handler captura/reclassifica erros do motor.

| ID  | Função / condição preservada                               | Evidência                                                           |
| --- | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| C01 | lock_whatsapp_conversation: conta mudou durante espera     | Barreira TCP da suíte de locks, comparação exata do SQL             |
| C02 | lock_whatsapp_job: identidade/associação mudou             | Barreira TCP da suíte de locks, comparação exata do SQL             |
| C03 | set_whatsapp_conversation_automation: revisão obsoleta     | HTTP 409/PT409; uma entrada RPC; snapshots preservados              |
| C04 | accept_fake: claim inválido                                | HTTP técnico, token inválido                                        |
| C05 | accept_fake: estado/dispatch/lease não permite confirmação | HTTP antes de begin e após expiração                                |
| C06 | fail genérico: tentativa inválida                          | HTTP token inválido, antes de begin e lease expirado                |
| C07 | fail_meta: tentativa exige reconciliação                   | HTTP token inválido, antes de begin, lease expirado e reconciliação |
| C08 | accept_meta: claim inválido                                | HTTP técnico, token inválido                                        |
| C09 | accept_meta: estado/validade/dispatch/lease incompatível   | HTTP antes de begin, lease expirado e reconciliação                 |
| C10 | begin: identidade da conversa mudou                        | Prova TCP adicional desta auditoria, espera intermediária observada |
| C11 | begin: identidade do job mudou                             | Prova TCP adicional desta auditoria, espera intermediária observada |
| C12 | begin: claim expirado/inválido                             | HTTP expiração, token inválido e revogação por HUMAN/supersede      |
| C13 | begin: dispatch já iniciado                                | HTTP repetição recusada; um único DISPATCH_STARTED preservado       |

As provas adicionais C10/C11 usaram duas conexões TCP independentes. Uma manteve o lock da conta, a outra iniciou begin e bloqueou; pg_blocking_pids comprovou a espera antes da alteração privilegiada de identidade e commit da fixture. Cada begin retornou PT409 com a mensagem específica esperada, sem alterar eventos ou marcadores do job. São testes locais de manutenção privilegiada, não permissões concedidas à API. Não houve retry ou ampliação de timeout.

## Locks e atomicidade

| Caminho            | Ordem preservada                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Helper de conversa | Leitura sem lock → account SHARE → conversation UPDATE → revalidação                                                |
| Helper de job      | Leitura sem lock → helper de conversa → job UPDATE → revalidação                                                    |
| Handoff            | ADMIN → helper de conversa → automation UPDATE → jobs em draft_sequence → auditoria/FKs                             |
| begin              | Leitura de identidade → account SHARE → conversation UPDATE → config SHARE → job UPDATE → guardas → dispatch/evento |
| accept/fail        | Helper de job → mutações e auditoria; accept_meta também message/status pendente                                    |

A FK de eventos para a conta continua protegida pelo lock da conta adquirido antes dos filhos. Não foi reintroduzida aquisição account após conversation. Ingestão/ativação NO KEY UPDATE, fechamento privilegiado/FK KEY SHARE e os demais caminhos da 016 não foram alterados. As suítes nativas já executadas sobre a 017 confirmam ausência de deadlock nos cenários cobertos, rollback de auditoria, paralelismo entre conversas e preservação de dispatch iniciado. Isso não é garantia contra qualquer transação arbitrária executada pelo proprietário fora do protocolo de locks.

PT409 aborta a mesma transação que 40001 abortava; nenhuma escrita anterior à rejeição passa a ser confirmada. O HTTP local exige comparação integral dos registros antes/depois de cada rejeição. O worker não repete send, retorna RECOVERY_REQUIRED em falha de begin/persistência, e o banco mantém RECONCILIATION_REQUIRED quando aplicável. Aceitação não equivale a entrega; não há alteração dessa regra.

## Permissões e SECURITY DEFINER

| Funções                                  | anon        | authenticated              | service_role |
| ---------------------------------------- | ----------- | -------------------------- | ------------ |
| Dois helpers app_private                 | Sem EXECUTE | Sem EXECUTE                | Sem EXECUTE  |
| set_whatsapp_conversation_automation     | Sem EXECUTE | EXECUTE, com require_admin | Sem EXECUTE  |
| Cinco RPCs técnicas de begin/accept/fail | Sem EXECUTE | Sem EXECUTE                | EXECUTE      |

As oito funções mantêm SECURITY DEFINER e search_path vazio, referências de objetos qualificadas e ausência de SQL dinâmico. As ACLs/proprietários/OIDs foram comparados no upgrade nativo, não apenas inferidos do arquivo. Handoff executa require_admin antes de consultar/rejeitar revisão e deriva actor de auth.uid(); não recebe actor/profile no payload. PUBLIC não ganha permissões: CREATE OR REPLACE preserva as ACLs existentes. As negações HTTP de ADMIN/AGENT/anon nas RPCs técnicas ocorrem antes da entrada no corpo; AGENT não opera o handoff e continua sem acesso aos dados técnicos.

RLS, DML direto, regras de leads e grants anteriores não mudam. A ação do servidor reconhece PT409 e mantém mensagem sanitizada para 40001 legado, sem retry de aplicação; isso não altera o tratamento SQL de erros genuínos do motor.

## Dados históricos

O upgrade nativo adicional usou registros anteriores à aplicação da 017: 4 contatos, 4 conversas, 4 drafts, 3 jobs, 6 mensagens (4 inbound e 2 outbound sintéticas), 6 webhook_events, 13 outbound_events e 2 automation_events, além das tabelas de catálogo/identidade. Os jobs incluíam confirmações com evidência sintética, callbacks FAILED/READ e um claim cancelado por HUMAN. O transporte da fixture foi desativado antes do snapshot.

**Comparação integral aprovada**, incluindo tokens, tentativas, dispatch, IDs do provider, timestamps e conteúdo dos registros. Hash do snapshot nesta execução: `315904c7c8f386e562f86092f320a66e7a5b8838140ca578112116a336ada535`. A migration não cria ou processa histórico; a criação das fixtures ocorreu antes e somente no banco local descartável. As duas provas de identidade foram executadas separadamente após essa comparação e não fazem parte do snapshot de upgrade.

Este resultado **não é um novo snapshot remoto** dos 9 jobs / 16 drafts / 18 inbound / 2 outbound FAILED históricos do staging. A integridade remota deverá ser comparada antes/depois de uma aplicação especificamente autorizada. Nenhum registro remoto foi lido ou alterado nesta auditoria.

## Testes, achados e limites

- Evidência da implementação auditada: **650 testes / 31 arquivos**, **114 cenários nativos** (31 HTTP reais locais + 83 de locks/concorrência/regressão), seis comandos de validação com exit 0, conforme VALIDATION.md. Esses testes foram executados na etapa imediatamente anterior com o mesmo SQL; não são anunciados como reexecutados integralmente nesta auditoria.
- Prova adicional desta auditoria: upgrade e comparação completa de dados/catálogos em PostgreSQL 17.11; **2 cenários TCP de revalidação de identidade em begin**, ambos aprovados. Script de auditoria exit 0.
- HTTP: PostgREST 14.18, JWTs sintéticos, sem Supabase Auth real. Cada conflito técnico testado responde 409/PT409 com uma entrada RPC e sem backend ativo remanescente; sem provider.
- **Defeitos novos P0/P1/P2/P3:** nenhum identificado no escopo da 017. O erro explícito 40001 remanescente apontado na revisão anterior foi removido localmente; catálogo 001→017 contém zero desses raises na aplicação.
- **Riscos/limitações:** a versão do PostgREST ainda pode tratar falhas genuínas de serialização conforme sua implementação; esta migration não atualiza a plataforma. Não promete imunidade global a retries ou deadlocks. Fluxos reais dependem de homologação Auth/PostgREST/UI posterior.
- **Pendências operacionais:** revisão/publicação da branch se autorizada; preflight remoto e eventual dry-run com autorização própria; aplicação da 017 e homologação real em rodada posterior. Nenhuma tag de homologação nesta etapa.

Nenhuma mudança de transporte, credenciais ou Vercel; nenhum worker, outbound:once, Meta, número oficial, db push ou deploy. O último estado remoto informado era DISABLED, geração 7/fronteira 15; não foi reconsultado nesta auditoria local e deve ser revalidado no preflight. Não ativar envio para testar a correção.

Evidências locais adicionais: `work/coexistence-planning/audit017-native.mjs` e `audit017-native-result.json` na raiz do workspace. O relatório JSON contém somente hashes, contagens, nomes de funções, grants e resultados, sem credenciais ou conteúdo pessoal. A aprovação técnica se aplica ao SHA-256 indicado; mudanças posteriores exigem nova conferência.
