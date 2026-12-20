# MOTIVE LEADS — CORE-09 local

## Edição segura da equipe e do catálogo

Ao desativar um funcionário, a RPC bloqueia as fichas do autor e do destinatário em ordem de ID e revalida o acesso administrativo após a espera. Como o autor não pode desativar a si mesmo, pelo menos um ADMIN permanece ativo. Se dois administradores tentarem se desativar mutuamente, quem perder o acesso deverá procurar o administrador que permaneceu ativo.

- Cada edição administrativa exige a revisão atual da ficha. Se aparecer “O cadastro mudou”, recarregue e confira a situação do acesso antes de editar novamente. Alterar a disponibilidade não altera a revisão cadastral.
- Para reativar uma pessoa, abra a ficha inativa e marque **Reativar o acesso deste funcionário**. Ao desativar, transfira primeiro os leads abertos. A lista de especialidades aceita mais de 100 opções distintas.
- Produtos com leads distribuídos ou em atendimento permanecem ativos. Antes de retirar um produto de venda, revise a carteira. Transferir a ficha para outro funcionário mantém o mesmo produto. Leads novos sem responsável continuam sujeitos à regra de produto ativo na distribuição.
- Se já houver uma carteira atribuída com produto inativo antes da atualização, o ADMIN deve revisar as fichas e reativar o produto se necessário para transferir. A migration não modifica estados comerciais antigos.
- Cadastro manual e edição de e-mail do lead validam o formato no servidor e no banco. A coleta automática permanece inalterada.

A migration local 025 substitui a assinatura de update_employee. Uma publicação futura exige coordenação com a aplicação e atualização das abas antigas. A assinatura anterior deixa de funcionar para impedir gravações sem revisão.

## Aceite comercial

O [roteiro de aceite](CORE_08_ACCEPTANCE.md) registra as provas locais, as limitações e as decisões pendentes. A operação comercial pode ser ensaiada com dados sintéticos sem credenciais de mensageria. Mantenha a distribuição manual. A central de notificações e a agenda funcionam dentro do CRM.

## Notificações internas

Abra o sino no topo do painel para ver **Todas as ativas** ou **Não lidas**. A central exibe 25 avisos por página. O contador e a lista atualizam a cada minuto com a aba visível e ao voltar para ela. A contagem não recarrega formulários de edição.

- Quem recebe uma oportunidade distribuída vê o aviso até iniciar o atendimento ou perder a atribuição. Uma nova atribuição à mesma pessoa após transferência gera um aviso novo.
- O responsável vê retornos pendentes de hoje e atrasados no horário de Brasília. Retornos sem responsável aparecem para os administradores. O vencimento muda a indicação para **Atrasado** e preserva a leitura. Reagendar gera outro aviso quando a nova data entrar no período.
- **Marcar como lida** vale apenas para a sessão do usuário identificado, em todos os seus dispositivos. A leitura não inicia atendimento nem conclui retornos. Avisos resolvidos saem da central, e o histórico comercial permanece na ficha.

A migration local 024 calcula avisos sobre oportunidades existentes, inclusive as anteriores à instalação. Apenas as leituras são gravadas. A central funciona sem WhatsApp, serviço de envio ou tarefas agendadas.

## Gestão e relatórios comerciais

Abra **Relatórios** ou use o atalho no dashboard. O período inicial vai do primeiro dia do mês até hoje, inclusive, no horário de Brasília. Selecione as datas, o produto e o agrupamento. ADMIN pode filtrar por funcionário, inclusive inativo. Clique em **Aplicar** antes de exportar.

- **Resultados do período** consideram o instante de cada movimentação. Ganhos e perdas são atribuídos ao responsável registrado no encerramento, mesmo quando o ADMIN conclui o atendimento. A transferência não gera resultado. A taxa de fechamento é ganhos divididos pelo total de ganhos e perdas. Sem encerramentos aparece “Sem base”. O total usa os eventos somados antes de calcular a taxa.
- **Produtividade** conta interações registradas e retornos concluídos por quem realizou cada ação. Cancelamentos e reagendamentos ficam de fora. O produto de referência é o atual da ficha. Se um produto mudar antes do fechamento, as interações anteriores também passam a aparecer sob o novo produto.
- **Carteira atual** soma novos, distribuídos e em atendimento, independentemente das datas do período. Os filtros de funcionário e produto valem para a carteira. Retornos atrasados são parte das oportunidades abertas. Uma oportunidade sem responsável aparece no consolidado administrativo.
- **Acesso** segue a carteira visível. Após transferência, o agente anterior deixa de ver os indicadores daquele lead, inclusive suas atividades anteriores. O novo agente não recebe crédito pelas atividades realizadas pelo anterior. ADMIN continua vendo o histórico consolidado. Por isso, a soma de visões individuais pode diferir do consolidado.
- **CSV** contém todos os grupos autorizados com dados, inclusive além da primeira página, com os filtros aplicados e as mesmas colunas do detalhamento. O arquivo usa UTF-8 e ponto e vírgula. Não inclui dados de contato, notas, nomes de clientes ou identificadores de leads. A consulta é refeita no momento do download. Se houver alteração de carteira ou vencimento entre leituras, atualize a tela para reconciliar.

A migration local 023 somente adiciona uma função de leitura com privilégios do usuário. Nenhuma política anterior é alterada. Os indicadores medem quantidades, sem estimativas de faturamento ou comissão.

## Clientes e oportunidades

O ADMIN pode cadastrar um cliente antes ou depois da venda. Abra **Clientes** para buscar por nome, telefone ou e-mail. A ficha independe de canais externos. O cadastro pode ficar sem oportunidade e, nesse caso, somente a administração tem acesso.

1. Na oportunidade, selecione **Vincular cliente**. A busca inicial usa o telefone do lead. Limpe a busca para procurar por outro contato.
2. Revise a ficha existente ou selecione **Cadastrar cliente** para iniciar com os dados sugeridos pelo lead. Confira os contatos e confirme o vínculo separadamente. O responsável pela oportunidade passará a ver os dados da ficha.
3. Para corrigir a associação, abra **Revisar vínculo** no lead, confirme a desvinculação e selecione o cliente correto. As duas fichas e o histórico permanecem. Isso também vale para vendas encerradas, sem reabertura ou mudança da data de fechamento.

Cada lead tem no máximo um cliente. Um cliente pode reunir várias oportunidades. O funcionário consulta a ficha enquanto tiver ao menos uma oportunidade atribuída a ele. A lista, as contagens e o histórico de oportunidades respeitam a carteira atual. O histórico geral de vínculos é restrito ao ADMIN, com os dez últimos eventos na ficha.

O telefone é comparado pelos dígitos informados, sem inferir DDI ou DDD. O e-mail é comparado sem distinguir maiúsculas. Em caso de coincidência, reveja os cadastros. Se for a mesma pessoa, use a ficha existente. Para pessoas diferentes com contato compartilhado, confirme explicitamente essa situação ao salvar. Não há fusão ou exclusão automática. As correções de contato na ficha central não alteram os dados originais dos leads e vice-versa.

A migration 022 existe somente na linha local do CRM. Não importa contatos, não associa leads antigos por aproximação e não depende de transporte externo.

## Agenda, lembretes e retornos

Abra um lead e use **Contatos e retornos**. Registre uma interação sem alterar a etapa comercial ou agende o próximo contato com data, hora de Brasília e objetivo. Cada lead aberto admite um retorno pendente por vez. É possível reagendar ou concluir com o resultado do contato. Cancelar exige motivo. A conclusão permite agendar um novo contato. Resolva a pendência antes de fechar uma venda ou perda. Os registros permanecem no histórico.

ADMIN acompanha toda a agenda, inclusive oportunidades ainda sem responsável. AGENT atua somente na carteira atual. Ao transferir o lead, o retorno acompanha a nova atribuição e conserva autor e prazo. Conflito de revisão exige recarregar a ficha. Em resposta incerta, confira a agenda e o histórico antes de começar outra operação.

O painel e a agenda consultam os lembretes ao abrir, ao voltar à aba e a cada minuto com a aba visível. Atrasados inclui prazos vencidos até o instante da consulta. Hoje cobre o restante do dia e Próximos começa amanhã, no fuso America/Sao_Paulo. A agenda abre a ficha no respectivo retorno. Não há alertas com o aplicativo fechado, confirmação de leitura, worker ou envio externo.

A migration 021 existe somente na linha local do CRM. Requer as versões anteriores do CORE e PostgreSQL com views security_invoker. Nenhum serviço de mensageria é exigido.

## Correção da ficha e histórico comercial

Na ficha aberta, o ADMIN ativo pode escolher **Editar ficha**. Nome, telefone, e-mail, cidade, UF, produto e observações são editáveis. A edição mantém a origem, a etapa e o responsável. Leads ganhos ou perdidos continuam fechados. O agente acompanha o histórico das oportunidades atribuídas a ele, sem permissão de edição.

O produto atual pode continuar na ficha se estiver inativo. Para trocar, o destino deve estar ativo e ser atendido pelo responsável atual. Sem compatibilidade, reveja a atribuição separadamente. Se não houver especialista comum, a troca fica bloqueada. Não há transferência automática.

Uma mudança de etapa, responsável ou ficha invalida a versão anterior. Em conflito, volte ao lead, leia a versão atual e reaplique apenas o necessário. Não há repetição automática. Salvar sem mudança não cria evento. O histórico registra o autor, horário, revisão, campos alterados e a troca de produto. Os valores anteriores de contato e observações não são copiados para o histórico.

A migration 020 é local e sucede a 019. Não altera registros comerciais existentes nem exige integração com canais externos. A validação em ambiente compartilhado permanece pendente.

## Cadastro comercial independente

A migration local 019 parte de 001–017. A 018 permanece reservada ao checkpoint separado de coexistência. Rever a ordem e a compatibilidade antes de qualquer integração futura. Esta cópia não requer credenciais de mensageria.

O cadastro manual aceita 8–15 dígitos com espaços, parênteses, hífens e sinal de mais inicial. A função compartilhada de criação valida novos cadastros, inclusive conversão manual. Nenhuma ficha existente é reescrita. Formato não comprova titularidade.

Cada formulário aberto tem uma chave. Em falha de confirmação, mantenha a tela aberta e reenvie os mesmos dados. A RPC `create_lead_once` vincula chave, ADMIN e resumo do conteúdo ao lead na transação do histórico. Dados divergentes dão conflito PT409. Reabrir a tela inicia outra operação, inclusive para o mesmo telefone. Confira a lista antes de recadastrar. A RPC anterior continua disponível por compatibilidade e não oferece deduplicação a clientes legados.

