# Verificação — MOTIVE LEADS

## CORE-09 · P1 de desativação cruzada · somente local

Base f6f3d72. A correção está na migration 025 ainda local. Na desativação, update_employee valida ADMIN, bloqueia as duas fichas por UUID crescente e valida ADMIN novamente. O autor ativo é distinto do destinatário e permanece protegido até o fim da transação. A garantia se aplica às desativações pela RPC. Não repara bases que já estejam sem ADMIN ativo.

- A suíte CORE em PostgreSQL nativo usa duas sessões TCP com identidades ADMIN distintas. A primeira RPC termina dentro de uma transação aberta. A segunda espera pelo bloqueio, comprovado por pg_blocking_pids antes do commit. Em ambas as ordens, a segunda perde autorização e recebe 42501. Somente o destinatário desativado muda de revisão. O ADMIN remanescente conserva acesso e pode reativá-lo explicitamente.
- Com rollback da primeira transação, a segunda conclui. Em cada cenário, a contagem antes da reativação é exatamente um ADMIN ativo. Sem deadlock, timeout ou repetição automática.
- Os 185 testes de banco, validação e módulos CORE passaram. A prova usa identidades sintéticas e não substitui o aceite com Auth em staging.

## CORE-09 · Correções da auditoria · somente local

Base 1d9951b. A migration 025 é o único acréscimo SQL. O upgrade sobre a 024 manteve o lead legado com e-mail fora do padrão, sua revisão e seu evento. A RPC antiga de funcionário foi retirada. A substituta exige ADMIN e revisão, com EXECUTE apenas para authenticated entre os papéis da API.

| Achado | Prova local                                                                                                                                                                                                                                     | Resultado |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| F01    | Duas conexões ADMIN em PostgreSQL nativo, espera confirmada e ambas as ordens de gravação. A revisão antiga recebeu PT409. Após revogação, o funcionário viu zero leads, eventos, clientes, retornos e avisos. A reativação exigiu confirmação. | PASS      |
| F02    | Atribuição primeiro impediu a inativação do produto. Inativação primeiro impediu a distribuição e manteve o lead NEW. Conferidos também atendimento em andamento e fechamento.                                                                  | PASS      |
| F03    | Formulários com 100, 101 e 356 especialidades. Upgrade e edição SQL com 356. Chrome com 357 vínculos na ficha e 1.428 no total. Nenhum vínculo perdido na desativação ou reativação.                                                            | PASS      |
| F04    | Nove entradas comparadas no esquema do formulário e nas RPCs de cadastro e edição, incluindo domínio incompleto, endereço vazio, subdomínio, apóstrofo e espaços externos. Cadastro repetido manteve o mesmo ID.                                | PASS      |

Regressão com 784 testes Vitest em 40 arquivos. Lint, typecheck, build e format:check aprovados. Passaram a suíte CORE e as sete suítes nativas isoladas de PostgREST, locks, handoff, transporte simulado, validade, outbox e intake. O teste HTTP passou a instrumentar apenas as funções WhatsApp com PT409, mantendo a contagem obrigatória das seis funções. Duas fixtures de funcionário receberam o campo revision.

O ensaio local utilizou PostgreSQL 17.11, PostgREST 14.18, Chrome e identidades sintéticas. Duas abas da mesma sessão ADMIN comprovaram a recusa da edição antiga pela interface, a recarga e a reativação explícita. A jornada comercial conferiu 50 páginas de busca, nove telas, acesso por perfil, leitura de aviso e recuperação de sessão. Zero mensagens, drafts e jobs nessa jornada. Restauração conferida em 27 tabelas. Os auxiliares desta máquina estão em work/coexistence-planning, fora do repositório.

Limites de operação: a 025 previne novos bloqueios por desativação de produto com carteira atribuída. Não reativa produtos legados. As regras anteriores de transferência antes de desativar funcionário e de produto ativo na distribuição continuam valendo. Supabase Auth real, validação em aparelho físico, revisão de dados legados e aceite da equipe permanecem pendentes. Nenhuma publicação ou operação remota.

## CORE-08 · 16/12/2026 · somente local

Base f422c77. Passaram 769 testes em 39 arquivos, lint, typecheck, build, jornada PostgreSQL e formatação. Os dois novos testes verificam paginação de especialidades com limite inferior ao solicitado e rejeição de uma consulta parcial. A prova local com PostgREST 14.18, PostgreSQL 17.11, Chrome e autenticação simulada está descrita no [registro de aceite](CORE_08_ACCEPTANCE.md). O aceite comercial permanece pendente.

## CORE-07 · 16/12/2026 · somente local

Passaram lint, typecheck, build, format:check e os 767 testes Vitest em 38 arquivos, além da jornada CORE em PostgreSQL nativo.

Base 3f737c9. A migration 024 usa uma view SECURITY INVOKER para atribuições e retornos. Há um registro de leitura por perfil, lead e chave de aviso, com RLS e sem gravação direta pelos papéis da API. A RPC mark_notification_read deriva o perfil da sessão e bloqueia o lead antes de validar a chave vigente. O contador privado retorna apenas o total. Falha de consulta não é tratada como zero.

- PostgreSQL nativo em loopback com sessões TCP independentes e confirmação do bloqueio intermediário. Duas leituras concorrentes geraram um único registro. A leitura antiga aguardou a transferência e recebeu PT409. O novo responsável viu o aviso sem leitura. A jornada terminou sem mensagens ou jobs.
- Banco local com PGlite. Seis casos adicionados cobrem autorização, inativos, escrita direta, idempotência, atendimento iniciado, edição, reatribuição ao mesmo funcionário, mudança de dia em Brasília, retornos sem responsável, vencimento, reagendamento e resolução.
- Sete casos de interface renderizada, ações e rota com dependências simuladas. Cobertura de sessão, destinatário forjado, chave inválida, conflito, contagem privada, filtragem, paginação, texto escapado e estado vazio.
- Ainda pendentes a validação visual em navegador, atualização temporizada e homologação com Auth/PostgREST reais. Nenhuma aplicação remota da 024, publicação ou integração externa.

## CORE-06 · 16/12/2026 · somente local

Base 395abcb. A 023 define commercial_report como STABLE e SECURITY INVOKER com search_path vazio, execução restrita ao papel authenticated e verificação de sessão ativa. A consulta agrega os fatos por funcionário e produto em um único resultado JSON, evitando truncamento por paginação de linhas da API. O servidor valida o formato, agrupa e calcula totais antes de paginar.

- A jornada PostgreSQL nativa em loopback registrou 16 eventos de lead. Após duas transferências, o relatório apresentou um ganho, uma perda e um retorno concluído para o responsável final. A sessão anterior não recebeu linhas. Não houve mensagens ou jobs.
- Testes locais de banco cobrem fechamento por ADMIN em nome do responsável, atividade anterior à transferência, agente inativo, grants, filtro de funcionário indevido, estoque fora do período, prazo vencido e limites de dia em Brasília com milissegundos.
- Tela e exportação usam o mesmo contrato. O teste com 31 grupos verifica a paginação de 25 e as 31 linhas exportadas. Exercitados filtros inválidos, taxa ponderada, ausência de encerramentos, proteção contra fórmulas, aspas e quebras de linha, sessão ausente e erros sanitizados.

Regressão CORE-06 com 754 testes aprovados em 37 arquivos. Lint, typecheck, build e format:check aprovados.

Ainda pendem homologação autenticada no navegador e PostgREST, medição com volume comercial e aceite da equipe. A consulta retorna grupos com movimento ou carteira aberta. Não produz uma linha zerada por funcionário sem atividade. Mudanças na carteira ou no produto podem afetar a visão de períodos anteriores.

## CORE-05 · 16/12/2026 · somente local

Base 0af815b. A migration 022 cria clientes, eventos administrativos, registro privado de operações e vínculo opcional em leads. Não altera a política de leitura de leads. A RLS da ficha consulta as oportunidades visíveis e restringe o histórico do cliente ao ADMIN. O vínculo atualiza a revisão via trigger da 020 e mantém os dados do atendimento. As operações validam ADMIN ativo antes de verificar pedidos anteriores.

- PostgreSQL descartável em loopback, com barreira real entre duas sessões TCP. Duas grafias do mesmo telefone foram submetidas ao mesmo tempo. A segunda exigiu revisão. Dois clientes disputaram uma oportunidade já encerrada. Um vínculo foi registrado, o outro recebeu PT409. Data de fechamento e resultado foram preservados. Jornada acumulada com 16 eventos de lead, nenhuma mensagem ou job.
- Banco em memória. Duas oportunidades do mesmo cliente com responsáveis distintos. Cada agente viu somente sua oportunidade, sem acesso à auditoria global. A transferência do último vínculo removeu o acesso anterior. Testes de inativação, grants, DML direto, duplicidade confirmada, repetição idempotente, revisão obsoleta, correção explícita do vínculo e falha forçada da auditoria.
- Ações e interface com dados sintéticos. ADMIN obrigatório para escrita, validação dos campos, confirmação do vínculo, tratamento de falha de comunicação, escape de texto e isolamento dos controles do agente.

Regressão local da CORE-05 com 730 testes aprovados em 36 arquivos. Lint, typecheck, build e format:check aprovados.

Permanecem pendentes testes com sessão real e PostgREST em ambiente autorizado, revisão visual em dispositivos e aceite da equipe. Não houve validação remota, importação de dados reais ou ativação de mensageria.

## CORE-04 · 16/12/2026 · somente local

Base a4cbeb0. A migration 021 cria a agenda, protegida pela visibilidade do lead e pela sessão ativa. Somente a RPC autenticada grava contatos e retornos. O bloqueio do lead precede a leitura da pendência. Autor, horário e vínculo são determinados no banco. A chave da operação é verificada dentro do escopo de autor e lead após verificar a autorização.

- PostgreSQL descartável com duas conexões TCP. A suíte test:core:concurrency comprova bloqueio intermediário nas duas ordens de agendamento e fechamento. O primeiro impede encerrar com pendência. O segundo impede criar retorno após o encerramento. O teste também verifica transferência de visibilidade, conclusão pelo novo responsável, 15 eventos nas duas oportunidades e zero mensagens ou jobs.
- Banco em memória. Prazo de Brasília, mudança do dia, hora inválida e passada, repetição, conflito de revisão, cancelamento, interação, encerramento, permissões, transferência, inativação e falha forçada da auditoria com rollback.
- Testes de ação e renderização com dados sintéticos. Validação do formulário, sessão, autoria, escape de texto, filtro paginado, link da agenda, estado sem pendência e histórico de reagendamento.

Regressão CORE-04 com 716 testes aprovados em 35 arquivos. Lint, typecheck, build e format:check passaram. Prova TCP executada em cluster descartável somente em loopback.

Limites desta rodada local incluem a ausência de login real, PostgREST remoto, teste visual em aparelho e observação do temporizador em navegador autenticado. As contagens e a lista são consultas independentes e podem divergir temporariamente se o prazo vencer entre leituras.

## CORE-03 · 16/12/2026 · somente local

Base 4ca7f73. A 020 acrescenta revisão por lead, atualizada pelo banco em qualquer UPDATE. A RPC edit_lead exige ADMIN ativo, bloqueia a ficha e compara a revisão antes de alterar. Mantém a RLS e o gatilho audit_lead existentes. Os campos de atribuição, etapa, origem e autoria ficam fora do contrato de edição.

- PostgreSQL local via TCP. Duas sessões tentaram editar a mesma revisão com bloqueio comprovado. Uma edição e um evento EDITED, outra operação rejeitada com PT409. A jornada da CORE-02 permanece coberta. Com a nova edição, o teste passa a ter 13 eventos nas duas oportunidades e continua com zero mensagens ou jobs.
- Banco em memória. ADMIN inativo, AGENT responsável, escrita direta, grants de API, revisão nula e antiga, troca de produto incompatível ou inativo, telefone inválido, fechamento, repetição sem mudanças e falha forçada da auditoria. A transação rejeitada preserva a ficha e a revisão.
- Interface renderizada em teste com dados sintéticos. Verificação de acesso à página de edição, dados iniciais, escape de texto, rótulos para telas pequenas e exibição de transições no histórico. A ação descarta campos de autoria, etapa e responsabilidade enviados pelo cliente e não repete PT409.
- Paginação por criação decrescente e UUID decrescente. O desempate estabiliza páginas com datas iguais para um conjunto fixo. Inclusões entre leituras ainda podem deslocar registros na paginação por offset.

Regressão local aprovada em 16/12/2026. Foram 691 testes em 34 arquivos. Lint, typecheck, build e format:check passaram.

Ainda pendem validação visual em dispositivos e zoom, autenticação real, PostgREST e homologação pela equipe. Não houve publicação ou alteração remota.

## CORE-02 · 16/12/2026 · somente local

Base 811dfe7, migrations 001–017 preservadas e 019 local. Sem 018 experimental. A branch phase-coexistence-local-review permanece em 9229485.

- F01. Zod e PostgreSQL recusam entradas sem dígitos, com menos de 8 ou mais de 15. Cadastro internacional formatado aceito.
- F03. Duas conexões TCP independentes, com bloqueio comprovado por pg_blocking_pids antes do commit. Mesmo pedido simultâneo e repetido após commit retornou o mesmo UUID com um lead e um CREATED. PGlite cobriu PT409 por divergência, autorização e rollback forçado ao gravar a chave.
- F04. Testes com Auth e RPC simulados cobrem erro de criação, rejeição confirmada, compensação malsucedida, leitura inconclusiva, perfil inesperado e perda de resposta após commit. Sem credenciais reais. Reconciliação no README.
- F07. Testes com sessão simulada distinguem inatividade, falha temporária nas consultas e acesso válido.
- Jornada SQL. Duas oportunidades legítimas de mesmo telefone, atribuição, início, transferência, perda de acesso do primeiro agente, novo atendimento, ganho e perda. Doze eventos, nenhuma mensagem ou job. Perfis e claims sintéticos.

Para reproduzir a prova nativa, usar cluster PostgreSQL descartável sem papéis da aplicação, com banco vazio de nome motive_core_test_ seguido de sufixo alfanumérico minúsculo. Definir CORE_TEST_DATABASE_URL com host literal 127.0.0.1 e porta explícita, sem parâmetros. Executar `pnpm test:core:concurrency`. O teste cria objetos e dados apenas nesse ambiente local descartável.

Regressão local com 677 testes em 33 arquivos, lint, typecheck e build aprovados. A primeira checagem de formatação apontou validation.ts, formatado com Prettier. Nenhuma prova de navegador autenticado ou de Auth/PostgREST remoto nesta rodada. A chave protege repetições da mesma operação, sem deduplicar novos formulários por telefone.

## Auditoria integral 017 — 06/12/2026

Relatório: [AUDIT_MIGRATION017.md](AUDIT_MIGRATION017.md). SQL auditado SHA-256 `5880899ae71bb5e4c310f519818349559f6fc6e2fdc9cc3941f8ec5b7d50890a`. Comparação byte a byte das migrations 001–016 com 775a85c aprovada. Upgrade nativo local 016→017 preservou dados, ACLs, proprietários, OIDs, relações, constraints, policies e triggers; somente 13 códigos em oito corpos mudaram. Dois cenários TCP adicionais de mudança de identidade durante espera de begin responderam PT409, preservando auditoria e dispatch. Exit 0.

Os 650 testes e 114 cenários nativos da implementação abaixo não foram repetidos integralmente nesta auditoria; o SQL permaneceu idêntico. Foram acrescentadas as provas de auditoria descritas acima, sem alteração do código ou banco remoto. Formatação documental e git diff --check aprovados. Não há autorização implícita de aplicação, transporte ou envio.

