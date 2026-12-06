# Regras persistentes — MOTIVE LEADS

## Conflito de revisão do handoff — correção local 017

- A 016 já foi aplicada; preservar migrations 001–016 integralmente. Branch `phase-human-handoff-conflict-review`, sem publicação ou aplicação remota automática.
- Revisão de negócio obsoleta em `set_whatsapp_conversation_automation` retorna `PT409` / HTTP 409. Não usar `40001` para essa rejeição: PostgREST 14.18 pode entrar em retry de transação. Não mascarar conflito com retry, timeout maior ou sucesso aparente.
- Escopo ampliado autorizado localmente em 06/12: a 017 substitui oito funções, trocando somente 13 códigos de rejeição explícita da aplicação por PT409 (revisão, identidade e fencing/dispatch). Preservar identidade/ACL, ADMIN, locks, idempotência, atomicidade e auditoria. A ação trata PT409 e mantém compatibilidade de apresentação com 40001 legado, sem repetir a chamada.
- Testar upgrade 016→017 e HTTP real local com `pnpm test:handoff:http`, `POSTGREST_TEST_BINARY` oficial e `OUTBOUND_TEST_DATABASE_URL` exclusivamente loopback/banco isolado. JWTs sintéticos locais não comprovam Supabase Auth remoto.
- Não capturar/substituir falhas 40001 genuínas emitidas pelo PostgreSQL. A comparação de upgrade deve comprovar que somente os 13 raises explícitos foram alterados, sem mudança dos predicados. HTTP local deve testar token inválido/revogado, lease expirado, begin repetido e persistência incompatível de resultados, uma execução SQL por requisição e preservação dos registros. Não habilitar outbound por consequência desta correção.
- O harness remoto interrompido continua bloqueado até correção revisada, aplicada com autorização própria e homologada. Sem tag do handoff enquanto a homologação Auth/PostgREST estiver pendente.

## Atendimento humano por conversa — incremento local 016

- Branch phase-human-handoff-review, Preview bloqueado. Preservar migrations 001–015; 016 é nova e local. Não publicar, aplicar remotamente, conectar número real, enviar ou alterar credenciais por consequência desta implementação.
- ADMIN ativo opera set_whatsapp_conversation_automation pela sessão; require_admin no SQL e auth.uid como único autor. AGENT não opera nem lê estado/eventos técnicos, inclusive com lead atribuído. Sem DML direto das roles API.
- Ausência de estado = AUTOMATION/revisão 0. HUMAN guarda inbounds sem executar intake. Não apagar ou reescrever dados coletados, leads, contatos, drafts ou mensagens.
- Correção P1/016: ler identidade sem lock → account SHARE → conversation UPDATE → automation/jobs; revalidar identidade após espera. Cancelamento, recuperação, falhas, aceitações e conversão manual respeitam account antes de filhos. Considerar também KEY SHARE implícito de foreign keys.
- Ingestão/ativação usam account NO KEY UPDATE: exclui outros ingressos/ativação e workers SHARE, mas permite KEY SHARE de FK no encerramento privilegiado direto, cujo trigger já recebe conversation bloqueada. Não adquirir SHARE da conta dentro desse trigger. Não remover constraints, esconder 40P01 com retry ou aumentar timeout. Os registros históricos abaixo descrevem locks anteriores; esta regra prevalece.
- Cancelar apenas QUEUED/PROCESSING sem dispatch com HUMAN_HANDOFF; revogar token atomicamente e preservar attempts. Dispatch iniciado deve manter evidência e poder ser confirmado/reconciliado.
- Retomar requer OPEN, sem lead, sessão ACTIVE ou inexistente e nenhuma tentativa PROCESSING/RECONCILIATION_REQUIRED. Usar expected_revision; retry da mesma transição não duplica auditoria.
- Retomada captura fronteira de drafts. Nenhum replay de draft ou inbound da pausa. O próximo inbound inédito apenas reapresenta a pergunta atual; duplicata não consome resume_pending. Preservar transação inteira se enqueue/auditoria falhar.
- Este controle não ativa transporte, não é coexistência, não sincroniza celular e não autoriza envio. Manter restrições do executor e os três controles de transporte.
- Validar concorrência em PostgreSQL local isolado (test:handoff:concurrency e test:handoff:locks), incluindo barreiras DENTRO das RPCs antes das FKs, além de upgrade 015→016, negações de autorização/RLS, rollback e regressões.