Falhas temporárias na leitura do perfil ou funcionário bloqueiam o acesso com orientação para tentar novamente. Uma consulta bem-sucedida sem vínculo ativo mantém o aviso de acesso inativo.

## Conflito de revisão do handoff — correção local, 06/12/2026

A 016 e o código 775a85c foram publicados anteriormente. A homologação Auth/PostgREST encontrou um bloqueador no teste de revisão obsoleta: `40001` pode provocar retries de transação no PostgREST 14.18. A **017, somente local**, cobre os 13 conflitos explícitos de revisão, identidade e claim/dispatch em oito funções. Todos passam a PT409/HTTP 409, sem alterar condições, locks, grants ou evidência. Erros genuínos de serialização do PostgreSQL não são capturados. A interface apresenta o conflito sem repetir a chamada. Migrations 001–016 permanecem intactas.

Branch `phase-human-handoff-conflict-review`, Preview bloqueado, sem commit/push/deploy ou aplicação remota nesta correção. O teste remoto interrompido permanece bloqueado. O inventário dos erros e a correção estão em [HUMAN_HANDOFF_REVIEW.md](HUMAN_HANDOFF_REVIEW.md); esta correção não libera transporte nem encerra a homologação.

Novo teste `pnpm test:handoff:http`: configure `OUTBOUND_TEST_DATABASE_URL` para PostgreSQL local vazio e isolado, com porta explícita e nome `motive_outbound_test_<sufixo>`, e `POSTGREST_TEST_BINARY` para um executável oficial local. No Windows, disponibilize as DLLs exigidas pelo executável no PATH do processo de teste. O harness recusa destino remoto, não carrega `.env.local` e usa somente JWTs sintéticos. Os 31 cenários HTTP locais verificam 409/PT409, uma única entrada na RPC, rollback, idempotência, fencing, reconciliação e negações ADMIN/AGENT/anon/service_role; não substituem homologação Supabase Auth real.

Resultados e comandos desta revisão em [VALIDATION.md](VALIDATION.md). As seções abaixo registram o histórico da implementação.

## Pausa por conversa — revisão local, 03/12/2026

Branch `phase-human-handoff-review`, baseada no commit integrado `88be54b`, com Preview bloqueado. A nova migration `202612020016_whatsapp_human_handoff.sql` implementa o primeiro incremento de atendimento humano; migrations 001–015 permanecem intactas. Não é implementação de coexistência com o WhatsApp Business do celular, nem habilitação de envio.

No detalhe da conversa, somente ADMIN ativo pode **Pausar para atendimento humano** e **Retomar automação**. A Server Action usa a sessão autenticada e a RPC `set_whatsapp_conversation_automation(conversation_id, mode, expected_revision)`; o SQL deriva o autor de `auth.uid()`. AGENT não opera esse controle e não lê suas tabelas técnicas, mesmo quando responsável pelo lead.

- Estado ausente equivale a AUTOMATION/revisão 0, preservando conversas anteriores sem backfill.
- HUMAN preserva contatos, mensagens e dados coletados. Novos inbounds são persistidos, mas não avançam a coleta nem criam turnos, drafts ou jobs.
- Pausar bloqueia a conversa e cancela atomicamente jobs QUEUED/PROCESSING sem dispatch, com motivo HUMAN_HANDOFF, auditoria e revogação do token. Tentativas cujo dispatch já começou são preservadas: uma pausa não desfaz um POST já autorizado.
- Retomar exige conversa OPEN sem lead, coleta ACTIVE (ou ainda inexistente) e nenhuma tentativa PROCESSING/RECONCILIATION_REQUIRED. Incrementa a revisão e captura a fronteira dos drafts; nunca reaproveita perguntas antigas ou mensagens já recebidas durante a pausa.
- Depois da retomada, o primeiro inbound inédito apenas prepara novamente a pergunta da etapa atual, sem consumir seu texto como resposta. O seguinte pode avançar. Duplicatas não consomem essa espera. Nenhuma mensagem é enviada pelo botão de retomada.
- Revisão esperada protege abas desatualizadas; retry da mesma transição retorna o estado existente sem duplicar eventos. Alteração de estado, cancelamentos e auditoria são uma transação.
- O modo da conversa não ativa LIVE nem altera os controles de provider/execução. A atribuição e a conversão manual permanecem separadas, somente ADMIN.

As tabelas `whatsapp_conversation_automation` e `whatsapp_automation_events` têm SELECT autenticado restrito por RLS ao ADMIN e nenhum DML direto pelas roles de API. Funções internas continuam sem EXECUTE para essas roles. Auditoria guarda conversa, autor, ação, revisão, fronteira e horário. O painel mostra as cinco alterações mais recentes; não oferece edição do histórico.

Concorrência local: `pnpm test:handoff:concurrency`, com `OUTBOUND_TEST_DATABASE_URL` explícita para banco PostgreSQL **local, vazio e isolado**, nome `motive_outbound_test_<sufixo>`. O harness recusa hosts remotos e não lê .env.local. Testes simulam evidência de provider no banco; não fazem chamadas Meta.

Correção P1 antes do dry-run: `pnpm test:handoff:locks` acrescenta barreiras intermediárias dentro das RPCs, antes de inserir eventos/verificar FKs. Pausa e mutadores de job passam por account SHARE antes da conversa; ingestão/ativação usam NO KEY UPDATE, preservando exclusão com workers e compatibilidade com a FK do encerramento direto. A seleção de OPEN é revalidada sob lock antes de criar conversa. Diagnóstico e ordem completa em [HUMAN_HANDOFF_REVIEW.md](HUMAN_HANDOFF_REVIEW.md). As correções SQL ficam somente na 016.

Limites: não sincroniza mensagens enviadas pelo celular, não importa histórico, não suporta BSUID e não cria worker. Mensagens inéditas entregues depois de retomar seguem a ordem de processamento existente; não há reordenação retroativa por timestamp. Revisão de código, aplicação autorizada da 016 antes do novo painel e homologação Auth/PostgREST/UI continuam pendentes. Nada desta revisão foi publicado ou aplicado remotamente.

Central interna de captação, gerenciamento e distribuição de leads da Motive Corretora.

Implementação em Next.js App Router, TypeScript strict, Tailwind CSS 4, componentes shadcn/ui, Supabase PostgreSQL/Auth/RLS, ESLint e Git. A Fase 02C homologou o recebimento real do número de teste da Meta. A Fase 03A acrescenta conversão manual de conversa em lead. A Fase 03B1 homologou coleta determinística com criação automática de lead, sem envio, IA/LLM ou distribuição automática.

## Atualização local de segurança — 02/12/2026

Revisão integrada na branch phase-03b2b2-integrated-review, baseada em main/8768013 e reunindo os diagnósticos da 015 com a atualização de segurança. As duas revisões originais foram preservadas. Next.js e eslint-config-next foram atualizados de 16.4.3 para 16.4.6. Dependências de desenvolvimento foram resolvidas dentro das faixas aceitas pelos pais: typescript-eslint 8.74.0, minimatch 11.0.10 e cross-spawn 7.1.2. Sem overrides forçando major nem alteração de regras da aplicação. O lockfile fixa as versões; instalação reproduzível com pnpm install --frozen-lockfile.