## 017 ampliada — conflitos de revisão, identidade e dispatch, 06/12/2026

Validação local concluída nesta revisão ampliada. O escopo contém 13 substituições explícitas 40001→PT409 em oito funções, mantendo todo o restante dos corpos/ACLs e migrations 001–016. Não há captura de erros reais do motor PostgreSQL. Catálogo efetivo após 001→017 confirmou zero raises explícitos 40001 nas funções da aplicação.

HTTP nativo local já aprovado: **31 cenários** no PostgREST 14.18 / PostgreSQL 17.11. Token inválido/revogado, lease expirado, begin repetido e confirmação/falha incompatível respondem 409/PT409 com uma entrada SQL, snapshots inalterados e nenhum backend preso. Foram negadas as cinco RPCs técnicas para anon/ADMIN/AGENT. Zero OUTBOUND e zero provider nesta suíte. A recuperação após lease vencido preserva dispatch e exige reconciliação.

| Validação                          | Resultado desta ampliação            |
| ---------------------------------- | ------------------------------------ |
| pnpm lint                          | Exit 0                               |
| pnpm typecheck                     | Exit 0                               |
| pnpm test                          | Exit 0; **650 testes / 31 arquivos** |
| pnpm build                         | Exit 0; Next.js 16.4.6               |
| pnpm format                        | Exit 0                               |
| pnpm format:check                  | Exit 0                               |
| test:handoff:http                  | **31 cenários**                      |
| test:handoff:locks                 | 28 cenários                          |
| test:handoff:concurrency           | 13 cenários                          |
| test:outbound:meta:concurrency     | 12 cenários                          |
| test:outbound:validity:concurrency | 10 cenários                          |
| test:outbound:concurrency          | 13 cenários                          |
| test:intake:concurrency            | 7 cenários                           |
| Total PostgreSQL nativo            | **114 cenários aprovados**           |

O upgrade confirmou exatamente oito corpos de funções alterados apenas nos códigos de erro, todos os registros preservados e ACLs/OIDs/SECURITY DEFINER/search_path iguais. As seis suítes nativas anteriores foram reexecutadas após ampliar a 017; as barreiras de identidade agora exigem PT409. Não houve 40P01 inesperado, perda de auditoria, provider real ou retry da aplicação. Resultados FAKE/META nos testes nativos são fixtures sintéticas locais; não comprovam entrega.

Não houve commit, push, dry-run, db push, deploy, tag, leitura/alteração de credenciais, mudança de transporte remoto ou chamada Meta. Nenhum teste remoto executado. As seções abaixo preservam resultados das versões anteriores.

## Conflito de revisão / 017 — revisão local, 06/12/2026

Branch `phase-human-handoff-conflict-review`, base 775a85c. Migration 016 aplicada anteriormente; a 017 é somente local. Nenhum comando remoto ou envio nesta validação.

Correção: somente revisão obsoleta da RPC de handoff usa PT409/HTTP 409 em vez de 40001. Testes de upgrade comparam todos os dados e funções/ACLs, incluindo OID e SECURITY DEFINER/search_path. Demais 40001 estão inventariados separadamente em HUMAN_HANDOFF_REVIEW.md; não considerar outbound liberado.

O teste HTTP usou PostgREST oficial **14.18**, PostgreSQL **17.11** local e JWTs sintéticos. Não equivale a nova homologação Auth/PostgREST no Supabase remoto.

| Validação local                    | Resultado                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| pnpm lint                          | Exit 0                                                                         |
| pnpm typecheck                     | Exit 0                                                                         |
| pnpm test                          | Exit 0; **650 testes / 31 arquivos**                                           |
| pnpm build                         | Exit 0; Next.js 16.4.6                                                         |
| test:handoff:http                  | **7 cenários**; 409/PT409, uma entrada SQL, nenhum backend ativo após conflito |
| test:handoff:locks                 | 28 cenários                                                                    |
| test:handoff:concurrency           | 13 cenários                                                                    |
| test:outbound:meta:concurrency     | 12 cenários                                                                    |
| test:outbound:validity:concurrency | 10 cenários                                                                    |
| test:outbound:concurrency          | 13 cenários                                                                    |
| test:intake:concurrency            | 7 cenários                                                                     |
| Total PostgreSQL nativo            | **90 cenários aprovados**                                                      |

Cada suíte nativa executou em banco local vazio próprio, com conexões TCP. A suíte HTTP foi repetida isoladamente após remover consultas concorrentes no mesmo cliente de snapshot; também passou. Sem retry de RPC, timeout ampliado ou chamada externa. Upgrade 016→017 preservou todos os registros e definições/ACLs/OIDs exceto o código de erro esperado. As 83 regressões nativas anteriores continuam aprovadas.

Formatação final: pnpm format e pnpm format:check concluídos com exit 0. Migrations 001–016 sem alterações no Git. Sem commit, push, migration remota, deploy, tag, alteração de credenciais/transporte ou execução Meta nesta rodada. O harness Auth remoto continua bloqueado; nova homologação real depende de revisão/aplicação autorizada.

Auditoria complementar de 06/12: catálogo local após 001→017 confirmou 12 raises 40001 em 7 funções, com ACLs técnicas preservadas. A contagem por função foi corrigida: accept_meta tem 2, fail_meta tem 1. O achado residual é P1 para liberação do outbound, pois token revogado/expirado pode ser um conflito permanente em fluxo normal. Nenhuma dessas RPCs foi reproduzida via HTTP remoto; não declarar esse risco resolvido pela 017 atual. Matriz de exposição, evidência e escopo recomendado em HUMAN_HANDOFF_REVIEW.md. Nesta continuação houve apenas auditoria local e atualização documental; os 650 testes e 90 cenários acima são os resultados da implementação já validada, não uma nova execução.

## P1 de handoff — segunda revisão, 03/12/2026

Correção sobre d086664, somente phase-human-handoff-review. SQL concentrado na 016 ainda não aplicada; 001–015 byte a byte preservadas no diff. Sem db push, dry-run, main, tag, deploy, transporte remoto ou Meta.

**Reprodução confirmada:** em PostgreSQL 17.11 local, a RPC original de d086664 foi parada por um trigger de teste BEFORE INSERT outbound_events, depois dos locks de conversation/job. A ingestão original da 015 entrou em outra conexão, obteve account UPDATE e aguardou a conversa. pg_blocking_pids confirmou as esperas intermediárias. Ao liberar o INSERT/FK da pausa, ocorreu 40P01 (uma operação abortou, a outra concluiu). Essa reprodução deliberada da versão anterior está separada dos testes aprovados da correção.

**Correção:** helpers privados obtêm identidade sem lock, account SHARE, conversation UPDATE e job UPDATE, com revalidação de identidade. Handoff, conversão e mutadores de jobs seguem a ordem; begin revalida. Ingestão/ativação usam account NO KEY UPDATE, incompatível com os gates SHARE dos workers e compatível com KEY SHARE implícito de FK no encerramento direto. Nenhum FK/grant/auditoria foi removido. Close × inbound também expôs P0002: foi corrigido selecionando/revalidando OPEN sob lock antes de decidir pela criação, sem retry. Diagnóstico e matriz por função em [HUMAN_HANDOFF_REVIEW.md](HUMAN_HANDOFF_REVIEW.md).

| Suíte PostgreSQL local                  | Resultado                                                      |
| --------------------------------------- | -------------------------------------------------------------- |
| pnpm test:handoff:locks                 | 28 cenários aprovados com barreiras intermediárias/revalidação |
| pnpm test:handoff:concurrency           | 13 aprovados                                                   |
| pnpm test:outbound:meta:concurrency     | 12 aprovados                                                   |
| pnpm test:outbound:validity:concurrency | 10 aprovados                                                   |
| pnpm test:outbound:concurrency          | 13 aprovados                                                   |
| pnpm test:intake:concurrency            | 7 aprovados                                                    |
| Total nativo corrigido                  | **83 aprovados**                                               |

As seis suítes foram executadas com seus scripts versionados, cada uma em banco local vazio próprio, via conexões TCP independentes no PostgreSQL 17.11. Os testes novos param RPCs antes de FK/auditoria ou durante UPDATE de conversa, não apenas entre RPC e COMMIT. pg_blocking_pids confirma bloqueios; teste de conversas distintas exige progresso do segundo worker antes de liberar a primeira RPC. Fixtures de alteração de identidade respeitam FKs e comprovam rejeição 40001 depois da espera no gate. O rollback da pausa remove estado/cancelamento/auditoria e libera o inbound; dispatch iniciado permanece preservado e os testes de retomada confirmam ausência de replay.

Nenhum 40P01 ou timeout inesperado nas suítes corrigidas. Zero retry automático, zero aumento de timeouts (lock_timeout 5s e statement_timeout 10s no harness), zero chamadas externas. Os testes de aceitação usam somente wamids sintéticos locais. Triggers/barreiras existem apenas nos bancos de teste; nenhuma instrumentação foi adicionada às RPCs de produção.

Regressão desta correção: pnpm test **648/648 em 30 arquivos**; pnpm lint, pnpm typecheck, pnpm build, pnpm format e pnpm format:check aprovados, todos com código de saída 0. O teste de upgrade compara grants existentes e agora verifica os dois helpers novos como privados, SECURITY DEFINER/search_path vazio. A aprovação local não substitui segunda auditoria nem autoriza aplicação remota.

## Atendimento humano por conversa — 03/12/2026, revisão local

Branch phase-human-handoff-review, base 88be54b. Nova migration 016; 001–015 preservadas. Preview bloqueado. Sem Supabase remoto, deploy, Meta, alteração de credenciais ou tag.

Cobertura adicionada: pausa e retomada ADMIN-only no SQL/Server Action, ator derivado da sessão, ausência de DML direto, RLS técnica inclusive após atribuição/transferência, ADMIN inativo, pausa antes de existir intake e em cada etapa, mensagens e dados preservados, cancelamento de job/token antes de begin, preservação de dispatch iniciado, bloqueio por reconciliação, fronteira sem replay, primeiro inbound pós-retomada somente reapresentando pergunta, duplicatas, revisão otimista, repetição e rollback de auditoria/enqueue. Upgrade 015→016 compara snapshots e grants e confirma ausência de backfill/ativação.

Testes de UI usam renderização dos componentes e mocks explícitos de consulta/ação; confirmam controles ADMIN, ausência de consulta técnica para AGENT, ocultação de drafts antigos e preservação do escape do conteúdo externo. Não substituem login real, PostgREST ou homologação visual remota.

PostgreSQL 17.11 local, com conexões independentes:

- 13 cenários novos: pause × begin (ambas as ordens), pause × inbound, pause × conclusão automática, dois ADMINs/repetição/aba antiga, resume × inbound (ambas as ordens), claim antes/depois do lock de pausa, outra conversa progredindo e rollback da retomada.
- 42 cenários anteriores reexecutados: 12 Meta/aceitação/callback, 10 validade/ordenação, 13 outbox/crash e 7 intake/conversão manual.
- Total: 55 cenários aprovados. Os 13 de handoff terminam com zero OUTBOUND; cenários anteriores de aceitação inserem somente recibos sintéticos locais. Nenhum provider/rede Meta foi chamado.
- Quando pause vence, token antigo recebe 40001 e dispatch permanece NULL. Quando begin vence, a tentativa permanece PROCESSING com marcador; retomar é recusado até resolução. Nenhum deadlock ou timeout inesperado observado.

Resultados finais: pnpm lint, pnpm typecheck, pnpm build, pnpm format e pnpm format:check aprovados (exit 0). pnpm test: **648 testes aprovados em 30 arquivos**, exit 0; 58 casos adicionais sobre a base integrada de 590. git diff --check aprovado. O arquivo next-env.d.ts regenerado pelo build foi restaurado ao conteúdo original para evitar alteração incidental.

O relatório [HUMAN_HANDOFF_REVIEW.md](HUMAN_HANDOFF_REVIEW.md) lista arquivos, contrato e limites. Aplicação remota da 016 e homologação Auth/PostgREST/UI permanecem pendentes, assim como coexistência e entrega real pelo número oficial.

## Revisão integrada — 02/12/2026

Branch phase-03b2b2-integrated-review, base 8768013. Combina diagnóstico 015/resultado CLI explícito com Next.js e eslint-config-next 16.4.6, typescript-eslint 8.74.0, minimatch 11.0.10 e cross-spawn 7.1.2. Preview bloqueado. As duas revisões originais foram preservadas byte a byte; esta cópia usa apenas .env.example, sem credenciais.

Resultados integrados:

- Instalação com pnpm install --frozen-lockfile: aprovada, exit 0.
- pnpm lint, pnpm typecheck e pnpm build: aprovados, sem aviso de segurança do Next.js.
- pnpm test: 590 testes aprovados em 26 arquivos, exit 0.
- pnpm format e pnpm format:check: aprovados, exit 0.
- pnpm audit --json: exit 0, zero vulnerabilidades conhecidas em todas as severidades.
- PostgreSQL 17.11 LOCAL: 12 cenários aprovados com conexões independentes, incluindo accept × callback FAILED em ambas as ordens. Zero HTTP externo. Não reexecutadas as outras três suítes nativas.
- HTTP contra Next.js compilado, somente localhost e segredos fictícios: 9 verificações aprovadas (GET 200/403; POST sem assinatura, malformada e raw body alterado 403; JSON/payload autenticado inválido 400; tamanho 413; tipo 415). Servidor encerrado após o teste. Sem configuração/conexão Supabase ou Meta.

A prova HTTP cobre as barreiras anteriores à persistência; não substitui teste end-to-end com Auth/PostgREST/Meta. A migração 015 e a autenticação SQL são cobertas pela suíte PGlite, inclusive upgrade 014→015. Os testes existentes de negócio e RLS fazem parte da regressão completa.

Somente 015 é nova em relação à main; migrations 001–014 permanecem intactas. Nenhum acesso de escrita remoto, deploy, ativação de transporte, alteração de credenciais, envio Meta ou tag. Aplicação futura precisa de 015 antes do parser; não executar automaticamente. Entrega real WhatsApp permanece pendente. Os registros abaixo documentam execuções históricas separadas, não substituem o resultado integrado acima.

## Diagnóstico 03B2B2 — revisão local, 01/12/2026

Base 8768013; branch phase-03b2b2-diagnostics-review, Preview bloqueado. Nova migration 015 somente local, preservando 001–014. Nenhum acesso de escrita remoto, deploy, ativação, alteração de credenciais, envio ou tag nesta revisão. A 014 já está em staging por autorização anterior; aceitação seguida de callback FAILED/130497 não comprova entrega, que continua pendente.

Cobertura nova: códigos numéricos sanitizados e limitados; ausência de diagnóstico compatível; rejeição SQL de campos/tipos arbitrários; callback antes/depois da aceitação; deduplicação independente do diagnóstico, sem sobrescrever o primeiro payload; rollback do lote; upgrade 014→015 preservando dados, grants e SECURITY DEFINER/search_path. Executor distingue aceitação de recusa e mantém resultado incerto como recuperação, sem novo POST.

- pnpm lint e pnpm typecheck: aprovados.
- pnpm test: 590 testes aprovados em 26 arquivos (32 novos em relação aos 558 anteriores).
- PostgreSQL nativo 17.11 local: 12 cenários aprovados, incluindo duas novas corridas accept × callback FAILED com preservação de códigos, em conexões independentes e zero HTTP externo. As outras três suítes nativas não foram reexecutadas nesta revisão.
- pnpm build: primeira execução interrompida pelo aviso de vulnerabilidade da dependência Next.js 16.4.3; segunda execução aprovada, mantendo o aviso. Atualização e regressão de segurança continuam pendentes antes do piloto.
- pnpm format e pnpm format:check: aprovados.