## Escopo

Fases 01, 02A, 02B e 02C homologadas pelo usuário. Meta inbound homologada somente com número de teste. Fase 03A homologada em staging. Fase 03B1 homologada em staging em 12/11/2026: migration 011 remota, coleta determinística sem transporte, criando lead NEW sem responsável. Preservar distribuição manual, RLS e ingestão. Sem número oficial, envio real ou IA/LLM.

## Stack

Next.js App Router nativo, TypeScript strict, Tailwind CSS, shadcn/ui, Supabase PostgreSQL/Auth/RLS, ESLint e Git. Não substituir o framework por outro runtime.

## Arquitetura

- Separar domínio/validação, UI, ações de servidor e acesso a dados.
- Produtos vêm do banco. Seguro Auto e Consórcio aparecem apenas na migration de dados iniciais.
- Não usar any, casts para esconder erros, chaves sensíveis no browser ou permissões apenas visuais.
- Funções SQL são a fonte de verdade para transições/atribuições. Não duplicar essas regras em clientes.
- Toda ação importante de lead gera auditoria transacional; não permitir edição/exclusão de histórico.
- Toda alteração de schema deve ser uma migration versionada. Depois de aplicada a um ambiente compartilhado, nunca editar uma migration existente.
- Manter database.types.ts sincronizado com migrations.
- SECURITY DEFINER precisa de search_path vazio, objetos qualificados, grants mínimos e autorização explícita.
- Server Actions verificam usuário/role no servidor e validam entradas; consultas comuns preservam RLS.
- SUPABASE_SECRET_KEY apenas no módulo server-only administrativo, bootstrap, persistência autenticada de webhooks e adapter técnico server-only da outbox (sem rota/worker automático). A UI de conversas usa sessão do usuário e RLS. Nunca prefixar a secret key com NEXT_PUBLIC.
- Nunca criar bypass de autenticação, senha fixa, modo demo disfarçado ou dados de cliente em testes.

## Permissões

ADMIN gerencia equipe, catálogo, leads e atribuições.
AGENT acessa somente seus leads, altera sua disponibilidade, inicia e finaliza atendimento.
Inativos não têm acesso, mesmo com token válido. Não usar user_metadata para conceder ADMIN.

## Operação

- Atribuir/transferir somente por ADMIN, a funcionário ativo e especializado em produto ativo. AVAILABLE/BUSY/AWAY/OFFLINE não bloqueiam a RPC.
- Na interface, mostrar disponibilidade, priorizar AVAILABLE e exigir confirmação explícita para BUSY/AWAY/OFFLINE. Disponibilidade é informação operacional, não autorização.
- Transferência retorna a ASSIGNED; encerrados não reabrem nesta fase.
- Disponibilidade é manual.
- Não desativar funcionário com lead aberto ou remover especialidade desses leads.
- Não desativar o próprio administrador.
- Preservar controle de concorrência e histórico no mesmo commit de banco.
- Novos campos/ações devem preservar loading, empty, error, labels e responsividade.

## Qualidade

Antes de concluir mudanças relevantes: pnpm lint, pnpm typecheck, pnpm test, pnpm build.
Testar regras/permissões no banco, incluindo caminhos de negação. Evitar testes que apenas reproduzem detalhes de implementação.
Executar pnpm format:check. Manter arquivos pequenos e nomes claros.
Não declarar homologação Auth/PostgREST ou deploy sem executá-los. Documentar limites e pendências reais.
Atualizar README e VALIDATION quando setup, arquitetura ou verificação mudar.

## WhatsApp — Fase 02A