A atualização trata [GHSA-mfr8-8qww-v76h](https://github.com/advisories/GHSA-mfr8-8qww-v76h), [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) e [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4). O audit atual não aponta vulnerabilidades conhecidas; isso não equivale a ausência de toda falha possível.

Preview desta branch está bloqueado. Esta cópia não contém .env.local ou credenciais. A migration 015 está presente somente como arquivo local, sem aplicação remota. Nenhuma mudança desta revisão foi publicada ou aplicada remotamente. Migrations 001–014 preservadas. Os registros de fases abaixo são históricos; a entrega real Meta continua pendente e não é comprovada por testes locais. Resultados desta revisão em [VALIDATION.md](VALIDATION.md).

## Estado da entrega

**Fase 03B2B2 em staging; entrega real ainda não homologada:** migration 014 aplicada e código 8768013 publicado anteriormente. As tentativas controladas produziram aceitação síncrona e posterior callback FAILED/130497, sem confirmação de entrega no aparelho. Estado operacional verificado em 01/12/2026: transporte DISABLED; sem tag de homologação 03B2B2. Os controles independentes continuam sendo banco LIVE, WHATSAPP_OUTBOUND_PROVIDER=META e WHATSAPP_OUTBOUND_EXECUTION_ENABLED=true. Token sozinho ou deploy não envia. O relatório [PHASE03B2B2_REVIEW.md](PHASE03B2B2_REVIEW.md) descreve a revisão local original, não a homologação da entrega.

**Fase 03B2B1 homologada em staging em 16/11/2026:** migration 013 remota, código funcional `ebd8112` na main e deployment READY. Três inbounds reais de um contato novo comprovaram supersede de QUEUED e PROCESSING antes de begin; token revogado recusado com 40001. Estado final: DISABLED, geração 3/fronteira 9, dois legados validity_version=0 intactos, dois jobs novos CANCELLED/PROMPT_SUPERSEDED e último QUEUED. Zero dispatch/OUTBOUND/provider. Marco: `phase-03b2b1-homologated`. RLS SQL remota e limites em [VALIDATION.md](VALIDATION.md); [relatório da 013](PHASE03B2B1_REVIEW.md).

**Fase 03B2A homologada em staging em 16/11/2026:** migration 012 remota, código funcional `d0ed2a7` na main e deployment READY. Ativação nas gerações 1 e 2 comprovou zero replay dos seis drafts históricos e do draft criado durante DISABLED. Estado final: DISABLED, dois jobs QUEUED retidos, zero tentativas e zero messages OUTBOUND. ADMIN vê diagnóstico; RLS nega config/jobs/events a Bruna/Cida, e a UI real da Cida não exibe transporte. Marco: `phase-03b2a-homologated`. Sem worker automático, credencial ou chamada de envio Meta. Evidências e limites em [VALIDATION.md](VALIDATION.md) e [PHASE03B2A_REVIEW.md](PHASE03B2A_REVIEW.md).

**Fase 03B1 homologada em staging em 12/11/2026:** NAME → COMPLETE, um lead inicialmente NEW/sem responsável, seis inbounds preservados, seis drafts não enviados, RLS ADMIN/AGENT e atribuição/transferência verificadas. Migration 011 remota e código funcional `1538857`. Outbound permanece desabilitado.

As Fases 01 e 02A foram homologadas pelo usuário no Supabase remoto. A Fase 02B foi homologada em staging pelo usuário. A Fase 02C1 foi publicada no staging em 05/11/2026, commit `748a049`, com autenticação HMAC dos POSTs. A Fase 02C foi homologada em 06/11/2026 com o número de teste da Meta, recebimento real e RLS ADMIN/AGENT. Marco publicado: `phase-02c-homologated`, commit `f9581eb`. O número oficial não foi conectado. A migration 010 foi aplicada remotamente com autorização em 09/11/2026; o histórico 001–010 está sincronizado. A Fase 03A foi homologada no staging em 11/11/2026: conversão, repetição protegida, histórico, mensagens preservadas e RLS após atribuição/transferência. Marco: `phase-03a-homologated`. O marco Git da Fase 02A é a tag `phase-02a-homologated`, commit `251d478`. A execução conectada exige as variáveis abaixo. Nenhuma credencial foi incluída no repositório. Sem configuração, a aplicação apresenta uma tela de orientação; não existe modo de autenticação simulado.

Os testes de banco executam as migrations reais no PostgreSQL embarcado PGlite, com roles e auth.uid() de teste. Eles validam políticas e funções SQL, mas não substituem homologação de Supabase Auth, cookies, PostgREST e navegação autenticada no ambiente de destino. Consulte [VALIDATION.md](VALIDATION.md) para resultados e limites da verificação.

## Fase 03B2B2 — preparação controlada

O exemplo de ambiente contém WHATSAPP_OUTBOUND_PROVIDER=DISABLED, WHATSAPP_OUTBOUND_EXECUTION_ENABLED=false, WHATSAPP_GRAPH_API_VERSION=v27.0 e valores vazios para WHATSAPP_ACCESS_TOKEN e WHATSAPP_OUTBOUND_ALLOWED_PHONE_NUMBER_ID. Todas são server-side; nunca prefixar token com NEXT_PUBLIC nem expor em logs/browser. Nenhum token real é necessário para testes locais.

O comando pnpm outbound:once <UUID-da-conta-de-teste> foi usado nas tentativas controladas anteriores; não foi executado na revisão de diagnóstico de 01/12/2026. Exige TTY, confirmação vinculada ao projeto/conta e o número Meta de teste autorizado; processa no máximo um job. Não há cron/worker automático. Só executar após autorização futura explícita para envio. Não usar drafts históricos como fila.

Meta aceita → uma OUTBOUND PENDING com wamid real, provider_timestamp NULL e vínculo único ao job. Status autenticados atualizam a mesma linha. Callbacks antecipados são guardados de forma durável e reconciliados atomicamente. Histórico ordena por COALESCE(provider_timestamp,created_at), sem fabricar horário do provider. Janela de 24h é revalidada em claim/begin; expiração cancela sem POST. Resultado incerto exige reconciliação e nunca reenvio automático.

## Diagnóstico de callback e executor — revisão local de 01/12/2026

Diagnóstico originado em phase-03b2b2-diagnostics-review e agora reunido com segurança em phase-03b2b2-integrated-review; Preview bloqueado para ambas. A migration 015 é somente local; migrations 001–014 permanecem intactas. Não há autorização automática de deploy, aplicação remota ou novo envio. Quando aprovado, aplicar 015 antes de publicar o parser novo: a 014 recusa o campo adicional.

Callbacks FAILED podem incluir provider_error_codes: até dez inteiros entre 0 e 2147483647. O parser extrai apenas errors[].code, deduplica e ordena; descarta títulos, mensagens, URLs, detalhes e outros campos externos. Diagnóstico malformado é recusado integralmente, sem persistência parcial. A RPC valida novamente o contrato e grava os códigos apenas no payload normalizado de webhook_events, inclusive quando o callback antecede acceptMeta. Não há nova tabela/coluna, permissão de leitura para usuários ou exposição no painel.

A identidade de status continua kind, conta (waba_id/phone_number_id), external_message_id, wa_id, status e provider_timestamp. provider_error_codes é metadado: ausência ou mudança não cria outro evento nem altera a deduplicação. O primeiro evento durável prevalece; duplicatas não enriquecem nem sobrescrevem o diagnóstico anterior. Não há backfill de códigos que versões antigas descartaram. A política de identidade inbound/display_name permanece intacta.

O executor distingue ACCEPTED_META (aceitação e persistência confirmadas, **não entrega**) de REJECTED_META (recusa conhecida gravada). RECOVERY_REQUIRED inclui resultado de rede incerto e falha de persistência; exige investigação, sem repetição. RECORDED permanece exclusivo do provider FAKE em testes. Rejeição/recuperação encerram o CLI com código 1. Nenhum resultado provoca retry, ativação, envio adicional ou desligamento automático; finalizar o transporte por operação ADMIN controlada continua parte do roteiro.

O erro 130497 permanece uma pendência externa de homologação. Melhorar diagnóstico não resolve restrição da Meta nem autoriza declarar o piloto comercial pronto.

## Fase 03B2B1 — validade e ordem antes de qualquer transporte

A 013 adiciona sequência do draft, versão de validade e motivo explícito ao job. Novo draft invalida prompts anteriores sem dispatch; conversão/fechamento invalidam na mesma transação. A confirmação final de COMPLETE continua válida. Drafts e mensagens permanecem preservados. Legados ficam com validity_version=0, sem promoção ou backfill.

Claim e begin são protegidos por lock de conversation, validação do prompt mais recente, geração/mode e predecessor não resolvido. UNIQUE parcial limita PROCESSING a um por conversation. RECONCILIATION_REQUIRED bloqueia sucessores, inclusive entre gerações. Se begin vencer uma corrida, a tentativa já iniciada precisa terminar ou ser reconciliada; não há cancelamento retroativo.

A política da 013 substitui o retry pós-begin da 012 descrito historicamente abaixo: recusas conhecidas terminam FAILED e resultados incertos exigem reconciliação, sem retry automático após dispatch. Recuperação antes de begin preserva backoff/limite. Provider continua DISABLED. Detalhes de locks, upgrade e testes: [PHASE03B2B1_REVIEW.md](PHASE03B2B1_REVIEW.md).

## Fase 03B2A — infraestrutura homologada, política histórica da 012

A migration `202611120012_whatsapp_outbound_outbox.sql` adiciona três tabelas: configuração por conta, jobs únicos por draft e auditoria do transporte. Não modifica migrations 001–011, funções de ingestão, HMAC, RLS anterior ou regras comerciais. Um trigger AFTER INSERT no draft faz a decisão de enqueue dentro da mesma transação do intake.

A configuração ausente equivale a DISABLED. A RPC administrativa `set_whatsapp_outbound_transport(account_id, mode)` exige ADMIN ativo e deriva o autor de auth.uid(). Não há toggle no browser, endpoint ou ativação automática. DISABLED → LIVE bloqueia a conta, grava o maior sequence de draft daquela conta, incrementa generation e audita a fronteira. LIVE → LIVE é idempotente. Ativar nunca cria jobs; somente a inserção de um draft novo, com sequence maior que a fronteira e modo LIVE, pode criar seu job. Os seis drafts históricos da 03B1 e os drafts do período desligado permanecem fora da fila.

Desativar impede enqueue, claim e início de dispatch futuros. Jobs anteriores permanecem para diagnóstico. Reativar cria outra geração e não retoma automaticamente jobs QUEUED de gerações antigas; somente cancelamento administrativo explícito de QUEUED/FAILED está disponível. Uma tentativa cujo início já foi confirmado no banco não pode ter seu possível efeito externo desfeito pela desativação.

O worker server-only executa no máximo uma tentativa por chamada. Seu provider padrão DISABLED retorna antes de claim/rede. FAKE só é aceito sob NODE_ENV=test, com implementação injetada pelos testes. Não há worker em execução, cron, fila externa, rota de envio ou access token. A aceitação FAKE produz recibo `fake:<UUID>` somente no job/auditoria, nunca wamid ou linha em messages. A 03B2B precisará implementar separadamente a transação de evidência real do provider + message OUTBOUND; a RPC fake não é essa integração.

Claims usam FOR UPDATE SKIP LOCKED, lease de dois minutos e token novo por tentativa. O marcador de início é confirmado antes de chamar provider e não pode ser reutilizado. Falhas comprovadamente não aceitas usam backoff de 30/60/120/240 segundos e no máximo cinco claims; recusa permanente vira FAILED. Resultado de rede incerto ou exceção desconhecida vira RECONCILIATION_REQUIRED. Recuperação explícita de lease expirada só reencaminha quando o início do dispatch ainda não ocorreu; depois desse marco exige reconciliação. Efeito externo e commit PostgreSQL não constituem uma transação única; não há promessa de exactly-once externo.

ADMIN possui diagnóstico somente leitura na conversa (modo, último job, tentativas e categoria de erro). AGENT não consulta nem visualiza esse painel e a RLS impede leitura das três tabelas mesmo se ele for o responsável comercial. Nenhuma role da API escreve diretamente nas tabelas. RPCs técnicas são exclusivas de service_role; ativação/cancelamento usam authenticated com guarda ADMIN no SQL. Não foram adicionadas variáveis de aplicação.

### Testes nativos e benchmark locais

Além de `pnpm test`, os comandos opt-in abaixo exigem `OUTBOUND_TEST_DATABASE_URL` apontando para PostgreSQL **local, vazio e descartável**, com role proprietária capaz de criar roles/schemas. O harness só aceita loopback, porta explícita >=1024, nome `motive_outbound_test_<sufixo>` e nenhum parâmetro extra na URL. Não lê .env.local. Use um banco novo para cada comando; eles aplicam todas as migrations locais (001–013 nesta revisão) e preservam fixtures locais para inspeção.

```sh
pnpm test:outbound:concurrency
pnpm test:outbound:validity:concurrency
pnpm benchmark:outbound
```

Nunca forneça a conexão administrativa do Supabase a esses testes. O benchmark é uma medição curta de duas conexões locais, não previsão de capacidade do staging. Resultados, locks, grants, política de recuperação e pendências estão no relatório da revisão.

## Fase 03A — conversão manual e atômica

Somente ADMIN ativo pode abrir uma conversa OPEN sem lead e selecionar **Converter em lead**. O formulário preenche nome, telefone, e-mail e localidade a partir do contato; o administrador pode revisar os dados e escolher um produto ativo e observações. Os dados revisados pertencem ao novo lead e não alteram o perfil do contato nem as mensagens.

A Server Action usa o cliente Supabase da sessão, sem secret administrativa, e chama somente `convert_conversation_to_lead`. A migration `202611060010_conversation_to_lead.sql` adiciona essa RPC sem editar 001–009 ou alterar RLS/grants de tabelas. A função exige ADMIN ativo no banco, usa SECURITY DEFINER com search_path vazio e bloqueia a linha da conversa com FOR UPDATE. Não recebe lead_id, responsável ou autor fornecido pelo cliente.

Dentro de uma única transação, a função chama a criação de lead existente (validação de produto/dados e evento CREATED), vincula o UUID retornado à conversa e registra CONVERTED_FROM_CONVERSATION com ator e conversation_id. Falha em qualquer etapa reverte lead, vínculo e eventos. A FK existente impede vínculo com lead inexistente. O histórico de mensagens e o pipeline de ingestão permanecem intactos.

A primeira conversão concluída prevalece. Retry ou duplo clique retorna o lead já vinculado, sem sobrescrever campos nem gerar outros eventos, inclusive se os dados enviados forem diferentes ou a conversa tiver sido fechada depois. Uma conversa fechada ainda sem lead não pode ser convertida. A proteção vale por conversa; não é uma regra nova de deduplicação global por telefone/contato.

Depois da conversão, a tela abre o lead NEW sem responsável. A atribuição/transferência usa o fluxo existente da Fase 01. AGENT só passa a ver a conversa quando o lead lhe for atribuído e perde acesso após transferência/inativação. O histórico do lead inclui link para a conversa de origem. Não há envio, bot, coleta automática ou vínculo manual com outro lead nesta fase.

**Estado de implantação:** migration 010 aplicada remotamente com autorização em 09/11/2026; migrations 001–010 sincronizadas. Concorrência e rollback foram comprovados em PostgreSQL 17.11 nativo local, conforme AUDIT_PHASE03A.md. Navegação ADMIN/AGENT e Auth/PostgREST do fluxo 03A homologados em staging em 11/11/2026, no código `a50a62b`: uma conversão, repetição retornando o mesmo lead, atribuição à Bruna e transferência para Cida. A mensagem original permaneceu acessível somente ao ADMIN e à responsável atual. Consulte VALIDATION.md para evidências e limites.

## Fase 03B1 — coleta determinística homologada, sem envio

Migration `202611110011_whatsapp_intake.sql` aplicada remotamente com autorização em 12/11/2026, com histórico 001–011 sincronizado. Código `1538857` publicado por fast-forward na main, deployment Vercel READY. Homologação real concluída em 12/11/2026 com novo contato do número de teste Meta, sessões ADMIN/Bruna/Cida e conferência PostgreSQL somente leitura. Marco: `phase-03b1-homologated`. Esta etapa não conecta número oficial, não envia mensagens, não usa IA/LLM e não distribui leads automaticamente.

O primeiro inbound novo de uma conversa OPEN sem lead cria uma sessão ACTIVE/NAME e um rascunho com a pergunta de nome; a saudação inicial não é usada como nome. As mensagens seguintes respondem à etapa atual. O fluxo é NAME → PRODUCT → LOCATION → EMAIL → SUPPLEMENTAL → COMPLETE. Resposta inválida mantém a etapa e gera correção. CANCELLED é um estado reservado, sem operação de cancelamento nesta fase.

- Nome: aparar Unicode White_Space nas bordas; 2–120 caracteres; rejeitar controles internos.
- Produto: resolver UUID da tabela products ativa. Normalização determinística de caixa, acentos e espaços. Aliases: seguro/seguro auto/seguro de carro/automóvel → nome de catálogo Seguro Auto; consorcio/consórcio/consorcio auto → Consórcio. Nenhum UUID é fixado. Catálogo sem correspondência ativa ou com nomes normalizados ambíguos não avança.
- Localidade: cidade com 2–120 caracteres e UF brasileira válida; separadores /, hífen ou vírgula. Cidade e UF são armazenadas separadamente.
- E-mail: 3–254 caracteres, parte local até 64, formato ASCII conservador com domínio e sufixo; espaços/dots inválidos não avançam. Não há verificação de existência da caixa postal.
- Informações adicionais: até 5000 caracteres, aparando somente bordas. não/nao/nenhuma/nada normalizados viram NULL na sessão e string vazia nas notes do lead, conforme contrato existente.
- Telefone nunca é perguntado: usar contacts.phone válido ou derivar de wa_id numérico. Sem ambos, manter ACTIVE/SUPPLEMENTAL, registrar rascunho de revisão pela equipe e não criar lead. Nenhum telefone é inventado.

Na conclusão, a mesma transação persiste o último inbound, marca COMPLETE, cria exatamente um lead NEW sem assigned_employee_id/assigned_at, vincula a conversa e grava CREATED + CONVERTED_FROM_WHATSAPP_INTAKE. O produto é revalidado com lock; se ficou inativo, retorna a PRODUCT com correção. Mensagens e dados anteriores do contato são preservados pelas regras da ingestão existente. O produto do lead é o escolhido no catálogo; no exemplo Consórcio, o resultado é NEW / Consórcio / sem responsável. A distribuição permanece manual pelo ADMIN.

### Persistência, autorização e concorrência da coleta

whatsapp_intake_sessions tem conversation_id UNIQUE. whatsapp_intake_turns registra uma única aplicação por UUID de mensagem persistida. whatsapp_outbound_drafts guarda respostas DRAFT, ligadas ao turno e ordenadas por sequência, fora de messages e sem simular SENT. Nenhum replay de histórico ou backfill de mensagens antigas é feito pela migration.

A RPC pública existente ingest_whatsapp_events continua executável somente por service_role. Sua assinatura e resposta inserted/duplicates/statuses são preservadas. Ela coleta apenas os UUIDs dos inbounds realmente inseridos e chama app_private.process_whatsapp_intake(uuid); esse processamento e app_private.complete_whatsapp_intake(uuid) são operações técnicas internas, sem EXECUTE para PUBLIC, anon, authenticated ou service_role diretamente. SECURITY DEFINER usa search_path vazio e nomes qualificados. Não há novo endpoint público, actor/profile/lead/product escolhido pelo payload nem mudança na RPC manual ADMIN-only.

As três tabelas novas têm RLS e nenhuma escrita de usuários/secret por acesso direto. ADMIN ativo tem SELECT de sessões e rascunhos. AGENT não lê a sessão bruta nem os rascunhos, inclusive depois da atribuição: acessa os dados comerciais pelo lead/conversa nas políticas existentes. Turnos são técnicos, sem SELECT dos papéis da API. As novas FKs de dependência têm cascade somente na exclusão de suas mensagens/sessões/conversas pais; o cleanup controlado de fixtures permanece restrito aos mesmos registros e não é executado nesta entrega.

leads.creation_source registra MANUAL por padrão ou WHATSAPP_INTAKE para a criação automática. lead_events.actor_id só admite NULL em CREATED/CONVERTED_FROM_WHATSAPP_INTAKE com data.source=WHATSAPP_INTAKE. A origem e o ator de sistema são definidos no banco, nunca no payload. Atribuições, transferências e demais ações continuam com auth.uid() e auditoria da Fase 01.

Lock da conta (ordem fixa entre contas) → conversation FOR UPDATE → sessão → produto. A conversa é bloqueada antes de criar lead, como na 03A. Conversão manual e automática disputam o mesmo lock: primeiro sucesso prevalece; se a manual vencer, inbounds posteriores não alteram a sessão antiga. COMPLETE/repetição não cria outro lead. A ordem histórica da ingestão/A01/A02 é preservada; somente o intake ordena os novos inbounds por provider_timestamp e posição original no lote. Entre transações prevalece a ordem de aquisição do lock, sem reordenar retroativamente entregas atrasadas.

A UI ADMIN mostra etapa, respostas, pendências e o último rascunho com a indicação “não enviada”; COMPLETE inclui link para o lead. Uma sessão antiga após conversão manual é mostrada como interrompida, sem alteração no banco. Não há edição ou botão de envio.

### Transporte e testes locais da 03B1

IntakeOutboundTransport está desacoplado em src/lib/whatsapp/intake-transport.ts, com implementação desabilitada que retorna DISABLED. Não há chamada Graph API, worker, access token, status SENT ou dependência de transporte para avançar o motor. Os rascunhos desta fase não foram entregues ao contato. A homologação em staging recebeu seis mensagens reais pelo número de teste Meta, com confirmação do usuário de nenhum recebimento outbound; os testes automatizados locais usam entradas fictícias pela RPC. A 03B2 exigirá especificação/revisão separada de entrega, retries e status. Não reenviar automaticamente o backlog de rascunhos ao habilitar transporte no futuro.

Além de pnpm test, o teste nativo opt-in usa pnpm test:intake:concurrency. Defina INTAKE_TEST_DATABASE_URL somente no processo de teste, apontando para PostgreSQL local loopback, porta explícita e banco vazio motive_intake_test_<sufixo>. O usuário local precisa criar roles/schema; use cluster descartável isolado. O script recusa URLs remotas, não lê .env.local, não usa credenciais reais e não modifica bancos compartilhados. Executa migrations 001–011 no banco vazio e disputa locks com conexões independentes, incluindo conclusão duplicada, rollback, leitura simultânea e corrida com a conversão manual.

Limites: validação de e-mail é sintática; catálogo usa os aliases documentados; mensagens de entregas diferentes seguem ordem transacional; locks por conta limitam throughput. Não há coleta de anexos, retomada/cancelamento pelo painel ou transporte real. Auth/PostgREST/UI e RLS foram homologados para o fluxo de teste descrito em VALIDATION.md. Entregas fora de ordem entre transações e avaliação de carga continuam pendências antes do número oficial/escala maior. A 03B2 exige autorização e um marco explícito de ativação: nenhum draft histórico da 03B1 é fila para envio retroativo.

## Staging público — Vercel

URL: https://motive-leads-staging.vercel.app

Projeto `motive-leads-staging`, equipe MOTIVE (`motive20`), conectado ao repositório privado `motiveseguros/MOTIVELEADS`. O primeiro deploy foi criado a partir de `251d478`, branch `main`, usando o preset Next.js e comandos padrão. A branch `main` é a branch de produção da Vercel neste projeto de staging; novos pushes podem disparar deployments automaticamente.

Somente estas variáveis foram cadastradas no ambiente **Production** do projeto de staging:

| Variável                               | Tipo Vercel |
| -------------------------------------- | ----------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Config      |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Config      |
| `SUPABASE_SECRET_KEY`                  | Secret      |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN`        | Secret      |
| `WHATSAPP_APP_SECRET`                  | Secret      |

O verify token é um segredo próprio para o GET de challenge, gerado com 32 bytes aleatórios e mantido no `.env.local` ignorado pelo Git e como Secret na Vercel. Não é access token da Meta. O callback `https://motive-leads-staging.vercel.app/api/webhooks/whatsapp` está cadastrado na Meta para o app e WABA de teste, com o campo messages assinado.

A secret permanece server-side e não pode ter prefixo `NEXT_PUBLIC_`. `WHATSAPP_HOMOLOGATION_DATABASE_URL` e `SUPABASE_DATABASE_CA_PATH` ficam exclusivamente no ambiente administrativo local. Não executar `vercel env pull` sobre `.env.local`, pois pode sobrescrever a configuração local e não recupera Secrets de Production. Preview e Development não receberam credenciais nesta configuração.

A URL é pública, mas o painel exige autenticação Supabase. O staging publicado da Fase 02C1 exige HMAC antes de processar POSTs em `/api/webhooks/whatsapp`. Assinatura ausente/inválida retorna 403; App Secret ausente retorna 503. GET de challenge não habilita POST. O deploy não aplica migrations nem executa scripts de homologação. A conexão Meta de teste foi homologada posteriormente na Fase 02C. Consulte VALIDATION.md para verificações e limites.

## Fase 02C1 — autenticação HMAC do POST

`src/lib/whatsapp/signature.ts` é server-only e usa `createHmac` e `timingSafeEqual` do [crypto nativo do Node](https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b), sem dependências novas. A rota Node.js lê WHATSAPP_APP_SECRET no momento da requisição. O segredo é a chave textual do HMAC, sem decodificar como hex ou remover espaços. Ausência, vazio ou somente whitespace falham fechados em qualquer ambiente.

O header X-Hub-Signature-256 deve ter exatamente `sha256=` seguido de 64 caracteres hexadecimais. A validação de formato/tamanho ocorre antes de converter o digest para 32 bytes; a comparação é timing-safe entre buffers do mesmo tamanho. Headers duplicados combinados são recusados. O corpo é lido uma vez como stream de bytes, limitado a 3 MiB por Content-Length e contagem real, e concatenado sem transformação. Só após assinatura válida ocorre decodificação UTF-8, JSON.parse, parser de domínio e RPC de ingestão existente. Mudança de whitespace, representação Unicode ou de um byte exige nova assinatura.

Política HTTP:

- 403 para assinatura ausente, malformada ou incorreta; não chama parser, cliente administrativo nem RPC.
- 503 para App Secret ausente/vazio ou falha interna de autenticação; nunca há fallback para o verify token ou access token.
- Guardas de transporte existentes precedem autenticação: Content-Type inválido retorna 415, corpo acima de 3 MiB retorna 413 e erro de leitura retorna 400, sempre sem persistência.
- Payload autenticado com JSON/UTF-8/formato inválido retorna 400 sanitizado; falha na persistência retorna 503 sanitizado.
- Payload autenticado e suportado usa a RPC atômica existente e retorna 200 com inserted/duplicates/statuses.
- GET mantém challenge/200 e token incorreto/403; sem verify token configurado retorna 503.

Não foram adicionados logs de requisição. Nunca registrar segredo, assinatura, digest, body, dados pessoais ou erros brutos. O verify token do GET e o App Secret do POST são controles distintos.

WHATSAPP_APP_SECRET foi cadastrado como **Secret**, somente no ambiente Production do projeto separado motive-leads-staging, antes do deploy autorizado da Fase 02C1. Não usar NEXT_PUBLIC nem publicar o valor no repositório. Deployment `dpl_4usgtDF1JJwGmX6gALbSFrZqxm2i`, commit `748a049`, READY em 05/11/2026. Nenhuma configuração na Meta, número, envio ou alteração no banco foi realizada.

## Setup

Requisitos: Node.js 22.12+ (validado com Node 24), pnpm, Git e Supabase CLI. Para Supabase local, Docker também é necessário.

1. Entre nesta pasta e execute:
   ```sh
   pnpm install --frozen-lockfile
   ```
2. Copie .env.example para .env.local e preencha as variáveis.
3. Aplique as migrations, crie o primeiro administrador e inicie a aplicação, conforme abaixo.

### Variáveis de ambiente

| Variável                             | Onde é usada                | Valor                                                    |
| ------------------------------------ | --------------------------- | -------------------------------------------------------- |
| NEXT_PUBLIC_SUPABASE_URL             | SSR/proxy                   | URL do projeto Supabase                                  |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | SSR/proxy; pode ser pública | Publishable key do projeto                               |
| SUPABASE_SECRET_KEY                  | Exclusivamente no servidor  | Secret key do projeto para provisionar acessos           |
| WHATSAPP_WEBHOOK_VERIFY_TOKEN        | Exclusivamente no servidor  | Segredo próprio para challenge GET                       |
| WHATSAPP_APP_SECRET                  | Exclusivamente no servidor  | App Secret para autenticação HMAC do POST; Vercel Secret |

Somente as duas primeiras podem ser públicas. O módulo administrativo importa server-only e usa SUPABASE_SECRET_KEY exclusivamente no servidor. Nunca prefixe essa chave com NEXT_PUBLIC, registre seu valor em logs ou a inclua no Git. .env.local está ignorado.

Use as chaves atuais do Supabase: publishable key (`sb_publishable_...`) para os clientes públicos/SSR e secret key (`sb_secret_...`) para o cliente administrativo e o bootstrap. Configure `SUPABASE_SECRET_KEY` em .env.local e no ambiente do servidor; não há fallback para a variável antiga. Consulte a [documentação oficial de API keys](https://supabase.com/docs/guides/getting-started/api-keys).

### Banco local

```sh
supabase start
supabase db reset
```

Use a URL e as chaves do ambiente local em .env.local. db reset é apenas para o banco local de desenvolvimento e apaga seus dados.

### Banco remoto

```sh
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase db push
```

As oito migrations devem ser aplicadas em ordem em instalações novas. Em ambientes que já possuem 001–005, revise as pendentes 006–008; se 001–007 já estiverem aplicadas, a correção A01/A02 exige somente 008. Não reaplique nem edite 001–007. Não substitua migrations por alterações manuais no schema. Para bases já em uso, crie novas migrations, sem editar as antigas.

No projeto remoto, configure Auth para desabilitar cadastro público e usar senha mínima de 12 caracteres. O config.toml aplica essas configurações no ambiente local; ele não altera automaticamente as configurações do Auth remoto. Cadastros externos sem profile/employee ativo não recebem acesso aos dados da aplicação, mesmo se o signup estiver habilitado por engano.

### Primeiro administrador

O bootstrap utiliza a API Admin do Auth e a RPC versionada provision_employee. Recusa executar quando já existe um ADMIN. Não rode duas instâncias simultaneamente.

No PowerShell, com .env.local preenchido:

```powershell
$env:BOOTSTRAP_EMAIL = Read-Host "E-mail do administrador"
$env:BOOTSTRAP_NAME = Read-Host "Nome do administrador"
$bootstrapSecret = Read-Host "Senha (mínimo 12 caracteres)" -AsSecureString
$env:BOOTSTRAP_PASSWORD = [System.Net.NetworkCredential]::new("", $bootstrapSecret).Password
try { pnpm bootstrap:admin }
finally {
  Remove-Item Env:BOOTSTRAP_PASSWORD -ErrorAction SilentlyContinue
  Remove-Item Env:BOOTSTRAP_EMAIL -ErrorAction SilentlyContinue
  Remove-Item Env:BOOTSTRAP_NAME -ErrorAction SilentlyContinue
  $bootstrapSecret = $null
}
```

Em outras plataformas, forneça BOOTSTRAP_EMAIL, BOOTSTRAP_NAME e BOOTSTRAP_PASSWORD apenas no ambiente do processo. Não escreva a senha em argumentos de linha de comando, no README ou em arquivos versionados.

O bootstrap deve ser executado a partir desta pasta, pois carrega .env.local. Se a criação do registro operacional falhar, o usuário Auth recém-criado é removido. Se essa compensação também falhar, o script informa o UUID para reconciliação pelo operador. Usuários Auth sem profile/employee não acessam a aplicação.

### Executar

```sh
pnpm dev
```

Abra http://localhost:3000. Produção:

```sh
pnpm build
pnpm start
```

Hospede em ambiente compatível com Next.js server-side. Defina as três variáveis Supabase no servidor de hospedagem. WHATSAPP_WEBHOOK_VERIFY_TOKEN autentica apenas o challenge GET; WHATSAPP_APP_SECRET autentica o POST. Cadastre ambos como Secret, nunca com prefixo NEXT_PUBLIC. Não use exportação estática. Não configure cache compartilhado sobre páginas autenticadas ou respostas com Set-Cookie.

## Operação

### ADMIN

- Dashboard com novos, distribuídos, em atendimento, fechados e equipe disponível.
- Funcionários → Cadastrar funcionário cria um usuário Auth AGENT, cadastro e especialidades. A senha inicial é definida pelo administrador; compartilhe-a por canal seguro.
- Funcionários → Editar permite alterar nome, telefone, especialidades, acesso ativo e disponibilidade. O e-mail de acesso fica imutável nesta fase para evitar divergência com Auth.
- Funcionários → Produtos cadastra, renomeia e ativa/desativa produtos. Nenhuma opção de produto é fixa no frontend.
- Cadastrar lead → Abrir lead → Selecionar funcionário compatível → Atribuir.
- Transferências exigem um novo responsável ativo e compatível; o status volta para ASSIGNED.
- Histórico mostra autor, ação, estado anterior/atual, responsáveis e data/hora.

### AGENT

- Entra com o acesso fornecido pelo administrador.
- Altera a própria disponibilidade no dashboard.
- Enxerga somente seus leads; abre a oportunidade, inicia atendimento e finaliza como ganho ou perdido.
- Não administra funcionários, produtos ou atribuições.
- O menu Novos Leads permanece visível, mas fica vazio: leads NEW ainda não têm responsável e são visíveis apenas à administração.

Não há fluxo público de recuperação de senha nesta fase. O operador do projeto Supabase pode usar os recursos administrativos de Auth quando necessário.

## Regras e decisões

- Estados: NEW → ASSIGNED → IN_PROGRESS → CLOSED_WON ou CLOSED_LOST.
- Atribuição/transferência: ADMIN; produto ativo; funcionário ativo e especializado no produto, independentemente de AVAILABLE/BUSY/AWAY/OFFLINE. O responsável atual não é um destino válido.
- Encerrados não podem ser reabertos ou transferidos nesta fase.
- A interface mostra a disponibilidade, prioriza AVAILABLE e exige confirmação explícita para BUSY, AWAY ou OFFLINE, tanto na atribuição quanto na transferência. A confirmação é operacional; a RPC aceita esses quatro estados e preserva a autorização exclusiva do ADMIN.
- A disponibilidade é manual. Iniciar/encerrar atendimento não altera disponibilidade automaticamente e não limita a um único lead simultâneo.
- ADMIN também pode iniciar/finalizar atendimento e mudar disponibilidade de funcionários.
- Funcionários com leads abertos não podem ser desativados nem perder a especialidade correspondente; transfira primeiro.
- O administrador não pode desativar o próprio acesso.
- Produtos inativos permanecem no histórico e nos leads existentes; não recebem novos leads ou atribuições.
- A interface solicita ao menos uma especialidade no cadastro/edição de funcionário.
- Desativar funcionário revoga o acesso aos dados imediatamente via RLS, inclusive se seu token Auth ainda for válido.
- Um agente perde acesso ao lead e ao histórico assim que o lead é transferido para outro responsável.
- Datas são armazenadas em timestamptz e exibidas no fuso America/Sao_Paulo.

## Arquitetura

```text
src/
  app/
    (panel)/             dashboard, leads, funcionários, produtos, histórico e conversas
    actions/             Server Actions: validação, autorização e RPC
    login/               login Supabase Auth
    api/webhooks/whatsapp/ GET challenge e POST preparado, fechado por padrão
  components/
    ui/                  Button/Input shadcn/ui (New York)
    ...                  formulários, navegação, tabelas e histórico
  domain/                tipos, enums operacionais e schemas Zod
  lib/
    supabase/            clientes SSR e Admin server-only
    whatsapp/            contratos, parsing, webhook, processamento, envio e leitura
    auth.ts              autenticação e autorização no servidor
    data.ts              consultas com cliente do usuário e RLS
    database.types.ts    contrato tipado do banco/RPC
  proxy.ts               atualização de sessão e proteção preliminar
supabase/
  config.toml
  migrations/            fonte reproduzível da estrutura e das regras
scripts/
  bootstrap-admin.mjs
tests/
  database.test.ts       testes SQL de segurança e regras
  validation.test.ts    entradas de servidor
```

O proxy atualiza a sessão; cada ação também exige identidade verificada pelo Auth e perfil ativo consultado no banco. Os layouts protegem navegação, mas não são a única autorização.

As regras críticas de atribuição e transição têm fonte de verdade no PostgreSQL. Server Actions validam tipos/formato com Zod e chamam RPCs; o cliente comum usa as credenciais do usuário. A SUPABASE_SECRET_KEY é usada no cadastro de acessos, após requireAdmin(), no bootstrap e na camada server-only de ingestão WhatsApp. Esta última só é alcançada pelo POST após validação HMAC dos bytes brutos e validação do payload. A UI de conversas usa exclusivamente a sessão do usuário e RLS.

Leitura usa RLS; escrita direta em tabelas é revogada para anon/authenticated, inclusive para ADMIN. RPCs SECURITY DEFINER têm search_path vazio, qualificam objetos explicitamente e verificam o ator. Funções privadas ficam no schema app_private, não exposto pela API.

Atribuição e transição bloqueiam o lead com FOR UPDATE; atribuição também bloqueia o funcionário. A página envia o responsável/status esperado para detectar operações feitas sobre dados desatualizados. O trigger de auditoria participa da mesma transação: não há atribuição sem histórico nem histórico de uma atribuição abortada.

O cadastro cruza Auth e banco. Perfil, funcionário e especialidades são atômicos. A compensação automática só tenta remover o UUID recém-criado após rejeição SQL conhecida e leitura confirmando ausência do perfil. Em resposta incerta, preserva o acesso e verifica perfil AGENT e funcionário ativo pelo mesmo UUID e e-mail.

**Reconciliação manual.** Em “Cadastro sem confirmação”, interrompa as tentativas. O administrador deve comparar Auth, profiles, employees e employee_products pelo UUID do novo acesso, conferir e-mail, papel e especialidades. Se tudo corresponder, atualizar Equipe. Sem perfil, o usuário não recebe permissão comercial. Se houver divergência, indisponibilidade ou acesso órfão, preservar evidência restrita e pedir revisão administrativa antes de reparar ou remover qualquer registro. Nunca registrar senhas ou repetir às cegas.

## Modelo de dados

| Tabela            | Responsabilidade e relações                                                  |
| ----------------- | ---------------------------------------------------------------------------- |
| profiles          | id = auth.users.id; role ADMIN/AGENT; created_at                             |
| employees         | profile_id único; nome, e-mail, telefone, disponibilidade, ativo, timestamps |
| products          | catálogo extensível, nome único, ativo, created_at                           |
| employee_products | relação N:N, chave composta employee_id/product_id                           |
| leads             | contato, localização, produto, observações, status, responsável e timestamps |
| lead_events       | lead_id, actor_id, ação, dados JSONB, created_at; imutável pela aplicação    |

Índices cobrem status, responsável/status, criação de leads, histórico por lead/data e especialidades por produto. FK mantém integridade; CHECK mantém consistência entre status e atribuição.

Migrations:

1. 202610230001_foundation.sql — enums, tabelas, índices, RLS e auditoria.
2. 202610230002_operations.sql — RPCs autorizadas para leads, equipe e catálogo.
3. 202610230003_initial_products.sql — Seguro Auto e Consórcio.
4. 202610230004_bootstrap_privileges.sql — leitura mínima para o bootstrap.
5. 202610230005_assignment_availability_advisory.sql — disponibilidade informativa na atribuição/transferência, preservando bloqueios de inatividade, especialidade, produto e autorização.

6. 202610270006_whatsapp_foundation.sql — tabelas, índices, RLS, timestamps e view de conversas com security_invoker.
7. 202610270007_whatsapp_ingestion.sql — RPC de ingestão atômica, idempotência e estados de entrega monotônicos.
8. 202610270008_whatsapp_ingestion_robustness.sql — substitui somente a RPC de ingestão para corrigir A01/A02; preserva tabelas, RLS, grants e histórico existente.

Os tipos TypeScript refletem o schema versionado. Ao alterá-lo, sincronize database.types.ts e execute typecheck; é possível substituir o contrato por tipos gerados com supabase gen types typescript, mantendo a camada de domínio.

## Testes e qualidade

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

O teste de banco cria um PostgreSQL PGlite temporário em memória, aplica todas as migrations e executa consultas com SET ROLE authenticated/anon e identidade de teste. Não usa credenciais reais, mocks da lógica SQL ou o banco de produção.

Cobertura: leitura RLS, acesso por UUID, proibição de escrita direta/elevação de privilégio, auditoria, compatibilidade de produto, disponibilidade, transferência, mudanças de status, acesso inativo e validação de entrada. A detecção de dados desatualizados é testada; concorrência de múltiplas conexões deve ser homologada no Supabase de destino.

Versões são fixadas em package.json e pnpm-lock.yaml. ESLint 9 e TypeScript 5.9 foram escolhidos por compatibilidade declarada com os plugins usados pelo Next. O pnpm autoriza apenas os scripts de build de dependências declarados em pnpm-workspace.yaml.

## Homologação no Supabase de destino

1. Aplique migrations, configure Auth e crie ADMIN pelo bootstrap.
2. Entre como ADMIN, confira dashboard, crie dois agentes com especialidades e deixe um disponível.
3. Crie um lead fictício, abra, atribua ao agente compatível e confira responsável/histórico.
4. Em outro navegador, entre como AGENT, altere disponibilidade, abra seu lead, inicie e finalize (teste ganho e perdido em leads distintos).
5. Tente abrir o UUID de um lead do outro agente e confirme ausência de acesso.
6. Teste transferência de lead aberto, falta de especialidade, destinos BUSY/AWAY/OFFLINE com confirmação operacional, acesso inativo e dois administradores tentando atribuir simultaneamente.
7. Confira cookies, renovação/expiração de sessão, logout, navegação responsiva e mensagens de erro.

## Infraestrutura WhatsApp — Fase 02A

O fluxo preparado é **WhatsApp → Contact → Conversation → coleta futura → Lead → distribuição**. Um contato pode não ter nome, e-mail, cidade ou telefone conhecido; os requisitos de leads não foram alterados. Identificadores wa_id não numéricos permanecem identificadores, sem serem inventados como telefones.

### Modelo e segurança

| Estrutura         | Integridade e finalidade                                                             | Leitura                                                    |
| ----------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| whatsapp_accounts | WABA e phone_number_id; número único, conta inativa por padrão, sem coluna de token  | ADMIN ativo                                                |
| contacts          | Unicidade account + wa_id; dados complementares opcionais                            | ADMIN ou agente com conversa de seu lead                   |
| conversations     | Lead opcional; FK composta impede contato de outra conta; uma OPEN por contato/conta | ADMIN; AGENT somente com lead atualmente atribuído a ele   |
| messages          | ID externo único; direção, tipo, texto e status; histórico preservado                | Mesma visibilidade da conversa                             |
| webhook_events    | Unicidade provider + event_key; payload normalizado, datas e erro reservado          | Sem acesso de anon/authenticated; inspeção técnica via SQL |

A view conversation_inbox usa security_invoker=true, consulta a última mensagem e preserva RLS. A transferência de um lead revoga o acesso do antigo agente em novas consultas, incluindo mensagens e view. Uma conversa compartilhando contato com outra não herda o acesso dela. Funcionários inativos, inclusive ADMIN, não têm acesso.

Não há escrita direta para ADMIN/AGENT nessas tabelas. A única RPC nova, ingest_whatsapp_events(jsonb), tem EXECUTE apenas para service_role, SECURITY DEFINER e search_path vazio. A chave privada é restrita ao servidor; o serviço não recebe grants diretos nas tabelas novas. A Fase 02A não expõe cadastro de contas, conversão/vínculo de lead ou edição/exclusão de histórico. Fixtures SQL existem somente nos testes em memória.

### Rotas e processamento

- GET /api/webhooks/whatsapp: responde ao challenge apenas com mode=subscribe e token correto. Sem WHATSAPP_WEBHOOK_VERIFY_TOKEN retorna 503; parâmetro inválido retorna 403. O token serve apenas ao GET.
- POST /api/webhooks/whatsapp: valida HMAC-SHA256 do header X-Hub-Signature-256 com WHATSAPP_APP_SECRET sobre o Uint8Array original antes de UTF-8/JSON/parser. Assinatura ausente/malformada/incorreta retorna 403; segredo ausente ou falha de autenticação retorna 503. Não há bypass. Ver política detalhada da Fase 02C1 abaixo.
- O handler preparado limita o corpo a 3 MiB, exige JSON e valida todo o envelope/lote antes da RPC. São suportados texto de entrada e callbacks sent/delivered/read/failed; mídia, Flows e outros eventos ficam para etapas futuras e são recusados integralmente.
- A RPC resolve a conta ativa por phone_number_id **e** waba_id; resolve contato e conversa internamente. IDs locais, lead e autor nunca são aceitos do payload. Campos extras do envelope são descartados pelo parser; a RPC também recusa campos normalizados desconhecidos.
- Uma chamada processa até 100 eventos em uma transação, com bloqueios de conta em ordem fixa, constraints e unicidade. Criação de contato, conversa, mensagem e evento técnico confirma ou reverte em conjunto. Falha retorna 503 ao HTTP, permitindo retry; não grava lotes parciais nem registra erro bruto potencialmente sensível. processing_error fica reservado para uma futura fila de tentativas; nesta etapa eventos confirmados têm processed_at e erro nulo.
- Repetir a mesma mensagem não a duplica nem cria outra conversa depois do fechamento. Reutilizar o ID com conteúdo divergente ou outra conta é recusado. last_message_at nunca recua por chegada atrasada.
- Callbacks só alteram saídas conhecidas da conta e destinatário corretos. A precedência é PENDING → SENT → FAILED → DELIVERED → READ: evidência de entrega/leitura supera falha; estados atrasados não regridem. Timestamp não é usado para presumir ordem de entrega. Um status para saída desconhecida recusa o lote para retry futuro.
- webhook_events guarda somente o evento normalizado por lista de campos permitidos, sem headers, credenciais ou payload bruto arbitrário. Cada mensagem usa uma chave por conta/ID; cada status inclui também estado/timestamp. A confirmação da auditoria técnica é atômica com a mensagem.

O contrato sendWhatsAppText aceita um adapter server-only; sem adapter lança erro explícito. Não há fetch à Meta, sucesso simulado, resposta automática ou criação automática de lead.

### Correções A01/A02 — identidade da mensagem e nome do contato

A migration 008 substitui ingest_whatsapp_events(jsonb), sem editar 001–007. Antes, a comparação de todo o payload incluía display_name e o upsert priorizava o nome recebido sobre o nome salvo. Agora:

- A identidade imutável inbound é composta por kind, waba_id, phone_number_id (conta resolvida no banco), external_message_id, wa_id/remetente, type, text_body e provider_timestamp. São comparados os valores normalizados recebidos pela RPC, inclusive timestamp; não há normalização adicional de texto/timestamp para deduplicação. Campo inesperado continua recusado. Status callbacks mantêm sua lógica anterior.
- display_name é metadado opcional do contato, não identidade da mensagem. Ausência da chave, null ou nome diferente não impedem uma duplicata com identidade idêntica. Divergência real de conta, remetente, tipo, corpo ou timestamp continua recusada.
- Uma duplicata válida conta como duplicates e não impede mensagens inéditas do mesmo lote. Não reescreve o evento original nem cria mensagem/conversa, inclusive se a conversa já estiver fechada. Todo o lote permanece transacional.
- A ingestão, inclusive uma duplicata válida, só pode preencher contacts.display_name quando o valor atual é NULL e o nome recebido não é vazio. A migration 009 amplia a normalização das bordas para o conjunto explícito de whitespace descrito abaixo; string vazia/somente whitespace vira ausência. Um nome com conteúdo já existente nunca é substituído ou apagado, mesmo por eventos mais recentes.
- O primeiro nome válido processado preenche a ausência; esta política não tenta escolher o nome cronologicamente mais recente. Um evento atrasado não sobrescreve um nome existente. Atualização posterior de perfil/nome será uma operação explícita distinta em etapa futura, fora desta entrega.
- O preenchimento de nome em duplicata também participa da transação: se outra mensagem do lote falhar, ele é revertido. Payloads de webhook_events gravados antes da 008 permanecem intactos e podem ser reconhecidos como duplicatas pela regra nova.

| Nome atual | Nome recebido                | Resultado  |
| ---------- | ---------------------------- | ---------- |
| NULL       | João                         | João       |
| João       | NULL/ausente/vazio           | João       |
| João       | João Silva                   | João       |
| Nome atual | Nome antigo, evento atrasado | Nome atual |

Historicamente, nas correções A01/A02, POST permaneceu fechado com 503 sem autenticador. A autenticação HMAC é uma alteração posterior da Fase 02C1; nenhuma dessas correções muda regras da Fase 01.

### Correção F03 — whitespace no nome do contato

A migration 202610270009_whatsapp_display_name_whitespace.sql substitui somente a RPC de ingestão e corrige valores antigos sem conteúdo. As migrations 001–008 permanecem intactas. A assinatura da RPC, os grants, RLS, locks e a identidade imutável de A01/A02 não mudam.

Antes de decidir qualquer preenchimento, a RPC apara as bordas do nome recebido usando o conjunto explícito Unicode White_Space: U+0009–U+000D (incluindo tabulação, LF e CR), U+0020, U+0085, U+00A0 (NBSP), U+1680, U+2000–U+200A, U+2028, U+2029, U+202F, U+205F e U+3000. O resultado vazio é NULL. O conjunto é declarado no SQL, sem depender de locale ou de regex implícita. Caracteres internos de nomes com conteúdo são preservados.

Assim, "\t\n", NBSP e misturas somente desses caracteres não preenchem o contato nem impedem o primeiro nome válido posterior. Nomes existentes com conteúdo nunca são aparados, apagados ou substituídos pela ingestão. A política também vale para duplicatas, sem alterar a identidade ou o payload técnico original; preenchimento e mensagens inéditas continuam na mesma transação.

Ao aplicar 009, somente nomes antigos vazios ou compostos inteiramente pelo mesmo conjunto de whitespace são convertidos para NULL. Isso desbloqueia o preenchimento de contatos atingidos pelo F03 antes da correção. Nomes com conteúdo útil permanecem byte a byte iguais; mensagens, conversas e webhook_events não são reescritos. A atualização desses contatos usa o trigger updated_at já existente. Não há atualização geral de perfil nem nova API.

### Homologação remota controlada (sem Meta)

Os scripts operacionais são exclusivos do terminal/server-side. Eles não aplicam migrations nem alteram schema, grants, RLS ou a autenticação do POST. Nenhuma homologação remota foi executada na criação destes scripts.

**Permissões existentes:** a migration 006 revoga leitura/escrita direta inclusive de service_role nas tabelas WhatsApp. A secret key permite chamar a RPC, mas não preparar a conta nem consultar/limpar fixtures. Por isso, conforme a opção aprovada, os scripts usam duas conexões ao mesmo projeto: SUPABASE_SECRET_KEY para a RPC HTTP e WHATSAPP_HOMOLOGATION_DATABASE_URL administrativa para a conta fictícia, consultas e cleanup. Não há INSERT direto em contacts, conversations ou messages.

Pré-requisitos: migrations 001–009 já implantadas e dependências locais instaladas, incluindo pg (devDependency para os scripts). Preencha somente no .env.local ignorado pelo Git:

- NEXT_PUBLIC_SUPABASE_URL: URL HTTPS padrão do projeto, https://<project-ref>.supabase.co.
- SUPABASE_SECRET_KEY: chave atual server-side sb_secret_...; nunca usar prefixo NEXT_PUBLIC.
- WHATSAPP_HOMOLOGATION_DATABASE_URL: conexão PostgreSQL administrativa direta do mesmo projeto (host db.<project-ref>.supabase.co, usuário postgres), ou pooler de sessão (host *.pooler.supabase.com, usuário postgres.<project-ref>), porta 5432, database postgres. Codifique caracteres especiais da senha na URL. Não utilize pooler transacional/porta 6543.
- SUPABASE_DATABASE_CA_PATH: caminho obrigatório para o certificado CA oficial do PostgreSQL, baixado do painel do Supabase. Exemplo: `SUPABASE_DATABASE_CA_PATH=./certs/supabase-ca.crt` em `.env.local`. Caminhos relativos são resolvidos a partir da raiz do projeto; caminhos absolutos também são aceitos. Os scripts recusam arquivo ausente, ilegível ou certificado PEM inválido com erro sanitizado. Essa variável substitui a antiga configuração opcional do CA. TLS sempre verifica o certificado; não há opção para desativar essa verificação. A `WHATSAPP_HOMOLOGATION_DATABASE_URL` pode ser informada sem `sslmode=require`: a configuração TLS vem exclusivamente de `ssl: { ca: conteúdo do arquivo, rejectUnauthorized: true }`. O driver recebe campos separados para que parâmetros da URL não substituam a configuração TLS, conforme a [documentação do node-postgres](https://node-postgres.com/features/ssl).

O próprio script carrega .env.local relativo à raiz do projeto. Não é necessário passar secrets como argumento. URLs ausentes, credenciais ausentes, destino diferente e parâmetros inseguros são recusados. Não envie credenciais no chat nem registre .env.local no Git.

| Operação                                    | Comando                          | Confirmação digitada    |
| ------------------------------------------- | -------------------------------- | ----------------------- |
| Criar/reutilizar fixture e ingerir mensagem | pnpm homologate                  | HOMOLOGAR <project-ref> |
| Limpar somente essa fixture                 | pnpm homologate:whatsapp:cleanup | LIMPAR <project-ref>    |

A URL remota e os identificadores fictícios são mostrados antes da confirmação. Não há --yes, confirmação por pipe ou escolha arbitrária de IDs/payload. A conexão só é aberta após a frase exata. Execuções simultâneas destes scripts são recusadas por advisory lock; SQL usa transações, locks e limites de tempo. Isso não substitui homologação geral de concorrência da aplicação.

Fixtures fixas em scripts/lib/whatsapp-homologation-fixture.mjs:

| Campo                | Valor                                                |
| -------------------- | ---------------------------------------------------- |
| whatsapp_accounts.id | 4d4f5449-5645-4000-8000-00000000002a                 |
| name                 | MOTIVE HOMOLOGACAO                                   |
| waba_id              | 00000000000000000000000000000002                     |
| phone_number_id      | 00000000000000000000000000000003                     |
| display_phone_number | +000000000000 (fictício; não representa número real) |
| active               | true                                                 |
| wa_id                | motive-homologacao-fase02a (não é telefone)          |
| display_name         | Cliente Homologacao                                  |
| external_message_id  | wamid.MOTIVE_HOMOLOGACAO.FASE02A.v1                  |
| provider_timestamp   | 1793102400 (2026-10-27T12:00:00Z, fixo)              |
| kind / type          | inbound / text                                       |
| text_body            | Olá, gostaria de informações sobre consórcio.        |

A conta só é reutilizada se todos os valores esperados coincidirem. Colisões não são adotadas ou sobrescritas. A RPC ingest_whatsapp_events recebe p_events com uma única mensagem e resolve os demais IDs. Repetir o comando conserva um contato, uma conversa OPEN com lead_id NULL e uma mensagem; retorna inserted=0/duplicates=1 na repetição. Não se usa Date.now() nem IDs aleatórios. O terminal exibe apenas o resumo validado dessas fixtures, texto e contagens; não mostra erros brutos, connection string ou secret.

O cleanup verifica toda a fixture dentro da transação e exclui somente IDs exatos com critérios adicionais. Conta compartilhada com dados extras, contato alterado, mensagem divergente, conversa fechada/vinculada a lead, evento extra ou estado parcial inesperado provocam recusa antes de excluir. Não há DELETE amplo, CASCADE ou limpeza por prefixo. Uma falha posterior reverte todas as exclusões. Rodar novamente após limpeza é um no-op. É permitido limpar uma conta exata que foi criada mas ainda não recebeu mensagem.

A conta é confirmada antes da chamada HTTP para não manter seu row lock enquanto a RPC aguarda. Se ocorrer falha de rede após envio, o resultado da ingestão pode ser indeterminado; a conta/fixture pode permanecer. Repetir com os mesmos IDs é seguro. Não há cleanup automático em falhas, pois a RPC pode já ter confirmado. Não modifique manualmente essa fixture; se ela divergir, os scripts recusam e exigem inspeção administrativa independente.

### Interface e limites de homologação

Conversas (/conversations) lista contato, telefone, última mensagem, horário, status e vínculo com lead. /conversations/[id] apresenta contato e histórico paginado, com indicação “Ainda não convertido em lead”. Não há formulário de resposta. ADMIN e AGENT usam as mesmas páginas com dados filtrados pelo banco, sem cliente privilegiado.

As referências de integração são a [documentação oficial Cloud API da Meta](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api) e o [exemplo de recebimento do SDK oficial arquivado](https://whatsapp.github.io/WhatsApp-Nodejs-SDK/receivingMessages/). Elas contextualizam o adapter; os testes locais da Fase 02C1 não representam entrega real pela Meta. A implementação usa crypto nativo do Node para HMAC e comparação timing-safe. Nunca usar o token de challenge para autenticar POST.

Nenhuma migration remota é executada automaticamente. Revise as migrations pendentes até 009 e VALIDATION.md antes de autorizar aplicação no ambiente de destino. Os testes usam somente payloads fictícios, PostgreSQL PGlite local e authenticators de teste; não demonstram integração real com a Meta.

## Limites atuais

- Sem integração WhatsApp, chatbot, distribuição automática, campanhas, importação ou métricas adicionais.
- Histórico, leads, conversas e mensagens têm paginação de 25 registros. Equipe/catálogo atendem à escala inicial; se ultrapassarem o limite PostgREST (1000 no config local), implemente paginação dessas consultas antes de ampliar a operação.
- Atualização após ações e navegação; sem Supabase Realtime nesta fase.
- Staging público implantado na Vercel em 04/11/2026; o usuário confirmou testes de Auth/RLS com ADMIN e Bruna nesse domínio.

### Diagnóstico temporário da conexão administrativa

`pnpm homologate` mostra, em falhas ao conectar PostgreSQL, somente `name`, `code`, mensagem sanitizada e categoria provável (`authentication`, `DNS`, `TLS`, `timeout`, `connection_refused` ou `unknown`). Somente textos/códigos reconhecidos são preservados; conteúdo variável, hosts, credenciais e detalhes desconhecidos são ocultados. Nenhum stack, cause ou objeto bruto do driver é impresso. O diagnóstico está habilitado apenas no entrypoint de homologação; a confirmação interativa e a verificação TLS continuam obrigatórias.

### Vínculo administrativo da fixture com lead existente

A operação administrativa específica de homologação pode vincular somente a conversa fictícia validada de MOTIVE HOMOLOGACAO a um lead aberto de Consórcio atualmente atribuído à Bruna ativa. Não cria lead, altera atribuição, muda RLS ou habilita integração Meta. O vínculo exige IDs previamente inspecionados, revisão exata da conversa, locks e transação; o recibo local é gravado antes do commit. A execução inicial é uma operação administrativa explicitamente autorizada, não uma funcionalidade da aplicação.

O recibo de reversão fica em `.homologation/whatsapp-lead-link.json`, ignorado pelo Git e sem credenciais. Preserve-o, inclusive após falha de commit, para inspecionar resultado indeterminado. Não o edite. Para remover somente esse vínculo, execute `pnpm homologate:whatsapp:unlink` e confirme projeto/conversa no terminal. A reversão exige a mesma fixture, lead e revisão gravados no recibo; se houve alteração posterior, interrompe sem modificar dados. Ela define somente `conversations.lead_id = NULL` (e o trigger existente atualiza updated_at), sem excluir mensagem, contato, conversa ou lead. Não execute a reversão se deseja manter o vínculo para homologação.

O cleanup geral continua recusando fixture vinculada. Após a reversão específica, pode-se executar o cleanup geral separadamente, se desejado.

## Provisionamento controlado do número de TESTE da Meta

Execute na raiz do projeto, em terminal interativo:

```sh
pnpm provision:whatsapp
```

O alias `pnpm provision:whatsapp:test` executa o mesmo script, com as mesmas confirmações e proteções.

O comando executa scripts/provision-whatsapp-test-account.mjs. Não faz chamadas à Meta, envio, ingestão de mensagens, migrations ou alterações de RLS. Usa exclusivamente PostgreSQL administrativo para a infraestrutura whatsapp_accounts. Não deve ser executado automaticamente em build, CI ou deploy.

Configure localmente:

```dotenv
WHATSAPP_TEST_WABA_ID=1169885138706340
WHATSAPP_TEST_PHONE_NUMBER_ID=1519898697862586
WHATSAPP_TEST_DISPLAY_PHONE_NUMBER=+1 (555) 156-4835
WHATSAPP_HOMOLOGATION_DATABASE_URL=
SUPABASE_DATABASE_CA_PATH=./certs/supabase-ca.crt
```

A URL administrativa deve apontar ao projeto desejado, direta ou pooler de sessão, porta 5432; o script deriva e exibe o project-ref antes de conectar. A URL deve conter a credencial local e não deve ser compartilhada/versionada. O CA deve ser o oficial do Supabase; TLS usa ca e rejectUnauthorized=true, sem depender de sslmode=require. Não precisa de SUPABASE_SECRET_KEY, App Secret ou access token. Essas variáveis de provisionamento não devem ir para a Vercel.

Somente o par WABA/Phone Number ID acima e o telefone de teste correspondente são aceitos. Essa restrição está explícita no script, além da validação dos IDs numéricos de 1–64 dígitos e display de até 40 caracteres. Outro número de teste exige revisão deliberada; trocar o .env.local não permite provisionar número oficial. A identificação da conta de mensagens mostrada pela Meta é o WABA ID (1169885138706340). O ID do portfólio empresarial (1281001924190390) não deve ser usado como WABA.

Confirme com a frase exata exibida: PROVISIONAR TESTE <project-ref> 1519898697862586. Não há --yes ou confirmação por pipe. Somente após essa confirmação o script carrega o CA e conecta.

Cria name=META TEST NUMBER e active=true. Reutiliza somente conta com o mesmo phone_number_id, waba_id e name; divergências e o UUID protegido de MOTIVE HOMOLOGACAO abortam sem alteração. Pode reativar e atualizar a apresentação do telefone da própria conta. Repetir com os mesmos valores é no-op, inclusive updated_at. Transação, advisory lock, row lock e índice único protegem consistência; falhas revertem gravações. Não há DELETE, escrita em contatos/conversas/mensagens ou alteração de outras contas.

A consulta final é limitada à própria conta e imprime apenas name, waba_id, phone_number_id, display_phone_number e active. Nunca imprime connection string, senha, secrets ou erro bruto do driver. Em falha de rede no COMMIT o resultado pode ser indeterminado; repetir com os mesmos IDs é seguro.

O comando foi validado localmente com PGlite e testes de segurança. Em 05/11/2026, após solicitação explícita do usuário, `pnpm provision:whatsapp:test` foi executado no projeto configurado: código 0 e conta de teste confirmada com active=true. Concorrência com conexões reais ainda depende de homologação operacional.

### Callback Meta configurado para staging — 05/11/2026

App MOTIVE LEADS (1139169371917116), callback https://motive-leads-staging.vercel.app/api/webhooks/whatsapp salvo após verificação com WHATSAPP_WEBHOOK_VERIFY_TOKEN. Somente messages está assinado, versão v27.0; campos extras automaticamente assinados pela Meta foram desmarcados. Nenhum access token foi criado e nenhum número oficial foi conectado. O painel informa que apps não publicados recebem apenas webhooks de teste enviados pelo painel; o app não foi publicado nesta operação.

GET com token válido: 200 e challenge exato; token inválido: 403; POST sem assinatura: 403. O estado do painel comprova callback e assinatura do campo; ainda não comprova entrega inbound até o banco nem foi consultada separadamente a associação app/WABA via subscribed_apps.

### Fase 02C homologada com tráfego real de teste — 06/11/2026

Associação do app MOTIVE LEADS (1139169371917116) à WABA 1169885138706340 confirmada por POST subscribed_apps seguido de GET. Mensagem enviada pelo usuário ao número de teste chegou ao staging e ao Supabase: contato, conversa OPEN sem lead, uma mensagem INBOUND/RECEIVED e evento processado sem erro. ADMIN visualizou; Bruna autenticada recebeu lista vazia e “Registro não encontrado” ao acessar a conversa diretamente, mantendo a sessão ativa.

As pendências de associação e entrega registradas acima em 05/11 estão resolvidas para esse teste. Evidências e limites em VALIDATION.md. Sem número oficial, envio pela Cloud API, chatbot, publicação do app, migrations ou alteração de RLS; a homologação não autoriza automaticamente ampliar esse escopo.