A 015 altera somente a lista permitida/validação dos códigos e a exclusão desse metadado na comparação de duplicatas. Comparação automatizada da função com a 014 confirmou ausência de mudanças adicionais. Não altera locking, estados, envio, RLS, grants, tabelas ou colunas. Os testes SQL locais não substituem homologação Auth/PostgREST após uma futura publicação autorizada.

Ordem de publicação futura: revisar/aprovar 015, aplicá-la e somente depois publicar o parser. Não executar essa sequência automaticamente. Não há backfill de códigos descartados nem liberação de transporte.

## Fase 03B2B2 — validação local, 17/11/2026

Base a9cd178 / phase-03b2b1-homologated. Migration 014 somente local; branch phase-03b2b2-review, Preview bloqueado. Nenhum acesso ao banco remoto, db push, envio, token real, configuração Meta, deploy ou tag.

| Comando           | Resultado                                                           |
| ----------------- | ------------------------------------------------------------------- |
| pnpm lint         | Aprovado, exit 0                                                    |
| pnpm typecheck    | Aprovado, exit 0                                                    |
| pnpm test         | 558 testes aprovados, 24 arquivos, exit 0                           |
| pnpm build        | Aprovado na repetição, exit 0; aviso de segurança Next.js permanece |
| pnpm format       | Aprovado, exit 0                                                    |
| pnpm format:check | Aprovado, exit 0                                                    |

PostgreSQL nativo 17.11: **40 cenários aprovados** (10 Meta novos, 13 outbox/crash, 10 validade, 7 intake), conexões TCP independentes em cluster local isolado. Aceitação duplicada gera uma message e um evento; callbacks anteriores/posteriores à aceitação convergem para a mesma linha; rollback não libera sucessor e reconciliação bloqueia avanço. Zero HTTP real.

Migrations 001–013 preservadas por SHA-256; upgrade 013→014 e instalação nova testados. Inspeção dos 17 bundles client sem secrets/endpoint Meta/Bearer. Operação real e UI/Auth/PostgREST remotos permanecem pendentes. pnpm audit: dois avisos moderados de dependências anteriores (Next.js/minimatch), sem upgrade fora do escopo. Contrato, cobertura, riscos e fontes em [PHASE03B2B2_REVIEW.md](PHASE03B2B2_REVIEW.md).

## Fase 03B2B1 homologada em staging — 16/11/2026

Migration 202611160013_whatsapp_prompt_validity.sql aplicada com autorização; migration list confirmou 001–013 Local = Remote. Código funcional ebd8112 publicado por fast-forward na main. Deployment dpl_5cCmbB31BRpQGYpgCQXuuWqzXkF4 READY, associado a https://motive-leads-staging.vercel.app. Marco: phase-03b2b1-homologated.

### Roteiro real e estado final

Três mensagens de um contato novo chegaram pela Meta ao pipeline de staging. A conversa permaneceu OPEN, sem lead, com três inbounds preservados e intake em LOCATION. Os dois jobs legados pertencem a outra conversa e não foram alterados.

| Etapa                  | Evidência                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| Upgrade DISABLED       | Dois legados QUEUED, validity_version=0, attempts=0; seis drafts históricos sem jobs                    |
| Ativação ADMIN         | LIVE, geração 3/fronteira 9; nenhum job criado ou legado promovido                                      |
| Oi                     | Draft sequence 10; um job QUEUED, validity_version=1, attempts=0; intake NAME                           |
| Cliente Validade       | Sequence 10 CANCELLED/PROMPT_SUPERSEDED; sequence 11 QUEUED; intake PRODUCT                             |
| Claim técnico único    | Sequence 11 PROCESSING, attempts=1, token presente, dispatch_started_at NULL                            |
| Consórcio              | Sequence 11 CANCELLED/PROMPT_SUPERSEDED, token revogado; sequence 12 QUEUED/attempts=0; intake LOCATION |
| Begin com token antigo | Erro SQLSTATE 40001; nenhuma mudança de job/evento, nenhum provider                                     |
| Desativação ADMIN      | DISABLED, geração 3/fronteira 9; último job retido, sem execução                                        |

Claim às 19:18:35.049 UTC; invalidação às 19:19:01.800 UTC, 26,751 segundos depois, dentro do lease de dois minutos. A tentativa posterior com o token antigo foi executada somente após comprovar CANCELLED/token NULL e rejeitada com 40001. Foi cercada por savepoint/rollback, sem executar worker/provider. O erro reúne estado/token/lease; a remoção do token e o cancelamento antes de expirar o lease foram comprovados separadamente pelos registros do banco.

Estado final: cinco jobs (dois legados QUEUED versão 0, dois novos CANCELLED versão 1 e último QUEUED versão 1), 14 eventos de transporte e zero messages OUTBOUND globalmente. Todos os jobs têm dispatch_started_at, provider_kind e provider_message_id NULL. Nenhum evento DISPATCH_STARTED ou ACCEPTED_FAKE. Antes de desligar, somente sequence 12 atendia à validade/precedência da geração atual; DISABLED impede novos claims/dispatch. Drafts anteriores continuam preservados. Não houve chamada de envio Meta; o usuário confirmou ausência de resposta no aparelho após a saudação.

### RLS e limites da prova

No PostgreSQL remoto, sob role authenticated e claims transacionais de cada perfil ativo, ADMIN viu uma configuração, cinco jobs e 14 eventos. Bruna e Cida receberam zero linhas nas três tabelas, sem escrita direta ou EXECUTE das RPCs técnicas. Essa rodada comprova RLS SQL real, não representa novos logins no navegador nem chamadas PostgREST com JWT de usuário. A UI/Auth anterior permanece documentada nas fases anteriores.

Ativar/desativar usou a RPC ADMIN existente com perfil ativo previamente identificado; claim e begin usaram as RPCs existentes sob service_role SQL, via conexão administrativa controlada. Não houve DML direto em jobs/config/events. Operações foram limitadas à conta Meta de teste, IDs observados, pré-condições e locks, com TLS/CA verificados. O begin negativo nunca chamou provider; nenhum worker/cron foi iniciado. Não houve nova migration, mudança de RLS, credencial de envio ou alteração de configuração Meta.

Recibos e snapshots sanitizados em work/phase03b2b1-staging, fora do Git. O token do claim ficou somente em arquivo local privado durante a verificação, sem log, e foi descartado após a prova. Não versionar credenciais ou dados pessoais. Somente README.md, AGENTS.md, VALIDATION.md e PHASE03B2B1_REVIEW.md foram atualizados para o marco; código e migrations permaneceram intactos. Formatação conferida nesta atualização documental; os 471 testes e 30 cenários nativos abaixo pertencem à validação da implementação e não foram reexecutados para esta alteração exclusiva de documentação.

## Histórico: Fase 03B2B1 — revisão local em 16/11/2026

Base `phase-03b2a-homologated` / `2e2c3a5`. Validação realizada localmente; publicação posterior autorizada somente em `phase-03b2b1-review`, com Preview bloqueado, sem merge na main/deploy/tag. Migration nova `202611160013_whatsapp_prompt_validity.sql` ainda exclusivamente local. Relatório técnico e decisões: [PHASE03B2B1_REVIEW.md](PHASE03B2B1_REVIEW.md).

| Comando           | Resultado final                           |
| ----------------- | ----------------------------------------- |
| pnpm lint         | Código 0                                  |
| pnpm typecheck    | Código 0                                  |
| pnpm test         | Código 0; 471 testes em 22 arquivos       |
| pnpm build        | Código 0; 16 rotas, nenhuma rota de envio |
| pnpm format       | Código 0                                  |
| pnpm format:check | Código 0                                  |

32 testes novos em relação aos 439 anteriores: 28 de validade/ordenação/fencing/grants, dois de upgrade e dois de diagnóstico. Dois testes anteriores de falha transitória foram ajustados à regra explícita da 013: sem retry automático após dispatch; recusas conhecidas terminam FAILED. O teste de banco da outbox agora aplica 013 após comprovar o upgrade antigo 011→012. Regressões 01–03B2A aprovadas. Uma anotação de tipo ausente na fixture de upgrade foi corrigida durante a validação; os resultados da tabela são da execução final.

Casos permanentes A–N: supersessão de NAME e correção, batch, conversão manual/close, completion acknowledgement, PROCESSING pré-begin revogado, dispatch iniciado/RECONCILIATION_REQUIRED bloqueantes, estados terminais, paralelismo entre conversations, índice de PROCESSING único, duplicatas e gerações antigas. Rollback de invalidação/auditoria nas três transições. Begin revalidado independentemente dos triggers na fixture local; worker ligado ao begin SQL nunca chama provider após invalidação. Roles API não alteram versão, sequência ou motivo.

Upgrade 012→013: fixture de dois QUEUED nas gerações 1 e 2, transporte DISABLED, zero attempts/OUTBOUND. A 013 preserva campos anteriores dos jobs, config, eventos e drafts; adiciona versão 0 e sequência, sem promover legado nem ao reativar. Preflight recusa dois PROCESSING legados da mesma conversation antes de alterar schema/dados.

PostgreSQL nativo 17.11 local, conexões TCP independentes: **10 novos cenários de validade/ordem**, **13 cenários anteriores da outbox** e **7 cenários anteriores do intake** aprovados. Oito corridas observaram espera real por lock, nos dois sentidos de begin/inbound, begin/conversão, begin/close e draft/claim. Workers da mesma conversation não ultrapassam predecessor; conversations diferentes iniciam antes de qualquer commit. Zero OUTBOUND, nenhum deadlock permanente ou timeout inesperado. PGlite não foi usado como prova de concorrência.

Migrations 001–012 comparadas por SHA-256 contra 2e2c3a5: doze idênticas. Arquivos alterados/novos verificados contra secrets locais sem exibir valores; zero correspondências. Sem credencial, endpoint ou chamada de envio Meta, cron ou executor automático novos. Provider permanece DISABLED/FAKE apenas em testes. Build lê configuração local existente sem conectar ao remoto; .env.local não foi modificado nem versionado. Logs e hashes em work/phase03b2b1 fora do Git; PostgreSQL local encerrado e senha temporária descartada.

Nenhum db push/dry-run remoto, acesso ao Supabase remoto, execução de jobs remotos, mudança de transporte remoto, alteração Meta ou publicação foi feito nesta fase. A homologação remota continua na 012. A 013 depende de revisão, autorização e homologação próprias; os resultados locais não equivalem a Auth/PostgREST remoto.

## Fase 03B2A homologada em staging — 16/11/2026

Migration 012 aplicada remotamente com autorização; migration list confirmou 001–012 iguais no local e remoto. Código funcional `d0ed2a7` publicado por fast-forward na main. Deployment `dpl_3MR1MreJDmhpw9YHYfxyPK6Xqh1M` READY, associado a https://motive-leads-staging.vercel.app. As mensagens do teste foram recebidas em 13/11; a última conferência e desativação ocorreram em 16/11.

### Fronteiras verificadas com tráfego real

| Momento                              | Modo / geração / fronteira | Resultado                                                      |
| ------------------------------------ | -------------------------- | -------------------------------------------------------------- |
| Upgrade, antes da ativação           | Config ausente = DISABLED  | Seis drafts históricos preservados, zero jobs, zero OUTBOUND   |
| Primeira ativação                    | LIVE / 1 / 6               | Zero jobs históricos                                           |
| Primeiro inbound: saudação           | LIVE / 1 / 6               | Draft 7, um job QUEUED geração 1, attempts 0                   |
| Desativação e inbound: Cliente Teste | DISABLED / 1 / 6           | Draft 8, sem job; total permanece um                           |
| Reativação                           | LIVE / 2 / 8               | Draft 8 continua sem job; job da geração 1 retido              |
| Inbound: Consórcio, 13/11 às 12:24   | LIVE / 2 / 8               | Draft 9, exatamente um novo job QUEUED geração 2               |
| Desativação final                    | DISABLED / 2 / 8           | Dois jobs QUEUED retidos, attempts 0, dispatch_started_at NULL |

Estado final: nove drafts na conta de teste (seis históricos e três desta rodada), dois jobs, seis eventos de transporte, zero messages OUTBOUND no banco. Os seis eventos são duas ativações, duas desativações e dois enqueues. Os três inbounds permanecem na conversa nova sem lead; coleta em LOCATION. O usuário confirmou que não recebeu respostas da Motive, inclusive depois de Consórcio. Nenhum claim, begin, runOutboundOnce, provider, cron ou chamada de envio Meta foi executado.

### Autorização e limites da evidência

ADMIN autenticado no staging viu Ativo/Desabilitado, Na fila, Tentativas 0/5 e aviso de job retido. Cida autenticada abriu uma conversa atribuída ao seu lead, com seis inbounds preservados, sem painel de intake/drafts ou transporte.

Leituras no PostgreSQL remoto sob role authenticated e identidade de cada perfil: ADMIN viu uma configuração, dois jobs e seis eventos; Bruna e Cida receberam zero linhas nas três tabelas. Nenhum desses perfis possui escrita direta nas tabelas ou EXECUTE das RPCs técnicas verificadas. Essa prova SQL de RLS é distinta do login/UI real: a sessão visual AGENT conferida nesta rodada foi a de Cida, não a de Bruna.

As quatro mudanças de modo usaram exclusivamente a RPC administrativa existente, pela conexão PostgreSQL controlada, com role authenticated e claims transacionais do ADMIN ativo previamente identificado. Não foram chamadas HTTP com JWT do navegador. Conta de teste exata, pré-condições, locks, TLS com CA/rejectUnauthorized=true e recibos locais antes do commit limitaram as operações. Não houve DML direto em config/jobs/events, mudança de schema/RLS ou configuração Meta. Nenhuma credencial foi adicionada ou registrada.

Evidências e recibos sanitizados permanecem fora do Git em work/phase03b2a-staging. A conexão utilizou o session pooler já registrado pela CLI para o mesmo projeto, sem modificar .env.local. Não foram executados testes de worker/concorrência no remoto; seus resultados locais anteriores continuam registrados abaixo.

### Encerramento e gates da 03B2B

Marco: `phase-03b2a-homologated`. Transporte final DISABLED; jobs de teste retidos e sem execução. Esta homologação comprova outbox/fronteiras, não transporte real. Antes de qualquer envio na 03B2B, implementar e revisar invalidação/cancelamento de prompts obsoletos e ordenação por conversa. Nunca transformar drafts históricos em fila, nem retomar jobs antigos indiscriminadamente.

Somente README.md, AGENTS.md, VALIDATION.md e PHASE03B2A_REVIEW.md foram atualizados para registrar o encerramento; nenhum código funcional ou migration foi alterado. Formatação verificada nesta atualização documental; os 439 testes e demais checks registrados na revisão local não foram reexecutados por esta mudança exclusiva de documentação.

## Histórico: Fase 03B2A — revisão local em 12/11/2026

Base: phase-03b1-homologated (`e0cc6e7`). Migration nova `202611120012_whatsapp_outbound_outbox.sql`, exclusivamente local. Relatório de arquitetura, schemas, grants, RLS, locks, estados, retry, recuperação, limites e lista completa de arquivos: [PHASE03B2A_REVIEW.md](PHASE03B2A_REVIEW.md).

| Verificação       | Resultado                                                         |
| ----------------- | ----------------------------------------------------------------- |
| pnpm lint         | Código 0, sem erros ou avisos                                     |
| pnpm typecheck    | Código 0, TypeScript strict                                       |
| pnpm test         | Código 0; 439 testes em 20 arquivos (379 anteriores + 60 novos)   |
| pnpm build        | Código 0; 16 rotas, sem rota nova de envio ou executor automático |
| pnpm format:check | Código 0                                                          |