- Contact não é Lead. Preservar requisitos e distribuição de leads; conversas podem não ter lead.
- Não editar migrations 001–009. A correção de A01/A02 permanece na migration 008; F03 é corrigido exclusivamente pela 009. Criar novas migrations; nunca executar db push remoto automaticamente.
- Ingestão passa por RPC atômica, somente service_role. IDs internos são resolvidos no banco, não aceitos do payload.
- ADMIN lê todas as contas/contatos/conversas/mensagens; AGENT lê somente conversas e mensagens de leads atualmente atribuídos a ele.
- webhook_events não recebe acesso de usuários; histórico não é editável/excluível pela aplicação.
- Verificar autenticidade nos bytes brutos antes de decodificar JSON. POST permanece fechado com 503 sem autenticador; token de GET não autentica POST. Não adicionar bypass de desenvolvimento.
- Nesta fase parser suporta texto e callbacks de status. Rejeitar formatos desconhecidos sem gravar dados parciais; nunca simular envio real.
- Unicidade, idempotência, timestamps monotônicos e estados fora de ordem devem ser testados no SQL.
- Não guardar tokens/headers em tabelas/logs. Persistir somente payload normalizado por campos permitidos.

## A01/A02 — política obrigatória de ingestão

- Identidade inbound imutável: kind, waba_id, phone_number_id/conta resolvida, external_message_id, wa_id, type, text_body e provider_timestamp. Diferenças reais nesses campos continuam recusadas.
- display_name é metadado opcional do contato; não participa da identidade da mensagem. Nome diferente, ausente ou null não invalida duplicata.
- Só preencher contacts.display_name se o valor atual for NULL e o recebido não for vazio após normalização explícita de whitespace da migration 009. Nunca substituir/apagar nome existente por ingestão. Primeiro nome válido processado prevalece, sem escolher o evento mais recente.
- Duplicata válida pode preencher um nome ainda NULL, mas não recria mensagem/conversa nem reescreve o histórico técnico; conversa fechada permanece fechada. Todo preenchimento participa da transação do lote.
- Atualização posterior de perfil/nome será operação explícita distinta em etapa futura; não implementá-la nesta correção.
- Preservar regressões permanentes para metadados ausentes/diferentes, divergência imutável, lote misto, eventos atrasados e upgrade 007→008.

## F03 — normalização de whitespace

- Normalizar apenas as bordas da entrada usando Unicode White_Space explícito no SQL: U+0009–000D, 0020, 0085, 00A0, 1680, 2000–200A, 2028, 2029, 202F, 205F, 3000. Resultado vazio é NULL; preservar caracteres internos e nomes existentes com conteúdo.
- A migration 009 converte somente nomes antigos vazios/whitespace-only para NULL. Não reescrever mensagens, conversas ou eventos; não alterar A01/A02, autorização ou RLS.
- Manter testes de tabulação, LF/CR, NBSP, misturas, preenchimento posterior, duplicata fechada, atomicidade e upgrade 008→009.

## Scripts de homologação remota controlada

- pnpm homologate e pnpm homologate:whatsapp:cleanup exigem confirmação interativa vinculada ao project-ref antes de abrir conexão. Nunca executar automaticamente como teste/build.
- .env.local fornece a secret para a RPC HTTP e WHATSAPP_HOMOLOGATION_DATABASE_URL administrativa do mesmo projeto para conta fictícia, leitura e cleanup. TLS verificado, sem log de credenciais. Essa separação respeita os grants existentes.
- Homologação e cleanup exigem SUPABASE_DATABASE_CA_PATH apontando para o CA oficial do PostgreSQL baixado do painel Supabase. Resolver caminhos relativos na raiz do projeto, validar leitura/PEM e usar ssl.ca com rejectUnauthorized true. A URL não depende de sslmode=require; nunca permitir parâmetros sobrescreverem o TLS, expor paths/credenciais em erros ou desabilitar verificação TLS.
- Somente a conta de homologação pode ser inserida diretamente. Contact/conversation/message são criados exclusivamente pela RPC. IDs, timestamp e payload são fixos; não aceitar overrides.
- Cleanup só por IDs e valores exatos após validar toda a fixture em transação; abortar em colisões, lead vinculado, registros extras ou conteúdo divergente. Não conceder novos grants, criar migrations nem alterar schema para esses scripts.
- Preservar testes locais de confirmação, isolamento, idempotência e rollback; não confundir testes PGlite/HTTP simulado com homologação remota.