35 testes novos de banco, 10 de worker, 6 de UI e 9 de segurança do harness local. Banco novo com 001–012 e upgrade 011→012 com seis drafts existentes exercitados. Ativar após o upgrade gera zero jobs; somente draft novo elegível cria job, e desativar/reativar não recupera backlog. Falhas em job/auditoria e na conclusão revertem toda a transação do inbound. Grants efetivos, ADMIN/AGENT/inativo, escrita direta negada, token/lease, backoff/limite e nenhuma message OUTBOUND por draft/job/aceitação fake foram verificados.

PostgreSQL 17.11 nativo local: **13 cenários novos de concorrência/crash aprovados**, mais **7 cenários anteriores do intake aprovados** com 012 aplicada. Conexões TCP independentes, esperas por locks observadas, SKIP LOCKED comprovado com primeira transação ainda aberta, dois jobs processados em paralelo. Backend encerrado antes de dispatch recupera para QUEUED com backoff; depois de dispatch exige RECONCILIATION_REQUIRED. Zero mensagens OUTBOUND em todos os cenários. Sem deadlock permanente/timeout inesperado. Não se usa PGlite como prova dessas disputas.

Benchmark local de duas conexões e 40 operações/cenário: uma conversa 329,4 operações/s (p95 33,2 ms); múltiplas conversas da mesma conta 364,0/s (p95 26,1 ms); múltiplos jobs com aceite fake 536,9/s (p95 5,9 ms). São medições curtas sem rede Meta/HTTP/TLS remoto; não representam capacidade do staging. Lock antigo por conta preservado.

Integridade: migrations 001–011 comparadas por SHA-256 com e0cc6e7, onze idênticas. Segredos locais foram comparados sem exibir valores contra os arquivos alterados/novos; zero correspondências. Os 17 arquivos JS em .next/static não contêm esses valores ou nomes das variáveis privadas verificadas. .env.local não foi alterado/adicionado ao Git; nenhuma dependência nova ou credencial de envio.

Publicação autorizada somente em phase-03b2a-review, com git.deploymentEnabled dessa branch false no vercel.json. Main/tag homologada continuam e0cc6e7. Nenhum db push ou acesso ao banco remoto nesta implementação, nenhum envio real, alteração Meta, configuração de projeto Vercel ou tag nova. Sem homologação remota de 012/Auth/PostgREST/UI: ela depende de revisão/autorização posterior.

Limites explícitos: adapter real/evidência de provider/reconciliação ficam para 03B2B; jobs antigos permanecem retidos; ordem de mensagens entre transações e validade/ordem de prompts antes do envio real precisam de política própria. O worker é server-only, provider padrão DISABLED, FAKE somente em testes e sem cron/rota automática. Não há exactly-once externo.

Resultados brutos locais fora do Git: work/phase03b2a/concurrency.json, benchmark.json e intake-regression.json. Cluster local encerrado após a execução; credencial temporária local descartada.

## Fase 03B1 homologada em staging — 12/11/2026

Código funcional verificado: `1538857`, publicado por fast-forward na main após aprovação do usuário. O dry-run listou somente `202611110011_whatsapp_intake.sql`; o db push autorizado aplicou somente essa migration, sem seeds/roles adicionais. Ambos retornaram código 0. Migration list confirmou todas as versões 001–011 iguais no local e remoto. Deployment `dpl_7mjx9QUjGrnKqPqTTt9s2dwvV7LU` ficou READY e a URL pública do staging passou a apontar para ele.

### Fluxo real Meta → intake → lead

Foi utilizado outro contato WhatsApp, criando conversation OPEN sem lead, sem reutilizar a conversa da 03A que já tinha vínculo. Cada mensagem foi enviada pelo usuário e conferida no painel ADMIN antes da seguinte:

| Entrada real                | Resultado observado                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| Oi, gostaria de saber mais. | ACTIVE/NAME, campos pendentes, draft perguntando o nome; saudação não interpretada como nome |
| Renan teste                 | Nome preservado como recebido; PRODUCT                                                       |
| Consórcio                   | Produto resolvido no catálogo; LOCATION                                                      |
| Vitória/ES                  | Vitória / ES em campos separados; EMAIL                                                      |
| homologacao03b1@example.com | E-mail preservado; SUPPLEMENTAL                                                              |
| Não                         | COMPLETE, informações adicionais ausentes, link para o único lead criado                     |

A última entrada gerou um lead NEW/sem responsável, com telefone derivado do contato, produto Consórcio, localidade/e-mail coletados e origem WHATSAPP_INTAKE. A lista Novos Leads passou de zero para um registro. Dois eventos de sistema apareceram: CREATED e CONVERTED_FROM_WHATSAPP_INTAKE. A conversa manteve os seis inbounds; o draft final apareceu separado, marcado como não enviado. O usuário confirmou explicitamente, no aparelho do cliente, que nenhuma pergunta ou resposta da Motive foi recebida.

### Auth, UI e acesso após distribuição

- ADMIN autenticado visualizou a sessão, os drafts preparados e o novo lead.
- Antes da atribuição, Bruna autenticada viu zero leads/conversas; ambas as URLs diretas retornaram Registro não encontrado com sessão válida.
- ADMIN atribuiu pelo fluxo normal à Bruna disponível, após confirmação. Bruna passou a acessar o lead, seus três eventos e os seis inbounds. O painel de intake/drafts não apareceu, nem controles de atribuição/transferência.
- ADMIN transferiu para Cida, ativa e compatível, confirmando o alerta Offline e a concessão de acesso. Surgiu o quarto evento (TRANSFERRED), e o mesmo lead permaneceu ASSIGNED/Distribuído, agora com Cida.
- Após a transferência, Bruna voltou a ver zero leads/conversas; ambas as URLs diretas retornaram Registro não encontrado com sessão preservada.
- Cida autenticada, ainda Offline, acessou o mesmo lead, os quatro eventos e os seis inbounds. Intake/drafts e controles de distribuição continuaram ausentes na sua UI.
- ADMIN manteve acesso ao lead e à conversation, com coleta COMPLETE e os mesmos seis inbounds após transferência.

### Conferência remota somente leitura

Consulta PostgreSQL administrativa com CA oficial e rejectUnauthorized=true, validando o mesmo projeto vinculado. Transações READ ONLY; nenhuma gravação. Foram conferidos os registros e executadas consultas sob SET LOCAL ROLE authenticated e claims locais de cada perfil real, sempre com rollback. Esses testes comprovam RLS/grants no banco; a autenticação real de usuários e a navegação/PostgREST foram verificadas separadamente pelo painel, sem extrair cookies ou tokens.

Estado final: uma sessão COMPLETE, seis turns, seis drafts DRAFT, seis messages INBOUND, zero OUTBOUND, uma conversão associada à conversation e quatro eventos do mesmo lead. Supplemental_notes NULL, creation_source WHATSAPP_INTAKE; responsável final Cida e status ASSIGNED. NEW e responsável NULL foram observados antes da distribuição e não são o estado final esperado depois dela.

| Perfil no contexto authenticated | Sessões visíveis | Drafts visíveis | Lead/conversation do teste |
| -------------------------------- | ---------------- | --------------- | -------------------------- |
| ADMIN                            | 1                | 6               | 1 / 1                      |
| Bruna após transferência         | 0                | 0               | 0 / 0                      |
| Cida responsável                 | 0                | 0               | 1 / 1                      |

Nenhum desses contextos possui INSERT/UPDATE/DELETE em sessions/drafts, SELECT em turns ou EXECUTE nas funções privadas process_whatsapp_intake/complete_whatsapp_intake. O grant SELECT de authenticated em sessions/drafts continua subordinado à RLS ADMIN-only; ausência do painel não é a única proteção.

### Resultado e limites

**Fase 03B1 homologada para o fluxo de teste solicitado, com outbound desabilitado.** Marco phase-03b1-homologated. O lead de teste permanece atribuído à Cida; nenhum atendimento foi iniciado, contato alterado ou mensagem enviada pela aplicação. A tag inclui somente documentação adicional ao código funcional verificado; migrations e aplicação não mudaram nesta conclusão.

A rodada comprova tráfego real de teste, transições, persistência, auditoria, Auth/PostgREST/UI e RLS no destino. Atomicidade por falha forçada, duplicatas e concorrência continuam sustentadas pelos 379 testes e sete cenários PostgreSQL nativos locais previamente aprovados; não foram forçadas falhas ou disputas no banco remoto. Esses testes não foram reexecutados nesta rodada operacional/documental. Formatação documental: pnpm format:check.

Riscos conhecidos preservados: ordem entre transações segue aquisição de lock; lock por conta serializa ingestões. Avaliar eventos fora de ordem e carga antes do número oficial/escala maior. A futura 03B2 depende de especificação/autorização próprias e de marco explícito de ativação, sem consumir retroativamente os drafts históricos. Não foi feita mudança na configuração Meta, habilitação de envio, acesso a número oficial ou adição de credenciais.

Evidências com detalhes operacionais ficam fora do Git em work/phase03b1-staging: progress.json, screenshots e remote-readonly-rls.json. Nenhum telefone, senha, token ou connection string foi copiado para esta documentação.

## Publicação para revisão — 12/11/2026

Publicação autorizada exclusivamente na branch `phase-03b1-review`, com base em `0309fe5`, sem alteração de main, tag, deploy ou aplicação da migration 011. Aos 21 arquivos da implementação abaixo foi acrescentado somente `vercel.json`, com `git.deploymentEnabled["phase-03b1-review"] = false`, para impedir Preview automático dessa branch. Esse bloqueio não desabilita outras branches. A primeira mensagem continua apenas iniciando NAME e gerando a pergunta; drafts históricos não constituem fila de envio. A futura 03B2 exigirá um marco explícito para habilitar transporte, sem disparar retrospectivamente os drafts da 03B1.

## Fase 03B1 — implementação e validação locais em 12/11/2026

Esta seção registra a implementação local, ainda sem aplicação remota da migration 011 ou publicação do código. Não equivale à homologação em staging. As fases anteriores permanecem registradas abaixo.

### Modelo e segurança

Migration nova: `202611110011_whatsapp_intake.sql`. As migrations 001–010 foram comparadas por SHA-256 com HEAD: dez arquivos idênticos. A 011 cria sessions (uma por conversation), turns (uma por mensagem processada) e outbound drafts (uma resposta preparada por turno, com sequência estável). Status: ACTIVE, COMPLETE e CANCELLED; etapas: NAME → PRODUCT → LOCATION → EMAIL → SUPPLEMENTAL → COMPLETE. CANCELLED fica reservado, sem operação de cancelamento nesta entrega.

A primeira mensagem elegível inicia NAME e prepara a apresentação/pergunta; não é interpretada como nome. Somente mensagens inbound text inéditas, de conversation OPEN e sem lead, alimentam a coleta. Duplicatas históricas não iniciam coleta retroativa. Nome, produto ativo, localidade, e-mail e informações suplementares são validados deterministicamente. Telefone nunca é perguntado: vem do contato/wa_id. Ausência de telefone utilizável bloqueia a conclusão para revisão manual. O resultado automático é um lead NEW, sem responsável; o produto é resolvido no catálogo, sem UUID fixo.

Funções privadas: intake_trim, intake_key, intake_product, intake_prompt, process_whatsapp_intake e complete_whatsapp_intake. Todas possuem search_path vazio e EXECUTE revogado de PUBLIC, anon, authenticated e service_role. A única entrada técnica permanece ingest_whatsapp_events, executável por service_role, com o contrato público preservado. As operações internas usam mensagens já persistidas; não aceitam actor/profile do payload. A RPC manual ADMIN-only permanece inalterada.

RLS nas três tabelas novas. authenticated recebe somente SELECT em sessions e drafts, condicionado por policy a ADMIN ativo; turns não tem leitura pela API. Nenhum papel de API recebe escrita direta, nem acesso à sequence. AGENT continua vendo apenas os dados comerciais autorizados de lead/conversation, sem leitura das tabelas de coleta. A UI ADMIN é somente leitura e escapa texto externo.

A auditoria automática registra creation_source/source WHATSAPP_INTAKE e actor_id NULL nos dois eventos técnicos (CREATED e CONVERTED_FROM_WHATSAPP_INTAKE), incluindo referência à conversation/session na conversão. A constraint continua exigindo autor nas demais ações; não há ADMIN simulado. Criação do lead, vínculo, conclusão da sessão, histórico e draft final integram a transação de ingestão.

### Verificações executadas

| Comando           | Resultado                                     |
| ----------------- | --------------------------------------------- |
| pnpm lint         | Aprovado, código 0                            |
| pnpm typecheck    | Aprovado, código 0                            |
| pnpm test         | 379 testes aprovados em 16 arquivos, código 0 |
| pnpm build        | Aprovado, código 0                            |
| pnpm format:check | Aprovado, código 0                            |

Foram acrescentados 68 testes: 61 de banco e 7 de UI/transport. Os 311 testes anteriores permanecem aprovados, incluindo Fases 01–03A, A01/A02, normalização de whitespace, HMAC, limites do webhook e RLS. Os ajustes nos testes anteriores limitam-se a aplicar a nova migration no estado final, limpar dependências via CASCADE e prover mock da consulta de intake.

A suíte cobre upgrade 010→011 sem backfill, duplicatas, respostas válidas/inválidas, aliases e ambiguidade de produtos, produto inativado antes da conclusão, telefone derivado/ausente, ordenação do lote, campos pendentes, preservação das mensagens, conclusão única, disputa com conversão manual, actor forjado, grants/search_path e RLS após atribuição/transferência. Falhas forçadas na criação do lead, vínculo, eventos CREATED/conversão, conclusão da sessão e draft revertem integralmente o inbound e o webhook_event; falha no primeiro draft também não deixa contact/conversation/message parciais.

### Concorrência em PostgreSQL nativo

Script separado: `pnpm test:intake:concurrency`, usando INTAKE_TEST_DATABASE_URL. Recusa destinos externos: exige loopback, porta explícita não privilegiada, banco vazio com prefixo motive_intake_test_, sem parâmetros de URL. Não carrega .env.local. Executado em PostgreSQL 17.11 nativo, cluster descartável local isolado, com conexões independentes e observação de espera por lock. Sete cenários aprovados além dos 379 testes:

| Cenário                                | Resultado                                                                               |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| Avanço simultâneo NAME/PRODUCT         | Serializado; etapa final LOCATION                                                       |
| Mesma mensagem final simultânea        | 1 lead, 2 eventos, zero órfãos, 1 sessão COMPLETE; segunda chamada retorna duplicates=1 |
| Mensagens finais distintas simultâneas | 1 lead, 2 eventos, zero órfãos; ambas persistidas, sem segunda conclusão                |
| Primeira conclusão sofre rollback      | Segunda conclui; 1 lead, 2 eventos, zero órfãos                                         |
| Duas conversations distintas           | 2 leads, 4 eventos, zero órfãos, 2 sessões COMPLETE                                     |
| Automática vence disputa com manual    | 1 lead, 2 eventos; sessão COMPLETE                                                      |
| Manual vence disputa com automática    | 1 lead, 2 eventos; sessão anterior preservada, sem processamento adicional              |

Também foram verificadas leitura simultânea (vínculo não aparece antes do commit) e repetição após commit. Nenhum deadlock permanente ou timeout inesperado. O lock da conversation ocorre antes da criação do lead; contas são bloqueadas em ordem estável antes da ingestão. A conclusão manual e a automática respeitam o mesmo lock da conversation.

### Arquivos desta entrega

Novos:

- supabase/migrations/202611110011_whatsapp_intake.sql
- src/domain/whatsapp-intake.ts
- src/lib/whatsapp/intake.ts
- src/lib/whatsapp/intake-transport.ts
- src/components/whatsapp-intake-panel.tsx
- tests/whatsapp-intake-database.test.ts
- tests/whatsapp-intake-ui.test.ts
- tests/whatsapp-intake-concurrency.mjs

Alterados:

- README.md
- AGENTS.md
- VALIDATION.md
- package.json
- src/app/(panel)/conversations/[id]/page.tsx
- src/components/history-list.tsx
- src/domain/types.ts
- src/lib/database.types.ts
- tests/conversation-conversion-database.test.ts
- tests/conversation-conversion-ui.test.ts
- tests/whatsapp-database.test.ts
- tests/whatsapp-homologation.test.mjs
- tests/whatsapp-ui.test.ts

### Limites e pendências

- Transporte desabilitado: os drafts nunca são enviados, nem registrados como SENT. Não há chamada Graph API, worker de envio ou access token novo. A coleta pode ser exercitada com entradas simuladas; o contato real não recebe as perguntas nesta fase. A 03B2 não deve enviar automaticamente o backlog desses drafts.
- A ordem interna de deduplicação/metadados A01/A02 permanece preservada. Depois da ingestão, as mensagens inéditas de um mesmo lote são processadas por provider_timestamp e posição original no lote. Entre entregas distintas vale a ordem de aquisição dos locks; não há reordenação global de eventos atrasados.
- O lock por conta simplifica consistência, mas serializa ingestões dessa conta. Vazão/carga precisam de avaliação antes de ampliar tráfego. O teste local de conversations distintas não promete execução paralela por conta.
- E-mail tem validação sintática conservadora, sem verificação de existência. Falta de telefone utilizável requer revisão manual. Conversão manual interrompe a utilização da coleta anterior sem reescrever sua sessão; a UI informa a interrupção.
- Auth/PostgREST/UI e operação com tráfego real da 03B1 ainda dependem de homologação em staging após revisão e autorização de aplicação. PostgreSQL local comprova concorrência SQL; não substitui essa homologação.
- Nenhum db push, migration remota, publicação Git/Vercel ou alteração na Meta foi realizado nesta entrega. Os clusters locais de concorrência foram encerrados. Segredos de .env.local não apareceram nos arquivos candidatos ao Git nem nos 18 arquivos do browser bundle verificados. Valores não foram impressos; nenhuma credencial foi adicionada.

Evidências locais fora do Git: work/phase03b1, incluindo logs dos comandos, native-concurrency.log, migration-integrity.json e security-check.json.

## Fase 03A homologada em staging — 11/11/2026

Código verificado: a50a62b (mesma árvore de aplicação de 6181b05), deployment Vercel READY publicado em 09/11/2026. Migration 010 já aplicada e histórico 001–010 sincronizado, conforme registro abaixo. Testes realizados pelo navegador com sessões reais de ADMIN, Bruna e Cida, usando o fluxo normal da aplicação, sem chamadas administrativas de escrita.

- ADMIN converteu a conversa real de teste OPEN e sem lead para Consórcio. Foi criado um lead, vinculado à conversa, com dois eventos: criação e conversão, ambos atribuídos ao ADMIN autenticado.
- Uma segunda aba, aberta antes da conversão, submeteu novamente o formulário após o primeiro sucesso. Retornou o mesmo lead; histórico continuou com dois eventos. A lista ADMIN passou de um registro preexistente para dois registros totais, sem segundo lead dessa conversão.
- Antes da atribuição, Bruna autenticada viu zero conversas e recebeu “Registro não encontrado” na URL direta, mantendo a sessão válida.
- ADMIN atribuiu pelo fluxo existente à Bruna disponível. Ela passou a ver a conversa, a mensagem original com texto/timestamp preservados e os três eventos do lead.
- ADMIN transferiu para Cida, ativa e compatível, confirmando explicitamente o aviso OFFLINE. O histórico passou a quatro eventos: criação, conversão, atribuição e transferência. O mesmo lead ficou Distribuído e sob responsabilidade da Cida.
- Após a transferência, Bruna voltou a ver zero conversas; URL direta retornou “Registro não encontrado” com sessão válida. Cida autenticada acessou a conversa, a mensagem original e os quatro eventos. ADMIN também manteve acesso após a transferência.

Resultado: Fase 03A homologada para o fluxo de teste solicitado. A conversa permanece OPEN, com uma mensagem original e o mesmo lead. O lead de teste permanece atribuído à Cida. Nenhum atendimento foi iniciado, nenhuma mensagem enviada e nenhum dado de contato foi editado.

Limites da evidência: esta rodada comprova UI/Auth/PostgREST/RLS com usuários reais. A consulta PostgreSQL administrativa somente leitura falhou por DNS (ENOTFOUND); portanto não foi produzida nova comparação de hashes de tabelas nem comprovação de atomicidade por falha forçada no remoto. Atomicidade e concorrência permanecem comprovadas pela auditoria local em PostgreSQL nativo abaixo, sem confundir com execução remota. Evidências operacionais e screenshots ficaram fora do Git, em work/phase03a-staging, sem copiar dados pessoais para a documentação.

Nesta conclusão foram atualizados somente README.md e VALIDATION.md. Migrations, RLS, código funcional, Meta e secrets permaneceram intactos. A suíte anterior aprovada mantém 311 testes/14 arquivos; não foi reexecutada nesta rodada operacional/documental. Verificação documental: pnpm format:check. O marco phase-03a-homologated registra esta homologação e não autoriza automaticamente a Fase 03B.

## Aplicação remota autorizada da Fase 03A — 09/11/2026

Após aprovação explícita do usuário, pnpm exec supabase db push --linked aplicou somente 202611060010_conversation_to_lead.sql, com código 0. A execução posterior de pnpm exec supabase migration list --linked confirmou as dez versões 001–010 iguais no local e no remoto. Nenhuma seed, role ou outra migration foi aplicada. Esta aplicação sucede o parecer histórico abaixo, que corretamente registrava a 010 ainda não aplicada na data de sua conclusão.

Código 03A autorizado para publicação em main pelo fluxo Git/Vercel. Nenhuma tag de homologação 03A deve ser criada nesta entrega; a homologação funcional ADMIN/AGENT em staging permanece uma etapa separada.

## Auditoria final da Fase 03A — concluída em 09/11/2026

Consulte [AUDIT_PHASE03A.md](AUDIT_PHASE03A.md) para o parecer completo. Nenhum defeito P0/P1/P2/P3 reproduzido. Concorrência comprovada com duas conexões independentes em PostgreSQL 17.11 nativo local: mesma conversa produziu 1 lead, 2 eventos e zero órfãos; segunda operação aguardou o lock e retornou o mesmo UUID. RLS, rollback e grants também verificados. Isso resolve a pendência de comprovação de locking em PostgreSQL nativo, mas não substitui homologação Auth/PostgREST e UI no Supabase.

Regressão reexecutada nesta auditoria: 311 testes/14 arquivos, lint, typecheck, build e format aprovados. Código e migrations preservados. Dry-run remoto autorizado pelo parecer limpo executado com código 0 e listou somente 202611060010_conversation_to_lead.sql. Migration 010 não foi aplicada remotamente; nenhum código publicado ou alteração na Meta. **Fase 03A apta para dry-run da migration 010.**

## Fase 03A — implementação local em 06/11/2026

Antes das mudanças da Fase 03A, o commit `f9581eb62f2be445e5f324a24d3dc9301952bcdd` e a tag `phase-02c-homologated` foram publicados no GitHub privado motiveseguros/MOTIVELEADS. `git ls-remote` confirmou main e tag no mesmo hash. O push desse marco pode disparar o deploy automático da integração Git/Vercel; não foi feita publicação do código 03A.

Implementação: migration `202611060010_conversation_to_lead.sql`, Server Action autenticada, formulário ADMIN com dados do contato e produto ativo, entrada na conversa e link de origem no histórico do lead. Uma RPC bloqueia a conversa, reaproveita create_lead, vincula o lead criado e registra a conversão na mesma transação. Repetição retorna o vínculo existente; primeira conversão prevalece. Sem alteração de perfil do contato ou das mensagens.

### Verificações executadas

- pnpm lint: aprovado, código 0.
- pnpm typecheck: aprovado, código 0.
- pnpm test: **311 testes aprovados em 14 arquivos**, incluindo 47 novos casos.
- pnpm build: aprovado, código 0; nova rota /conversations/[id]/convert compilada.
- pnpm format: aprovado, código 0.

Testes novos em conversation-conversion-database.test.ts, conversation-conversion-action.test.ts e conversation-conversion-ui.test.ts; mock de sessão atualizado em whatsapp-ui.test.ts. Cobrem criação/vínculo/auditoria, produto inativo/inexistente, campos inválidos, conversa fechada/ausente, repetição com dados diferentes, retorno do mesmo lead após fechamento, ingresso duplicado sem alteração, ausência de escrita direta, FK existente, ADMIN/AGENT/inativo/anon/service_role, grants/search_path, autorização antes de retornar um vínculo existente e RLS após atribuição, transferência e inativação.

Falhas forçadas na criação de auditoria, atualização do vínculo e auditoria da conversão reverteram integralmente leads, lead_events e conversa; snapshots também preservaram contacts, messages e webhook_events. A aplicação de 010 sobre banco em 009 com dados inbound existentes preservou todos os registros. As outras suítes aplicaram 001→010 do zero; regressões das Fases 01/02A e HMAC continuaram passando.

Ação de servidor testada com cliente/RPC simulados: validação antes do cliente, rejeição sem ADMIN, lista explícita de argumentos (não aceita lead_id, assignee ou actor_id), erro interno sanitizado e redirecionamento para o lead. Renderização estática testou dados preenchidos, produto ativo, indisponibilidade sem catálogo e ausência da ação para AGENT/conversa fechada/vinculada. ActionForm existente mantém botão desabilitado enquanto pending. Revisão React manteve autenticação no servidor, labels e estados de erro/carregamento sem dependências novas.

Comparação com a tag 02C confirmou **migrations 001–009 intactas**. Nenhuma política RLS ou grant de tabela foi alterado; somente EXECUTE da nova RPC é concedido a authenticated, com require_admin no corpo. Varredura de arquivos candidatos ao Git contra os valores privados de .env.local: zero ocorrências. Inspeção dos 17 arquivos JavaScript de .next/static: nenhum valor privado nem referência às variáveis secretas administrativas. O CA público já versionado não contém chave privada.

### Pendências de homologação 03A

- A migration 010 está apenas local. Nenhum banco remoto foi conectado ou alterado nesta implementação; nenhum db push executado.
- PGlite executa PostgreSQL embarcado em uma conexão: retry sequencial passou, mas contenção de duas sessões reais não foi comprovada. Homologar duas conversões simultâneas da mesma conversa: mesmo lead, um CREATED e um CONVERTED_FROM_CONVERSATION. O FOR UPDATE foi revisado, não classificado como teste concorrente aprovado.
- Homologar Auth/PostgREST, navegação do formulário e persistência em staging depois de revisar/aplicar 010 e publicar o código. Os testes locais de UI usam renderização estática e não substituem um teste de navegador autenticado da nova tela.
- Não converter automaticamente a conversa real de teste nem alterar a atribuição de Bruna. Meta, webhook, secrets, número oficial, envio e chatbot permaneceram sem alterações.

Arquivos da Fase 03A: README.md, AGENTS.md, VALIDATION.md; migration 010; src/app/actions/conversations.ts; src/app/(panel)/conversations/[id]/page.tsx e convert/page.tsx; src/components/history-list.tsx; src/domain/types.ts e validation.ts; src/lib/database.types.ts; os três novos arquivos tests/conversation-conversion-*.test.ts e tests/whatsapp-ui.test.ts.

## Fase 02C homologada com tráfego real de teste — 06/11/2026

Escopo concluído: número de TESTE da Meta → webhook de staging → pipeline autenticado/RPC Supabase → interface ADMIN, com negação de acesso à conversa sem lead para Bruna. Não representa homologação de número oficial, envio, chatbot ou publicação do app.

### Associação app/WABA

GET /v27.0/1169885138706340/subscribed_apps no Graph API Explorer inicialmente listou somente WA DevX Webhook Events 1P App (2202427980234937). Após confirmação explícita do usuário, POST no mesmo endpoint retornou success=true. O GET seguinte confirmou MOTIVE LEADS (1139169371917116) em data[].whatsapp_business_api_data.id e preservou o app interno. Access token não foi gravado no repositório, incluído em evidências ou exibido no chat; após a consulta, o campo do Explorer foi limpo.

### Entrega real e persistência

O usuário enviou do WhatsApp pessoal para +1 (555) 156-4835 o texto de teste “opa motive webhook 01”. A sessão ADMIN no staging mostrou a conversa e exatamente uma mensagem recebida, sem lead. Auditoria PostgreSQL administrativa somente leitura, com CA/TLS verificado e transação revertida, confirmou WABA 1169885138706340, Phone Number ID 1519898697862586, conta active=true, 1 contato correspondente, conversa OPEN, lead_id=NULL, 1 mensagem INBOUND/text/RECEIVED e 1 webhook_event correlacionado com processed_at preenchido e processing_error=NULL. Nenhuma mensagem foi inserida manualmente durante esta homologação.

Timestamp da Meta: 06/11/2026 10:53:45 America/Sao_Paulo; gravação: 10:53:49.750, cerca de 4,75 segundos depois. O recebimento pelo pipeline implantado exige HMAC válido; não foi capturado isoladamente o status HTTP deste POST nos logs da Vercel, pois houve entrega bem-sucedida e não foi necessário iniciar a investigação de falha.

### RLS com sessão real de Bruna

Sessão identificada na interface como Bruna Caldeira — Agente: /conversations retornou zero registros. A primeira tentativa de acesso direto coincidiu com perda de autenticação e foi considerada inconclusiva. Após novo login, repetiu-se a lista vazia e o endereço direto da mesma conversa exibiu “Registro não encontrado” / “Ele pode não existir ou estar fora do seu acesso”, com Bruna ainda identificada no cabeçalho. Ao retornar ao dashboard, a sessão permaneceu autenticada. Assim, a negação final não foi confundida com ausência de login.

Evidências locais fora do Git, em ../../work/: meta-waba-subscription-confirmed-20261106.png, meta-inbound-admin-20261106.png, meta-inbound-db-audit-20261106.json, meta-inbound-bruna-list-20261106.png e meta-inbound-bruna-denied-20261106.png. Dados pessoais não foram copiados para esta documentação.

Nenhuma alteração de código, migrations, RLS, atribuição ou leads; nenhuma publicação/redeploy, envio pela Cloud API, número oficial ou chatbot. Apenas README.md e VALIDATION.md atualizados ao concluir. Suite anterior: 264 testes aprovados; não foi reexecutada neste teste operacional sem alteração de código. As pendências históricas de subscribed_apps e entrega real registradas em 05/11 estão resolvidas neste escopo.

## Correção autorizada do WABA e configuração Meta — 05/11/2026

O painel autenticado do app MOTIVE LEADS (1139169371917116) confirmou: WABA/identificação da conta de mensagens 1169885138706340, Phone Number ID 1519898697862586 e número de teste +1 (555) 156-4835. O ID anteriormente informado como WABA, 1281001924190390, é o portfólio empresarial. Os registros históricos abaixo descrevem a configuração anterior, agora substituída.

Após confirmação explícita do usuário, foi corrigido somente whatsapp_accounts.waba_id da conta META TEST NUMBER no projeto frhivqlldgakifqdfpyv. Transação com CA/TLS verificado, advisory lock e row lock, validação exata dos valores anteriores, active=true e ausência de contatos relacionados. UPDATE limitado ao UUID e identidade anterior; uma linha retornada e COMMIT confirmado. Recibo local fora do repositório: ../../work/meta-test-waba-correction-receipt.json, com estado anterior sem credenciais. Nenhuma outra conta, mensagem, lead, migration ou política RLS alterada.

Lista restrita do provisionador, variável WHATSAPP_TEST_WABA_ID no .env.local ignorado e exemplos atualizados. Acrescentado teste que recusa o ID do portfólio como WABA; não foi criado fallback para alterar identidades divergentes automaticamente.

Callback https://motive-leads-staging.vercel.app/api/webhooks/whatsapp salvo na Meta com o verify token existente, sem expor o valor. Após retornar à configuração, URL persistida, token mascarado e tabela de campos visíveis. Messages estava automaticamente assinado; desmarcados os nove campos extras automaticamente assinados. Estado final: somente messages Assinado, versão v27.0. Evidências locais em ../../work/meta-webhook-callback-salvo.png e ../../work/meta-webhook-messages-assinado.png.

Checagem HTTP independente: GET válido 200 e challenge idêntico; token inválido 403; POST JSON sem assinatura 403. Não foi enviado payload suportado, mensagem ou chamada de envio. Nenhum access token criado. App não publicado; painel informa limitação a webhooks de teste do painel enquanto não publicado. Não foi verificado subscribed_apps separadamente nem homologado recebimento ponta a ponta Meta→RPC→banco.

Validação local: pnpm lint, pnpm typecheck, pnpm test, pnpm build e pnpm format aprovados. 264 testes aprovados em 11 arquivos.

## Execução autorizada do provisionamento remoto — 05/11/2026

Por solicitação explícita do usuário, foi adicionado o alias pnpm provision:whatsapp:test para o mesmo script do comando pnpm provision:whatsapp e executado em terminal interativo. A confirmação exata incluiu o projeto frhivqlldgakifqdfpyv e Phone Number ID 1519898697862586. O script manteve CA configurada e rejectUnauthorized=true, transação, locks e proteções de identidade.

Resultado: código 0 após COMMIT. A releitura da própria conta dentro da transação retornou name=META TEST NUMBER, waba_id=1281001924190390, phone_number_id=1519898697862586, display_phone_number=+1 (555) 156-4835 e active=true. O script não diferencia criação de reutilização na saída; não se afirma qual ocorreu.

Não houve DELETE, alteração de fixture MOTIVE HOMOLOGACAO ou outras contas pelo script, migrations/RLS, conexão à API Meta, envio ou chatbot. Nenhuma credencial foi impressa ou versionada. A execução remota foi deliberadamente autorizada neste pedido, após a criação/testes locais descritos abaixo.

## Provisionamento controlado do número de teste — 05/11/2026

Criados scripts/provision-whatsapp-test-account.mjs e scripts/lib/whatsapp-test-provisioning.mjs; comando pnpm provision:whatsapp. Schema conferido na migration 006: id UUID com default, name text (1–120), waba_id/phone_number_id text numérico (1–64), phone_number_id único, display_phone_number text (1–40), active boolean. Testes executam todas as migrations 001–009 reais no PGlite local.

O script lê apenas as cinco variáveis de configuração administrativa/teste solicitadas. O par WABA 1281001924190390 / Phone Number ID 1519898697862586 e o telefone +1 (555) 156-4835 foram explicitamente autorizados pelo usuário como número de teste; estão protegidos por lista restrita além da validação de formato. Nenhuma chamada à Meta é feita para verificar/provisionar essas informações. A identificação da conta de mensagens não foi usada porque não integra as colunas necessárias.

Antes de qualquer conexão, exige TTY e frase exata com project-ref/phone_number_id. Sem confirmação, pipe/flags ou configuração válida não conecta. Reutiliza o carregador de CA existente, ssl.ca com rejectUnauthorized=true; não aceita parâmetros sobrescrevendo TLS e não imprime URL, senha, secrets ou erros brutos. Não precisa de SUPABASE_SECRET_KEY, App Secret ou access token.

Provisionamento em transação, advisory lock e row lock, com INSERT restrito à conta e UPDATE por UUID + name + WABA + Phone Number ID esperados. Conflitos de identidade/nome e UUID da fixture são recusados. Consultas leem somente a conta pelo phone_number_id único. Atualiza display/active somente se divergirem; repetição exata não toca updated_at. Saída final contém apenas os cinco campos solicitados. Não há DELETE, alteração de outras contas nem escrita em contatos, conversas, mensagens ou eventos.

30 testes permanentes novos cobrem configuração incompleta/insegura, destino não autorizado, fixture, confirmação anterior à conexão, encerramento da conexão em falha, erros sanitizados, idempotência integral, atualização restrita, colisões e rollback após INSERT/UPDATE. Os testes não abrem banco remoto. Locks de concorrência foram inspecionados no SQL; simultaneidade com conexões PostgreSQL reais não foi homologada.

| Comando        | Resultado                                     |
| -------------- | --------------------------------------------- |
| pnpm lint      | Aprovado, código 0                            |
| pnpm typecheck | Aprovado, código 0                            |
| pnpm test      | 263 testes aprovados em 11 arquivos, código 0 |
| pnpm build     | Aprovado, código 0                            |
| pnpm format    | Aprovado, código 0                            |

Arquivos desta etapa: scripts/provision-whatsapp-test-account.mjs, scripts/lib/whatsapp-test-provisioning.mjs, tests/whatsapp-provisioning.test.mjs, package.json, .env.example, README.md, AGENTS.md e VALIDATION.md. Os três valores do número de teste foram preparados no .env.local ignorado pelo Git; credenciais existentes foram preservadas. Alterações documentais anteriores da publicação 02C1 foram mantidas. next-env.d.ts foi restaurado após regeneração pelo build.

Nenhum script remoto foi executado, nenhum banco/conta remota alterado, nenhuma migration criada ou editada e nenhuma alteração de RLS. Sem Meta, número oficial, envio, chatbot, push ou deploy nesta tarefa. Para provisionar, o operador deve executar pnpm provision:whatsapp na raiz do projeto e confirmar o destino exibido.

## Publicação autorizada da Fase 02C1 — 05/11/2026

WHATSAPP_APP_SECRET cadastrado como Secret em Production do projeto motive-leads-staging, equipe MOTIVE (motive20), sem log do valor. Implementação previamente validada com 233 testes registrada no commit `748a049f309e44fc3e63c3415c8e57eacd38dd1c` e enviada ao repositório privado motiveseguros/MOTIVELEADS. Nenhuma credencial incluída no commit; .env.local permaneceu ignorado.

O push não apresentou novo deploy na listagem consultada; foi solicitado explicitamente um deploy Git do mesmo SHA. Deployment `dpl_4usgtDF1JJwGmX6gALbSFrZqxm2i`: READY, target production no projeto de staging, build reportado de 16 segundos. Alias confirmado: https://motive-leads-staging.vercel.app.

Verificação HTTP no alias público: POST sem assinatura = 403; assinatura incorreta = 403; assinatura válida sobre `{}` = 400 por payload não suportado (autenticação aceita antes do parser, sem RPC); GET challenge com token correto = 200 e corpo exato. Nenhum payload válido para ingestão foi enviado, nenhum banco/migration/RLS alterado e nenhuma conexão Meta realizada.

Este registro e a atualização do README são documentação local posterior ao commit implantado. Os registros anteriores abaixo preservam o estado observado em cada etapa.

## Fase 02C1 — autenticação HMAC local — 05/11/2026

Implementado autenticador isolado server-only em src/lib/whatsapp/signature.ts, conectado à rota Node.js existente. Usa createHmac("sha256", App Secret textual) sobre o Uint8Array original e timingSafeEqual entre digests de 32 bytes. O header deve ter exatamente sha256= mais 64 caracteres hexadecimais; formato e tamanho são verificados antes de decodificar hex/comparar. App Secret é resolvido por requisição e não é substituído por verify token ou access token.

A leitura limitada a 3 MiB já existente foi preservada: chunks são concatenados sem decodificação, normalização ou reserialização. Só após HMAC válido ocorre UTF-8, JSON.parse, parser e persistência pela RPC existente. GET foi preservado integralmente. Assinatura ausente/malformada/incorreta retorna 403; segredo ausente/vazio ou falha de autenticação retorna 503. Guardas de transporte anteriores continuam 415/413/400; payload autenticado inválido retorna 400 e falha de persistência retorna 503, sempre sanitizados. Não foram adicionados logs de requisição.

29 testes novos em tests/whatsapp-signature.test.ts: vetor conhecido RFC 4231; sucesso pela rota real, parser real e camada de persistência real com cliente/RPC substituídos localmente; dez formas de assinatura rejeitada; ausência do segredo; não utilização do verify token; alteração de um byte; JSON equivalente com bytes diferentes; Unicode/whitespace e chunks dividindo UTF-8; hex maiúsculo; payload/JSON inválido autenticado; falha sanitizada da RPC; limites por tamanho real, Content-Length e header subestimado; GET e ausência de logs sensíveis. Spies confirmam que as rejeições não chamam JSON.parse, parser, createAdminClient ou RPC. Nenhuma conexão de teste usa Supabase remoto. O teste antigo de POST fechado foi atualizado para configurar explicitamente App Secret ausente.

Validação final executada sequencialmente:

| Comando        | Resultado                                     |
| -------------- | --------------------------------------------- |
| pnpm lint      | Aprovado, código 0                            |
| pnpm typecheck | Aprovado, código 0                            |
| pnpm test      | 233 testes aprovados em 10 arquivos, código 0 |
| pnpm build     | Aprovado, código 0                            |
| pnpm format    | Aprovado, código 0                            |

A suíte mantém 44 testes SQL da Fase 01, 63 testes de banco WhatsApp (incluindo A01/A02/F03, upgrades, RLS e atomicidade), além das regressões de UI, validação e scripts. Os testes HTTP usam requisições locais e mocks apenas na fronteira administrativa do banco; não são homologação de entrega real da Meta.

O build usou .env.local, ignorado pelo Git, com WHATSAPP_APP_SECRET exclusivamente server-side. Foram examinados os 18 arquivos de .next/static: nenhum contém os valores do App Secret, Supabase Secret ou verify token; nem a referência WHATSAPP_APP_SECRET aparece nesses assets. A varredura de 109 arquivos versionados/novos também não encontrou esses valores. Nenhuma secret foi incluída em código, testes ou documentação. next-env.d.ts, regenerado pelo build, foi restaurado ao conteúdo anterior para evitar alteração fora do escopo.

Arquivos desta fase: src/lib/whatsapp/signature.ts (novo), src/app/api/webhooks/whatsapp/route.ts, src/lib/whatsapp/contracts.ts (comentário), tests/whatsapp-signature.test.ts (novo), tests/whatsapp-webhook.test.ts, .env.example, README.md, AGENTS.md e VALIDATION.md. .env.local recebeu o segredo fora do Git; README/VALIDATION preservam também os registros locais anteriores da Fase 02B.

Vercel preparada por instruções para cadastrar WHATSAPP_APP_SECRET como Secret antes de um futuro deploy. Não houve configuração remota, commit/push, deploy, conexão Meta, cadastro de número, envio, chatbot, alteração de leads/distribuição, banco ou RLS. As nove migrations 001–009 permanecem intactas e nenhuma migration foi criada. O staging segue executando a Fase 02B com POST 503, até publicação explicitamente solicitada desta implementação.

## Challenge configurado no staging — 04/11/2026

O usuário informou que entrou como ADMIN e Bruna no endereço público para conferir Auth/RLS fora de localhost. Essa confirmação é do usuário; o agente não repetiu login com essas contas.

WHATSAPP_WEBHOOK_VERIFY_TOKEN foi gerado com 32 bytes aleatórios criptográficos, preservado no .env.local ignorado pelo Git e cadastrado como Secret somente em Production do projeto motive-leads-staging. É um segredo próprio de challenge, não access token da Meta. As variáveis administrativas PostgreSQL permanecem exclusivamente locais.

Redeploy `dpl_9WwEHjpBxBKDBjB9sxWzm7cMrzTz` READY, mesmo commit `251d4786bf7936df1db932b3f1ab0a8a08e19622`, build reportado de 39 segundos. URL estável: https://motive-leads-staging.vercel.app. Testes HTTP reais no endpoint público:

- GET com mode=subscribe, token correto e challenge fictício: 200, corpo exatamente igual ao challenge, Cache-Control: no-store.
- GET com token incorreto: 403.
- GET sem token: 403.
- POST com JSON fictício vazio: 503; o token GET não habilitou ingestão.

Nenhuma interação com a Meta, access token, mudança de código, migrations, RLS ou banco. O valor do verify token não foi impresso nem incluído nos arquivos versionados. README.md e VALIDATION.md registram esta configuração localmente, sem novo commit/push. Os resultados do primeiro deploy abaixo são históricos.

## Primeiro deploy de staging — 04/11/2026

Fase 02A encerrada como homologada por declaração do usuário. Primeiro deploy da Fase 02B na equipe MOTIVE (`motive20`), projeto `motive-leads-staging`, repositório privado `motiveseguros/MOTIVELEADS`, branch `main`, commit `251d4786bf7936df1db932b3f1ab0a8a08e19622` (tag `phase-02a-homologated`).

- Deployment: `dpl_ZmCAVZzgJPGRWg8i1a2htms1QK6j`, estado READY.
- URL estável: https://motive-leads-staging.vercel.app
- Next.js 16.4.3; build remoto e verificação TypeScript concluídos. Build reportado pela Vercel: 33 segundos. pnpm 10.28.0 selecionado automaticamente; configuração Node 26.x. O requisito aberto `engines.node >=22.12.0` gerou aviso sobre upgrades futuros, sem falha.
- Somente três variáveis em Production: URL e publishable key como Config; SUPABASE_SECRET_KEY como Secret (metadado API sensitive). Nenhuma variável administrativa PostgreSQL foi enviada.
- GET `/` redirecionou para `/login`, HTTP final 200; formulário real conferido visualmente no navegador.
- GET `/conversations` sem sessão retornou 307 para `/login`.
- POST `/api/webhooks/whatsapp` com corpo fictício `{}` retornou 503 e mensagem de autenticidade não configurada.
- Secret ausente do HTML da página de login e dos dez arquivos JavaScript referenciados por ela, todos com HTTP 200. Essa conferência se limita aos assets carregados nessa página.
- Consulta de logs de execução com level:error, entre 19:57:17 e 20:02:17 UTC, retornou zero registros. A janela inicial de uma hora não era suportada pela retenção do plano Hobby; foi usada a janela de cinco minutos. Nenhuma integração adicional de monitoramento foi configurada nesta tarefa.

Não foi realizado login com usuário real neste domínio nem retestada a operação autenticada de ADMIN/AGENT. Não houve aplicação de migrations, db push, alteração de banco/RLS, conexão Meta ou habilitação do recebimento real. Nenhuma credencial foi adicionada aos arquivos versionados. As alterações locais desta etapa são documentais (README.md e VALIDATION.md), posteriores ao commit implantado; não modificam a aplicação publicada. Os relatórios históricos abaixo preservam as limitações vigentes em suas respectivas datas.

## Vínculo administrativo autorizado da fixture — 28/10/2026

Operação solicitada explicitamente pelo usuário: localizar MOTIVE HOMOLOGACAO e um lead de Consórcio atribuído à Bruna, vincular a conversa e preparar reversão específica. A consulta remota somente leitura encontrou uma única conversa OPEN com lead_id NULL e um único lead de Consórcio em IN_PROGRESS atribuído à Bruna Caldeira ativa. A conexão utilizou o CA configurado com verificação TLS.