- Exceção operacional explicitamente autorizada: vincular a conversa fictícia validada a lead aberto de Consórcio atribuído à Bruna, usando IDs inspecionados, locks, revisão esperada e recibo local antes do commit. Sem alterar lead, atribuição ou RLS. Reversão específica somente pelo recibo do mesmo projeto/lead/revisão; cleanup geral continua recusando lead vinculado. Recibo em .homologation/ ignorado pelo Git, sem credenciais.

## Fase 02C1 — assinatura do POST

- WHATSAPP_APP_SECRET é exclusivamente server-side, em .env.local ignorado pelo Git ou Vercel Secret; nunca NEXT_PUBLIC, código, testes ou logs. Fixtures de teste usam apenas segredos fictícios.
- Validar X-Hub-Signature-256 no formato sha256= mais 64 dígitos hex, calcular HMAC-SHA256 dos bytes crus com crypto nativo e comparar buffers de tamanho igual com timingSafeEqual. Não normalizar/reescrever corpo ou chave.
- Assinatura inválida/ausente: 403 antes de JSON.parse/parser/cliente Supabase/RPC. Segredo ausente: fail closed, 503 em requisições JSON dentro do limite. Guardas anteriores preservam 415/413/400.
- GET usa apenas WHATSAPP_WEBHOOK_VERIFY_TOKEN; não autentica POST. Ausência do App Secret não pode ter bypass de desenvolvimento/produção.
- Não registrar body, assinatura, digest, segredos, dados pessoais ou erros brutos. Preservar testes HMAC, bytes diferentes para JSON equivalente, limites, GET e negação de acesso ao parser/banco.
- Preparar Vercel Secret e documentação não autoriza conectar Meta, alterar o staging, fazer deploy ou aplicar migrations automaticamente.

## Provisionamento do número de TESTE

- Exceção administrativa explicitamente autorizada: pnpm provision:whatsapp pode criar/reativar/atualizar somente META TEST NUMBER para o par WABA/Phone Number ID de teste autorizado, após confirmação interativa do projeto e número. Nunca executar automaticamente.
- .env.local fornece WHATSAPP_TEST_WABA_ID, WHATSAPP_TEST_PHONE_NUMBER_ID, WHATSAPP_TEST_DISPLAY_PHONE_NUMBER, WHATSAPP_HOMOLOGATION_DATABASE_URL e SUPABASE_DATABASE_CA_PATH. Reutilizar CA com rejectUnauthorized=true; não requer secrets HTTP nem acesso à Meta.
- Recusar destinos fora da lista autorizada e colisões de identidade. Preservar MOTIVE HOMOLOGACAO, outras contas e todas as tabelas de mensagens/leads. Sem DELETE, migrations, RLS, número oficial, chatbot ou envio.
- Repetição deve preservar o estado; validar rollback, proteção da fixture e confirmação antes de conectar. Saída restrita aos cinco campos da própria conta e mensagens fixas sanitizadas.

## Webhook Meta — exceção autorizada de teste (05/11/2026)

- Usuário autorizou configurar somente o app MOTIVE LEADS 1139169371917116 e número de teste +1 (555) 156-4835, Phone Number ID 1519898697862586, WABA 1169885138706340. O ID 1281001924190390 identifica o portfólio empresarial; não usá-lo como WABA.
- Callback de staging verificado e somente messages assinado (v27.0). Preservar GET verify token distinto de App Secret do POST. Não publicar app, registrar número oficial, enviar mensagens ou ampliar assinaturas automaticamente.
- A correção administrativa autorizada do WABA foi específica para META TEST NUMBER, mantendo active=true; não tornar o provisionador permissivo para identidades divergentes.
- Configuração de callback/assinatura do campo não comprova entrega inbound, persistência ou associação via subscribed_apps. Homologar isso separadamente, sem afirmar sucesso end-to-end antes de observar.

## Fase 03A — Conversa → Lead