Após validação local, o vínculo remoto foi aplicado por conexão administrativa em transação e confirmado por releitura após COMMIT em 28/10/2026 18:08:23 UTC. Foram revalidados fixture completa, IDs, revisão, produto ativo, funcionário ativo, atribuição atual e status aberto. Houve apenas UPDATE de conversations.lead_id; updated_at foi atualizado pelo trigger existente. Lead, atribuição e histórico da Fase 01 não foram modificados. Sem migration, alteração de schema/RLS, db push, Meta ou envio.

Recibo durável salvo antes do commit em .homologation/whatsapp-lead-link.json, ignorado pelo Git, com IDs/revisões e sem credenciais. Não apagar/editar o recibo enquanto o vínculo estiver ativo. Reversão disponível via pnpm homologate:whatsapp:unlink, com confirmação interativa de projeto/conversa. Ela somente remove o vínculo registrado se fixture, lead e revisão continuarem iguais. A reversão não foi executada no remoto, pois o objetivo é manter o vínculo para homologação. O cleanup geral continua bloqueando fixture vinculada. O teste local comprova que a reversão libera o cleanup sem modificar o lead.

Validação isolada com ambiente fictício, sem copiar .env.local/certificado/recibo: pnpm lint, pnpm typecheck, pnpm test, pnpm build, pnpm format e pnpm format:check aprovados, código 0. **204 testes em 9 arquivos**, incluindo 8 novos casos de vínculo/reversão, alvo divergente, revisão alterada, recibo de outro projeto, falha de persistência do recibo e preservação do lead/histórico. Migrations 001–009 idênticas por SHA-256.

Evidências locais: ../vinculo-homologacao/; resultado remoto contém apenas IDs operacionais, revisão e confirmação, sem secrets. Essa confirmação comprova a alteração SQL e sua releitura, não representa teste de login/UI da Bruna ou integração Meta.

## TLS dos scripts PostgreSQL com CA oficial — 28/10/2026

Homologação e cleanup usam o runtime compartilhado com SUPABASE_DATABASE_CA_PATH obrigatório. O caminho pode ser absoluto ou relativo à raiz do projeto. Antes de criar Client, o arquivo deve existir, ser um arquivo legível e conter certificado PEM válido. Erros de leitura/formato são sanitizados, sem conteúdo do certificado, paths, connection string, senha ou secret.

O Client recebe ssl com ca igual ao conteúdo do arquivo e rejectUnauthorized true. A conexão administrativa não depende de sslmode=require: a URL é decomposta em campos e não é passada ao driver como connectionString. Os parâmetros aceitos anteriormente não substituem ssl. O diagnóstico sanitizado existente permanece intacto; não há fallback que desabilite TLS.

Validação executada em cópia dos fontes com variáveis fictícias, sem copiar .env.local ou o certificado do usuário: pnpm lint, pnpm typecheck, pnpm test, pnpm build, pnpm format e pnpm format:check aprovados, código 0. **196 testes em 9 arquivos**: 10 testes novos de CA, 2 casos de configuração ausente/vazia e regressões anteriores aprovadas. Testes do certificado usam CA público incluído no Node, sem rede. Evidências em ../tls-homologacao/.

Nenhuma homologação ou cleanup remoto foi executado nesta alteração. Migrations 001–009 permanecem idênticas por SHA-256; RLS, regras de negócio, banco e integração Meta não foram alterados. A conexão TLS real permanece para execução manual com o CA oficial configurado pelo operador.

## Diagnóstico temporário PostgreSQL — 28/10/2026

Habilitado somente em scripts/homologate-whatsapp-remote.mjs. Em falha de db.connect(), expõe apenas name/code reconhecidos, mensagem sanitizada por padrões fixos e classificação provável. Conteúdo variável e mensagens não reconhecidas são ocultados; nenhum stack, cause, detail, host, usuário, senha ou secret é repassado. O cleanup mantém o diagnóstico anterior. TLS verificado e confirmação interativa permanecem obrigatórios.

Validação em cópia local dos fontes com ambiente fictício e sem .env.local: lint, typecheck, test, build, format e format:check aprovados (código 0). **184 testes em 8 arquivos**, incluindo 13 testes novos de classificação, mensagens com credenciais e campos extras maliciosos. Logs em ../diagnostico-postgresql/.

pnpm homologate foi executado no projeto e retornou código 1: "Execute em terminal interativo; confirmação por pipe ou flag não é aceita." O executor de terminal interativo também falhou com erro 740 do Windows. A execução parou antes da conexão administrativa; nenhum diagnóstico de uma falha PostgreSQL real foi obtido e nenhuma operação remota foi iniciada. É necessário executar o comando em terminal interativo e confirmar o projeto para verificar a conexão real.

Migrations 001–009 preservadas por comparação SHA-256 antes/depois; nenhum schema, regra de negócio, credencial ou integração Meta alterado. Nenhum db push.

## Scripts de homologação remota controlada

Data: 28/10/2026. Criados scripts de homologação e cleanup, sem executar contra o remoto. Migrations 006–009 e contrato da RPC foram inspecionados antes das alterações. Os grants de 006 exigem conexão administrativa adicional para preparar a conta, consultar e limpar fixtures; essa opção foi aprovada pelo usuário. A ingestão permanece exclusivamente pela RPC HTTP com secret server-side.

Execução local final aprovada: **171 testes em 7 arquivos** (145 anteriores + 26 testes de segurança dos scripts).

| Comando           | Resultado            |
| ----------------- | -------------------- |
| pnpm lint         | Aprovado, código 0   |
| pnpm typecheck    | Aprovado, código 0   |
| pnpm test         | Aprovado, 171 testes |
| pnpm build        | Aprovado, código 0   |
| pnpm format       | Aprovado, código 0   |
| pnpm format:check | Aprovado, código 0   |

Validação completa executada em cópia dos arquivos próprios, com dependências instaladas offline a partir do cache local e variáveis fictícias, sem copiar .env.local ou supabase/.temp. O script não foi executado contra Supabase remoto nem contra Meta.

Testes locais cobrem: configuração ausente/insegura, projeto divergente, pooler transacional, TLS verificado, confirmação exata, recusa sem TTY, lock ocupado, liberação após erro, payload compatível com o parser, chamada somente à RPC, erros sem repassar secret, duas ingestões sem duplicar, preservação de outra conta no cleanup, conta sem ingestão, colisões, contato/mensagem/evento extra, nome/body alterados, lead vinculado e rollback de exclusões após falha forçada. Testes SQL usam migrations reais 001–009 em PGlite; HTTP é simulado. A fixture do teste de lead utiliza create_lead com ator fictício para preservar a auditoria da Fase 01.

Os dois entrypoints também foram executados em diretório temporário isolado: sem .env.local recusaram configuração; com .env.local inteiramente fictício e sem terminal interativo recusaram antes de conectar. Os diagnósticos não continham as sentinelas de secret ou senha. Não há modo --yes nem bypass de confirmação.

Arquivos criados:

- scripts/homologate-whatsapp-remote.mjs
- scripts/cleanup-whatsapp-homologation.mjs
- scripts/lib/whatsapp-homologation-fixture.mjs
- scripts/lib/whatsapp-homologation-db.mjs
- scripts/lib/whatsapp-homologation-runtime.mjs
- tests/whatsapp-homologation.test.mjs

Arquivos alterados: package.json (comandos e pg 8.23.1 como devDependency), pnpm-lock.yaml, vitest.config.ts (inclui testes .mjs), .env.example (somente variáveis opcionais vazias), README.md, AGENTS.md e VALIDATION.md. Nenhum arquivo de src/ foi alterado. Migrations 001–009 permanecem idênticas, comprovadas por hashes; nenhuma nova migration/schema/grant foi criado ou alterado.

Comandos de operação futura: pnpm homologate e pnpm homologate:whatsapp:cleanup. Consulte os pré-requisitos e valores determinísticos no README. A conexão PostgreSQL administrativa deve apontar ao mesmo projeto da API; nenhuma senha real foi adicionada ao Git. O POST permanece fechado/503 e Meta desconectada. Não há access token Meta, envio ou bot.

Logs e evidências: ../homologacao-remota-scripts/. O sucesso local não comprova conectividade, certificados, grants efetivos, Auth/PostgREST ou concorrência no Supabase real; essa homologação só ocorrerá quando o operador configurar o ambiente e confirmar os comandos.

## Correção exclusiva de F03/P3 — migration 009

Data: 28/10/2026. Escopo: normalização explícita de display_name antes de preencher contatos. Migrations 001–008 preservadas. Nenhuma alteração de RLS, autorização, identidade da mensagem, POST fechado/503 ou regras da Fase 01. Nenhum db push, conexão Meta ou credencial nova.

A 009 usa o conjunto Unicode White_Space enumerado no README e no SQL. Entradas somente com esses caracteres viram NULL; nomes válidos têm apenas as bordas aparadas. Nomes existentes com conteúdo e caracteres internos são preservados. Valores históricos vazios/whitespace-only são convertidos para NULL, sem reescrever mensagem, conversa ou evento técnico. Grants e assinatura da RPC permanecem iguais; não foi necessário alterar database.types.ts.

Foram adicionados 17 testes permanentes em tests/whatsapp-database.test.ts: oito casos de whitespace com preenchimento válido posterior; três duplicatas com enriquecimento e conversa fechada; três casos de preservação de nome existente; bordas versus caracteres internos/payload; rollback no lote misto; upgrade 008→009 com correção restrita dos valores antigos e preservação do histórico. A01/A02 e Fase 01 continuam na suíte.

Execução final aprovada: **145 testes em 6 arquivos**, sendo 128 anteriores e 17 novos. Os 63 testes SQL WhatsApp incluem A01/A02, F03, upgrade 007→008 e upgrade 008→009; os 54 testes da Fase 01 continuam aprovados.

| Comando           | Resultado            |
| ----------------- | -------------------- |
| pnpm lint         | Aprovado, código 0   |
| pnpm typecheck    | Aprovado, código 0   |
| pnpm test         | Aprovado, 145 testes |
| pnpm build        | Aprovado, código 0   |
| pnpm format       | Aprovado, código 0   |
| pnpm format:check | Aprovado, código 0   |

As validações de aplicação foram executadas numa cópia fiel dos arquivos próprios, com dependências locais, variáveis fictícias e sem .env.local ou supabase/.temp. A formatação final também foi executada no projeto. Nenhuma credencial real foi lida/usada e nenhum serviço remoto foi acessado.

A reprodução independente do F03 confirma que string vazia, espaços, "\t\n" e NBSP resultam em NULL e depois em "Nome válido". Os cenários originais A01/A02 continuam aprovados: duplicata com nome NULL junto de inédita resulta em duplicates=1/inserted=1; evento atrasado preserva "Nome atual". O upgrade 008→009 converte só nomes antigos sem conteúdo para NULL, preserva integralmente contato com nome útil, mensagens, conversas e eventos, e permite enriquecimento por duplicata.

Hashes SHA-256 confirmam migrations 001–008 idênticas à auditoria final. A comparação estrutural da RPC confirma que os demais trechos da 008 permanecem iguais, após desconsiderar somente a normalização. Não foram alterados RLS, grants, autenticação, regras de leads ou callbacks.

Arquivos desta correção: supabase/migrations/202610270009_whatsapp_display_name_whitespace.sql (novo), tests/whatsapp-database.test.ts, README.md, AGENTS.md e VALIDATION.md. Logs e evidências locais: ../correcao-f03/. Nenhuma migration remota foi aplicada; nenhum db push, conexão Meta ou credencial nova.

PGlite não comprova concorrência entre conexões independentes nem homologação Auth/PostgREST. As pendências de homologação real da auditoria continuam abertas; esta correção não ativa o POST.

## Correção exclusiva de A01/A02 — migration 008

Data: 27/10/2026. Escopo: apenas idempotência inbound e preenchimento de display_name. As migrations 001–007 permanecem intactas. Não foram alteradas regras da Fase 01, RLS, interface, autenticação de webhook ou envio. POST real continua fechado com 503 sem autenticador. Nenhuma credencial Meta foi adicionada e nenhuma migration remota foi aplicada.

### Migration e regras finais

202610270008_whatsapp_ingestion_robustness.sql substitui public.ingest_whatsapp_events(jsonb) com CREATE OR REPLACE, mantendo assinatura, retorno, SECURITY DEFINER, search_path vazio e EXECUTE somente para service_role. Não adiciona tabela/coluna nem modifica registros existentes ao aplicar.

Antes, todo o payload do evento participava da comparação, inclusive display_name; o upsert substituía o nome salvo pelo recebido. Agora a identidade inbound contém kind, waba_id, phone_number_id/conta resolvida, external_message_id, wa_id, type, text_body e provider_timestamp. Todos esses campos continuam imutáveis e comparados como recebidos pela RPC; campo inesperado continua recusado. O único metadado excluído da comparação é display_name. Callbacks de status não mudam.

Nome ausente, null ou diferente permite duplicata válida com identidade idêntica, inclusive junto de mensagem inédita. Duplicata não reescreve mensagem/evento técnico nem cria conversa, mesmo fechada. Payloads históricos da 007 são comparados sem display_name, preservando seu conteúdo original.

A ingestão só preenche contacts.display_name quando o valor atual é NULL e o recebido, após btrim, é não vazio. Essa regra vale para mensagens inéditas e duplicatas válidas. Nome existente nunca é substituído/apagado, mesmo por evento posterior. String vazia/somente espaços recebida é tratada como ausência; valores vazios já armazenados não são convertidos ou sobrescritos automaticamente. O primeiro nome válido processado prevalece. Atualização posterior de perfil será operação explícita distinta futura, fora desta correção.

Toda alteração, inclusive preenchimento de nome por duplicata, participa da transação do lote. Divergência real ou falha posterior desfaz as mensagens inéditas e esse preenchimento. RLS, autorização e histórico da Fase 01 continuam preservados.

### Regressões permanentes

Foram adicionados 23 cenários em tests/whatsapp-database.test.ts:

- Nome diferente, null e chave ausente são aceitos em duplicata, junto de outra mensagem inédita; preservam mensagem e evento original.
- Corpo, remetente, tipo, timestamp e conta divergentes continuam recusados sem efeitos.
- Nome NULL, vazio recebido e somente espaços permitem primeiro preenchimento válido.
- Nome existente não é substituído por nome diferente, null, vazio ou espaços.
- Evento atrasado não regride nome, tanto em chamadas separadas quanto no lote reproduzido pela auditoria.
- Reentrega com metadado diferente/ausente não cria conversa após fechamento; duplicata pode preencher nome NULL sem reabrir conversa nem reescrever evento.
- Falha no lote misto desfaz mensagem inédita e preenchimento de nome; retry válido funciona.
- HTTP sem contacts normaliza nome ausente e resulta em duplicata válida.
- Upgrade real 001–007 → 008, com mensagem previamente persistida pela 007, aceita metadado diferente e preserva auditoria.

Os testes existentes de atomicidade, RLS, POST fechado/503 e Fase 01 permanecem. Execução final: 128 testes aprovados em 6 arquivos (105 anteriores + 23 novos).

### Reexecução dos cenários da auditoria

O script original foi executado novamente contra as oito migrations em PGlite local. A cópia de execução ficou em work; relatório e evidências originais da auditoria foram preservados.

| Cenário                                                    | Após 008                                            |
| ---------------------------------------------------------- | --------------------------------------------------- |
| Repetição exata                                            | duplicates=1, inserted=0                            |
| Mesmo ID/conteúdo, nome ausente e segunda mensagem inédita | duplicates=1, inserted=1; sem erro                  |
| Evento antigo após mensagem atual                          | display_name=Nome atual; last_message_at preservado |
| Lote a-new/z-old da auditoria                              | display_name=Nome atual                             |
| Lote com conta desconhecida                                | Falha esperada, 0 mensagens e 0 eventos persistidos |

Evidência: ../correcao-a01-a02/evidencias-reproducao.json. Não foram usados tokens, contas reais ou conexão remota.

### Validação final

Execução final sequencial, todos com código 0:

| Comando                       | Resultado                                                     |
| ----------------------------- | ------------------------------------------------------------- |
| pnpm lint                     | Aprovado                                                      |
| pnpm typecheck                | Aprovado                                                      |
| pnpm test                     | 128 testes aprovados em 6 arquivos: 105 anteriores + 23 novos |
| pnpm build                    | Aprovado; 15 rotas e proxy                                    |
| pnpm format                   | Aprovado                                                      |
| pnpm format:check (adicional) | Aprovado                                                      |

As sete migrations anteriores foram comparadas byte a byte ao estado inicial: nenhuma alteração. Código de src/, testes da Fase 01 e .env.example também foram preservados. O build carregou o .env.local existente sem editá-lo; não foi aplicado SQL remotamente. Nenhuma credencial Meta foi adicionada. A comparação da função 007/008 confirmou mudanças apenas no metadado opcional, comparação de duplicidade e preenchimento de nome; locks, status callbacks, grants e demais operações foram mantidos.

Os cenários originais foram reexecutados pelo mesmo script de auditoria, alterando somente o destino do arquivo de evidências e carregando a migration 008 adicional. Os resultados históricos da auditoria permanecem disponíveis para comparação. A autenticação real, envio, chatbot e integração Meta continuam fora de escopo.

### Arquivos do projeto alterados nesta correção

- supabase/migrations/202610270008_whatsapp_ingestion_robustness.sql (novo)
- tests/whatsapp-database.test.ts
- README.md
- AGENTS.md
- VALIDATION.md

## Histórico: entrega inicial da Fase 02A

### Registro anterior — 27/10/2026

A homologação remota da Fase 01 foi informada pelo usuário. Esta etapa executa somente verificações locais; nenhuma conexão remota, db push, registro de número ou chamada à Meta foi realizada. Migrations 001–005 foram comparadas byte a byte com o início desta tarefa e permanecem intactas.

### Entrega para revisão antes da aplicação remota

- 202610270006_whatsapp_foundation.sql: cinco tabelas (whatsapp_accounts, contacts, conversations, messages, webhook_events), enums, constraints, índices, RLS, timestamps e view conversation_inbox com security_invoker.
- 202610270007_whatsapp_ingestion.sql: ingest_whatsapp_events(jsonb), RPC exclusiva de service_role, lote transacional, idempotência, locks e status monotônicos. Não altera funções/regras de distribuição da Fase 01.
- Modelo: conta → contato → conversa → mensagens; conversa pode referenciar lead, mas ingestão nunca cria lead. Unicidade conta/wa_id, uma conversa OPEN por contato/conta, ID externo de mensagem único e event_key por provider. Sem coluna ou seed de token.
- RLS: ADMIN ativo lê contas/contatos/conversas/mensagens. AGENT ativo lê contato/conversa/mensagens apenas através de lead atualmente atribuído a ele. Sem lead: apenas ADMIN. Transferência revoga acesso do antigo agente. webhook_events e escrita direta das novas tabelas são vedados aos usuários.
- Rotas: GET/POST /api/webhooks/whatsapp; páginas /conversations e /conversations/[id]. UI somente leitura, com estado vazio, paginação, erro/carregamento herdados do painel e vínculo ou ausência de lead explícito.

### Testes adicionados

- tests/whatsapp-database.test.ts: 23 cenários SQL/HTTP→SQL. Aplicam todas as sete migrations no PGlite. Cobrem unicidade de contato, idempotência de mensagem/evento, separação de contas, conversas sem lead, RLS ADMIN/AGENT/inativo/anônimo, perda de acesso após transferência, bloqueio de RPC/escrita, status fora de ordem, conta desconhecida/inativa, payload malformado/injetado, rollback de lote e retry após falha forçada.
- tests/whatsapp-webhook.test.ts: 24 cenários de challenge, POST real fechado por padrão, preservação exata dos bytes, autenticação antes de JSON, rejeição/falha do autenticador, payload/tamanho inválido, campos permitidos, callbacks, envio não configurado e proteção do painel pelo proxy.
- tests/whatsapp-ui.test.ts: 4 cenários de renderização SSR com fixtures de teste: lista, vazio, detalhe, vínculo com lead, escape de conteúdo externo e ausência de formulário de envio.
- tests/fixtures/whatsapp.ts: dados exclusivamente fictícios; nenhum token ou número registrado.
- Os 54 testes da Fase 01 permanecem sem alteração. Total confirmado: 105 testes em 6 arquivos.

### Resultado dos comandos

Execução final sequencial concluída com código 0 em todos os comandos:

| Comando           | Resultado                                                     |
| ----------------- | ------------------------------------------------------------- |
| pnpm lint         | Aprovado                                                      |
| pnpm typecheck    | Aprovado                                                      |
| pnpm test         | 105 testes aprovados em 6 arquivos (54 existentes + 51 novos) |
| pnpm build        | Aprovado; 15 rotas, incluindo as 3 novas, e proxy             |
| pnpm format:check | Aprovado                                                      |

pnpm format foi executado antes dos checks. Foram inspecionados 17 arquivos JavaScript em .next/static: nenhuma referência às variáveis privadas Supabase/WhatsApp e nenhuma chave secreta identificada. A busca em arquivos próprios do projeto não encontrou credenciais reais nem a variável Supabase antiga. Apenas .env.example é versionado, com placeholders e verify token vazio. Nenhuma secret key foi incluída no Git.

O build carregou o .env.local já existente sem alterá-lo ou imprimir seus valores. As rotas do painel/webhook são dinâmicas; nenhum cliente foi usado para acessar o banco remoto nesta execução. next-env.d.ts foi regenerado pelo Next para os tipos do build. As demais alterações anteriores do usuário foram preservadas.

### Limites e decisões verificáveis

O POST público retorna 503 sem autenticador e não grava dados, mesmo que o token do GET seja definido. A infraestrutura de processamento foi testada com authenticators locais de teste; não se declara homologação de assinatura ou integração com a Meta. O parser suporta texto de entrada e callbacks de status; outros formatos são recusados integralmente. O verify token documentado permanece vazio no exemplo, sem access token da Meta.

A RPC confirma evento técnico e mensagem na mesma transação. Se qualquer evento falha, o lote inteiro reverte, inclusive a auditoria técnica, permitindo retry sem dados parciais. processing_error é reservado para futura infraestrutura de tentativas; erros brutos não são persistidos/logados nesta fase. Estado de entrega usa precedência PENDING < SENT < FAILED < DELIVERED < READ, não ordem de chegada. Nenhuma saída real é criada ou enviada pela aplicação.

A UI usa o cliente SSR do usuário; somente processamento autenticado futuro usa o cliente administrativo. As verificações de RLS ocorrem no PostgreSQL embarcado, não em uma conta Supabase real. Renderização SSR não equivale a inspeção visual autenticada no navegador. Locks e unicidade foram exercitados em transações locais, não com concorrência de múltiplas conexões reais.

Diretório local supabase/.temp foi excluído de Git/Prettier para preservar o vínculo de CLI do usuário fora do código versionado. Nenhum arquivo de credencial local foi modificado.

### Arquivos desta etapa

- next-env.d.ts (gerado automaticamente pelo build)
- .env.example
- .gitignore
- .prettierignore
- AGENTS.md
- README.md
- VALIDATION.md
- src/app/(panel)/conversations/[id]/page.tsx
- src/app/(panel)/conversations/page.tsx
- src/app/(panel)/layout.tsx
- src/app/api/webhooks/whatsapp/route.ts
- src/components/navigation.tsx
- src/domain/whatsapp.ts
- src/lib/database.types.ts
- src/lib/whatsapp/contracts.ts
- src/lib/whatsapp/parsing.ts
- src/lib/whatsapp/processing.ts
- src/lib/whatsapp/queries.ts
- src/lib/whatsapp/sending.ts
- src/lib/whatsapp/webhook.ts
- src/proxy.ts
- supabase/migrations/202610270006_whatsapp_foundation.sql
- supabase/migrations/202610270007_whatsapp_ingestion.sql
- tests/fixtures/whatsapp.ts
- tests/whatsapp-database.test.ts
- tests/whatsapp-ui.test.ts
- tests/whatsapp-webhook.test.ts
- vitest.config.ts

## Histórico da Fase 01

Validação inicial: 23/10/2026. Última revalidação: 26/10/2026.

| Verificação                                    | Resultado                                                                                                |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| ESLint (incluindo --max-warnings 0)            | Aprovado, zero erros e zero avisos                                                                       |
| TypeScript strict / tsc --noEmit               | Aprovado                                                                                                 |
| Vitest                                         | 54 testes aprovados em 3 arquivos                                                                        |
| Banco PGlite                                   | Todas as 5 migrations aplicadas com sucesso; 44 testes SQL                                               |
| Validação de entradas                          | 7 testes aprovados                                                                                       |
| next build                                     | Aprovado; 12 rotas geradas, incluindo /_not-found, e proxy                                               |
| Compatibilidade de peer dependencies           | Sem conflitos                                                                                            |
| Formatação Prettier                            | Aprovada                                                                                                 |
| Smoke HTTP (entrega inicial)                   | /login = 200; /employees sem configuração/sessão = 307 para /login                                       |
| Inspeção visual (entrega inicial)              | Tela inicial de configuração conferida no navegador local                                                |
| Segredo no bundle de cliente (entrega inicial) | 16 arquivos JavaScript inspecionados; zero referências à variável administrativa vigente naquela entrega |

## Atualização das API keys em 26/10/2026

O cliente administrativo e o schema de validação do bootstrap agora exigem SUPABASE_SECRET_KEY. O cliente administrativo mantém import "server-only"; seu uso na Server Action continua protegido por requireAdmin(). Clientes SSR e proxy continuam usando NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Não há fallback para a variável antiga nem secret key com prefixo NEXT_PUBLIC.

Verificações desta atualização:

- pnpm lint, pnpm typecheck, pnpm test, pnpm build e pnpm format concluíram com código 0. Os 54 testes existentes passaram em 3 arquivos.
- Bootstrap executado sem configuração: recusado com código 1 e mensagem que identifica SUPABASE_SECRET_KEY, antes de qualquer acesso ao banco.
- Busca em todos os 77 arquivos próprios do projeto: nenhuma referência ao nome antigo da variável. Dependências, artefatos gerados e histórico Git não fazem parte dessa contagem.
- Os 17 arquivos JavaScript de .next/static foram inspecionados após o build: nenhuma referência à variável privada atual ou anterior, nem chave secreta identificada.
- Somente .env.example é versionado; seus valores são placeholders. Nenhuma secret key real foi fornecida, adicionada ao código ou incluída no Git.
- Nenhuma mudança nas regras de negócio, RLS, migrations, dependências ou testes. Os papéis SQL service_role permanecem válidos e foram preservados. Nenhum banco remoto foi conectado.

Arquivos alterados nesta atualização: .env.example, src/lib/supabase/admin.ts, scripts/bootstrap-admin.mjs, README.md, AGENTS.md e VALIDATION.md.

## Reauditoria em 26/10/2026

Resultado da nova execução sequencial: pnpm lint, pnpm typecheck, pnpm test, pnpm build e pnpm format concluíram com código 0. Os 54 testes passaram novamente (44 SQL, 3 de seleção e 7 de validação de entradas).

A solicitação foi conferida novamente contra o código atual. O ajuste anterior já atende ao escopo; não foi necessária nova mudança de lógica ou migration duplicada. A comparação da função com a versão anterior confirmou que apenas a condição de disponibilidade e sua mensagem de erro foram alteradas; autorização, locks, especialidade, produto, atualização e auditoria foram preservados.

A confirmação da interface foi revisada no código nesta reauditoria. O teste manual do navegador descrito abaixo pertence à auditoria anterior. Nenhum banco remoto foi conectado.

Arquivos do ajuste existente:

- src/app/(panel)/leads/[id]/page.tsx
- src/components/assignment-form.tsx (novo)
- src/domain/assignment.ts (novo)
- supabase/migrations/202610230005_assignment_availability_advisory.sql (nova no ajuste anterior)
- tests/database.test.ts
- tests/assignment.test.ts (novo)
- README.md
- AGENTS.md
- VALIDATION.md

Nesta reauditoria, somente este relatório recebeu atualização de conteúdo; a execução de pnpm format pode normalizar a formatação.

## Auditoria da disponibilidade na distribuição

Escopo: atribuição e transferência manuais pelo ADMIN. A migration 202610230005_assignment_availability_advisory.sql remove apenas a exigência de AVAILABLE da RPC. Inatividade (active=false), falta de especialidade, produto inativo, lead encerrado e autorização continuam bloqueando as operações. RLS e grants não foram alterados.

Foram atualizados os cenários anteriores que recusavam BUSY/AWAY/OFFLINE. Agora há sucesso para os quatro estados, em atribuição e transferência, e falhas para inativo, incompatível, produto inativo e AGENT. O histórico é validado nas operações bem-sucedidas; uma falha forçada na inserção do evento confirma rollback integral do lead. A proibição de execução anônima também foi verificada após substituir a RPC.

Três testes de seleção verificam prioridade de AVAILABLE, inclusão dos demais estados e exclusão de destinos inválidos. As demais regressões foram preservadas.

Teste manual local do componente real, com ação substituída apenas no harness temporário de teste e dados fictícios: AVAILABLE sem alerta; BUSY/AWAY/OFFLINE com alerta; envio sem confirmação bloqueado; atribuição e transferência confirmadas; troca de destinatário limpa confirmação; reset do formulário limpa seleção. Esse teste não acessa banco remoto nem modifica o fluxo de autenticação da aplicação.

Comandos desta revisão: pnpm lint, pnpm typecheck, pnpm test, pnpm build e pnpm format. Os cinco comandos concluíram com código 0 na execução final sequencial.

## O que foi exercitado

As migrations reais foram executadas no PostgreSQL embarcado. Os testes alternaram o papel de conexão para authenticated e anon, com identidade fornecida por um auth.uid() de teste.

Foram verificados: ADMIN/AGENT, isolamento de leads/histórico/funcionários, acesso por UUID, usuário inativo, proibição de escrita direta e promoção de perfil, atribuição com produto/especialidade/disponibilidade, transferência, histórico transacional, status esperado, ganho/perda, catálogo extensível e proteção de funcionários com leads abertos.

A auditoria registra nomes no momento da ação. O cliente não pode fornecer ou alterar eventos.

## Limites da verificação

Não foram fornecidas URL/chaves de um projeto Supabase. Portanto:

- Migrations não foram aplicadas a um banco remoto.
- Login, criação de usuários Auth, renovação de cookies e chamadas PostgREST não foram homologados de ponta a ponta.
- O painel autenticado não foi inspecionado visualmente com dados de um Supabase real.
- A concorrência foi verificada por guardas de estado esperado e inspeção dos bloqueios SQL; não foi exercitada com múltiplas conexões reais.
- Não houve deploy, conta de administrador real criada ou dados de produção alterados.
- A prévia local foi encerrada ao fim da verificação. Execute pnpm dev para reabrir.

O checklist no README descreve os passos restantes para homologação no ambiente de destino. Essas pendências não devem ser interpretadas como testes aprovados.

## Reprodução

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

A execução desta entrega usou os CLIs correspondentes via Node.js do runtime local, com os mesmos argumentos dos scripts acima. Node 24.22.1 e pnpm 11.25.0.