- Migration 010 adiciona convert_conversation_to_lead. Não aplicar remotamente ou publicar a Fase 03A sem instrução; o marco phase-02c-homologated permanece anterior a essa implementação.
- ADMIN ativo obrigatório na Server Action e na RPC, inclusive no caminho de retry. Cliente da sessão autenticada, nunca secret administrativa. AGENT não converte mesmo que tenha acesso à conversa.
- Bloquear conversa FOR UPDATE antes de decidir/criar. Conversa OPEN sem lead cria via create_lead existente, vincula UUID retornado e registra evento de conversão na mesma transação. Preservar CREATED e FK; sem lead_id/responsável/ator arbitrário na entrada.
- Primeiro sucesso prevalece. Repetição retorna lead existente sem alterar dados/histórico; não criar outro lead ou reabrir conversa. Nenhuma deduplicação global por telefone foi introduzida.
- Dados editados no formulário ficam no lead. Não sobrescrever contato nem mensagens. Atribuição continua separada pelo fluxo da Fase 01, com acesso AGENT derivado da RLS existente.
- Testar rollback nas três etapas, retry, autorização negativa, produto inválido, histórico e RLS após distribuição. Concorrência de conexões reais e UI/PostgREST permanecem pendências explícitas até homologação.

## Fase 03B1 — coleta sem transporte

- Não editar migrations 001–011: a 011 foi aplicada remotamente com autorização e homologada em 12/11/2026. Código 1538857 publicado na main; marco phase-03b1-homologated. O bloqueio de Preview abrange phase-03b1-review e phase-03b2a-review. Novas migrations/deploys e implementação da 03B2 exigem autorização própria.
- Estado/validação/idempotência/conclusão residem no banco. Somente novos inbounds chegam ao intake, na mesma transação de ingestão. Duplicata não reaplica turno, inclusive de mensagens anteriores à migration.
- Primeira mensagem abre NAME e gera pergunta; respostas seguintes avançam NAME → PRODUCT → LOCATION → EMAIL → SUPPLEMENTAL → COMPLETE. Produtos ativos resolvidos por nomes/aliases auditáveis, nunca UUID fixo.
- Telefone vem do contato/wa_id; nunca perguntar, inventar ou distribuir automaticamente. COMPLETE cria NEW sem responsável; telefone ausente exige revisão sem conclusão.
- Rascunhos DRAFT em tabela própria não são mensagens enviadas. Não ligar worker, Graph API ou transporte real, nem reprocessar backlog automaticamente. A futura 03B2 exige marco explícito de ativação; drafts históricos da 03B1 nunca devem ser enviados retroativamente.
- Conclusão técnica privada não recebe ator externo e não relaxa conversão ADMIN-only. Auditoria explícita WHATSAPP_INTAKE com actor_id NULL somente nos dois eventos de criação automática; ações humanas mantêm auth.uid().
- RLS nova: ADMIN lê sessão/drafts, AGENT recebe dados comerciais pelo lead/conversa atribuídos; nenhuma escrita direta da API.
- Preservar A01/A02/F03 e a ordem de preenchimento de display_name. Ordenar por timestamp/posição somente o processamento de intake dos UUIDs realmente novos, depois da ingestão original.
- Concorrência nativa é opt-in, exclusivamente em PostgreSQL local vazio e isolado; nunca usar conexão administrativa remota para esses testes.

## Fase 03B2A — outbox homologada, sem envio

- Fase homologada em staging em 16/11/2026 após aplicação autorizada da 012 e fast-forward de d0ed2a7 na main, com deployment READY. Marco phase-03b2a-homologated. Preview da branch de revisão permanece desabilitado. Não editar migrations 001–012.
- Preservar estado final da conta de teste: DISABLED, geração 2/fronteira 8, dois jobs QUEUED retidos com zero tentativas, nenhum OUTBOUND. Homologação não executou claim/begin/worker nem envio. Não ativar/processar/cancelar esses jobs automaticamente.
- 03B2B exige autorização e revisão próprias; resolver invalidação de prompts obsoletos e ordenação por conversa antes do primeiro envio. Nunca enviar drafts históricos ou retomar gerações antigas indiscriminadamente.
- Não editar 001–011. A 012 adiciona config/jobs/events e trigger INSERT-only de draft; não reescrever ingestão nem procurar drafts para backfill. Config ausente é DISABLED. Cada DISABLED → LIVE grava nova fronteira por conta e generation; repetição LIVE preserva a fronteira.
- Draft não é job e job não é mensagem enviada. UNIQUE draft_id; apenas novo draft dentro da transação do intake pode enfileirar. Nunca reenfileirar histórico da 03B1 ou do período desligado. Reativação não retoma jobs de geração anterior.
- Ordem de locks: conta → config → job; ativação/ingestão usam conta FOR UPDATE, claim/begin usam FOR SHARE e job FOR UPDATE SKIP LOCKED no claim. Não mudar locking legado sem medição.
- Ativação/cancelamento exigem ADMIN ativo/auth.uid no SQL. RPCs técnicas exclusivas de service_role; nenhuma escrita direta de API. ADMIN lê diagnóstico por cliente da sessão/RLS; AGENT não acessa config/jobs/events.
- Runtime somente DISABLED. FAKE restrito a NODE_ENV=test e injetado nos testes. Aceitação fake só no job/auditoria, nunca messages/wamid. Nenhum endpoint, cron ou chamada Cloud API nesta etapa.
- Claim tem token, lease de dois minutos e limite de cinco tentativas. Begin confirmado precede qualquer provider; não repetir begin. Falha conhecida não aceita pode ter retry limitado; resultado incerto exige RECONCILIATION_REQUIRED. Nunca reencaminhar cegamente tentativa com dispatch_started_at após crash.
- Desativação impede novos enqueue/claims/begin, mas não desfaz tentativa já iniciada. Recuperação é explícita, sem reaper; jobs antigos ficam retidos até decisão administrativa. Reconciliação externa e mensagem OUTBOUND real pertencem à 03B2B.
- Preservar testes de fronteira/replay, rollback, fencing, privilégios e regressão. Conflitos reais exigem PostgreSQL nativo local com conexões independentes; PGlite não prova concorrência. Testes/benchmark nunca carregam credenciais remotas.

## Fase 03B2B1 — homologada, sem envio

- Homologada em 16/11/2026 após aplicação autorizada da 013, histórico 001–013 sincronizado e código ebd8112 na main/READY. Marco phase-03b2b1-homologated. Não editar migrations 001–013. A branch de revisão mantém Preview bloqueado.
- Estado final de teste: DISABLED, geração 3/fronteira 9; dois legados QUEUED validity_version=0/attempts=0 intactos. Dos três jobs novos, dois CANCELLED/PROMPT_SUPERSEDED (attempts 0 e 1) e último QUEUED/attempts=0. Um único claim técnico autorizado; inbound revogou token dentro do lease; begin com token antigo recusado 40001. Zero dispatch, OUTBOUND e chamadas de provider. Não reativar/processar/cancelar automaticamente.
- RLS remota verificada por SQL authenticated com claims dos perfis: ADMIN lê config/jobs/events; Bruna/Cida recebem zero. Não confundir essa conferência com novo login/UI/PostgREST. A 03B2B2 exige autorização própria para adapter, credenciais e envio; nenhum draft histórico ou job legado pode ser promovido.
- Não editar 001–012. Validade e ordem pertencem ao banco. Novo draft invalida anteriores sem dispatch, mesmo DISABLED; conversão/close invalidam transacionalmente, com motivos/auditoria técnica NULL. Preservar completion acknowledgement após vínculo automático.
- Ordenar por draft_sequence; no máximo um PROCESSING por conversation. Predecessores não terminais, inclusive RECONCILIATION_REQUIRED e gerações antigas, bloqueiam. Legado validity_version=0 nunca é promovido automaticamente.
- Account → conversation → config → job nas RPCs claim/begin; triggers de conversão/close apenas conversation → jobs. Não adquirir account depois de conversation nas novas funções.
- 013 não repete dispatch iniciado: recusas conhecidas FAILED, incerteza RECONCILIATION_REQUIRED; backoff só em recuperação pré-dispatch. Preservar marcador e evidência. Se begin vencer, não fingir cancelamento retroativo.
- Manter provider DISABLED/FAKE só em testes; sem credencial, adapter Meta, cron ou executor automático. Concorrência exige PostgreSQL nativo LOCAL isolado, nunca remoto.

## Fase 03B2B2 — staging, entrega real ainda não homologada

- A 014 já foi aplicada e o código 8768013 publicado com autorização. Tentativas reais anteriores registraram aceitação seguida de FAILED/130497; entrega ao destinatário continua pendente. Não criar tag de homologação nem repetir envio automaticamente. Estado observado em 01/12/2026: transporte DISABLED. Preservar migrations 001–014 e evidência histórica.
- Três controles independentes: banco LIVE, provider META e execução explicitamente true. Defaults fechados. WHATSAPP_ACCESS_TOKEN exclusivamente server-only; nunca NEXT_PUBLIC, log, erro, banco ou bundle. FAKE continua test-only.
- Provider faz um POST versionado, timeout 15s, resposta limitada e nenhum retry. Somente begin fornece alvo/texto. 2xx exige um wamid válido; aceitação HTTP não é entrega. Erros guardam apenas categorias e números.
- acceptMeta separado de acceptFake, transação única para OUTBOUND PENDING, vínculo/job/auditoria e pendências. provider_timestamp NULL, sem invenção; timeline usa COALESCE com created_at. Mesmo job/token/wamid é no-op. Lease inválido/commit perdido exige reconciliação, nunca novo send.
- Status antecipado fica durável em whatsapp_pending_statuses, sem acesso das roles de API. Limite 1.000 não resolvidos por conta, falha atômica/503 ao exceder; nunca descartar silenciosamente. Validar conta/contato/direção e precedência monotônica.
- Claim/begin revalidam janela conservadora de 24h pelo inbound; fora dela cancelar com motivo explícito. Preservar validade, geração, fencing e ordem da 013. Não promover jobs históricos.
- Executor manual exige TTY, UUID da conta e confirmação exata do projeto, limitado ao Phone Number ID de teste 1519898697862586 e no máximo um job. Sem cron, rota, --yes ou pipe. Configurar/operar remotamente exige autorização própria.
- Testes de provider interceptam HTTP; concorrência somente PostgreSQL local isolado. Não declarar homologação Meta/Auth/PostgREST sem executar. Relatório em PHASE03B2B2_REVIEW.md; riscos de dependências registrados separadamente.

## Diagnóstico 015 — revisão local

- Branch phase-03b2b2-diagnostics-review, Preview bloqueado. Migration 015 ainda não aplicada; código não publicado. Aplicar a migration antes do parser apenas após autorização própria. Não executar outbound:once, ativar LIVE ou modificar credenciais nesta revisão.
- Só guardar até dez códigos inteiros não negativos/int32 de erros FAILED em webhook_events.payload.provider_error_codes. Não guardar texto arbitrário do provider. RPC valida tipo/tamanho; parser normaliza números únicos/ordenados.
- Diagnóstico não participa da identidade do status; primeiro payload durável prevalece, sem enriquecimento por duplicata e sem backfill. Preservar limites, atomicidade, RLS, grants, ranking de status, locks e timestamps.
- ACCEPTED_META não é DELIVERED/READ. REJECTED_META confirma recusa gravada; RECOVERY_REQUIRED mantém incerteza e proíbe resend cego. RECORDED somente FAKE nos testes. Não transformar resultado CLI em prova de entrega.

## Revisão integrada — 02/12/2026

- phase-03b2b2-integrated-review reúne diagnóstico 015 e correções de dependências; Preview bloqueado. Preservar as revisões originais. Sem publicação, migration remota, envio ou tag nesta etapa.
- Next.js/eslint-config-next 16.4.6 e ferramentas transitivas corrigidas pelo lockfile, dentro das faixas aceitas pelos pais. Não introduzir overrides de major nem alterar regras de negócio para atualizar dependências.
- Para publicação futura, a 015 precisa preceder o novo parser. Autorizações de envios antigos não autorizam novas tentativas. Homologação local integrada não comprova entrega real Meta.
