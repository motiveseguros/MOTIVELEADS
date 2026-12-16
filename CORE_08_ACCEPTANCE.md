# CORE-08 · Aceite comercial local

16/12/2026 · Base f422c77 · Piloto pendente de aceite humano

## Resultado por critério

| Critério                 | Resultado       | Evidência                                                                                                                                                                                                                                                                                                                |
| ------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Operação sem WhatsApp    | PASS local      | Banco descartável, migrations existentes até 024, sem conta do canal ou token de envio. Mensagens, drafts e jobs permaneceram em zero. Nenhum worker executado.                                                                                                                                                          |
| Jornada comercial        | PASS SQL        | Dois leads manuais distintos com mesmo telefone, edição concorrente, atribuição, início, transferência, resolução de retorno, um ganho e uma perda. Relatório conciliado com o responsável final.                                                                                                                        |
| Carteira e leitura       | PASS local      | Terceiro lead transferido. A leitura concorrente foi deduplicada e a leitura obsoleta recebeu PT409. PostgREST retornou ficha, eventos e aviso para o responsável e zero linhas para o anterior. A URL direta exibiu “Registro não encontrado” ao anterior. O responsável marcou o aviso como lido no navegador.         |
| Volume                   | PASS na amostra | 1.253 leads no total. Consulta dos 1.250 sintéticos de volume por PostgREST em 50 páginas de 25, sem perda ou repetição. A resposta sem paginação parou em 1.000 dos 1.068 vínculos. Após a correção, a tela mostrou a especialidade de controle para os três funcionários.                                              |
| Recuperação de sessão    | PASS simulado   | Login dos três perfis pelo formulário. Invalidação da sessão simulada, retorno ao login e novo acesso ADMIN. A autenticação foi simulada em loopback. JWTs sintéticos e RLS reais no PostgreSQL.                                                                                                                         |
| Restauração              | PASS local      | pg_dump em formato custom e pg_restore em outro banco vazio do mesmo cluster. Quantidade e resumo MD5 dos registros JSONB ordenados iguais em 27 tabelas de public, app_private e auth. Não cobre roles globais, arquivos externos, identidade Supabase, recuperação entre máquinas ou recuperação em um ponto no tempo. |
| Responsividade e teclado | PARCIAL         | Chrome headless em 360, 768 e 1.366 px. Sem rolagem horizontal do documento em nove telas. Tab alcançou e-mail e senha na ordem esperada. O envio do formulário foi automatizado. Isso não comprova navegação completa por teclado, contraste, leitor de tela ou experiência em aparelho físico.                         |
| Liberação                | PENDENTE        | Requer decisão do responsável comercial após os passos abaixo. Sem autorização de publicação.                                                                                                                                                                                                                            |

## Escala e tempos observados

Na execução local final, medição aproximada em milissegundos da navegação até documento pronto e título principal presente. Uma observação por tela, com verificação periódica a cada 100 ms. Ambiente local com sessão simulada, sem latência de internet. Não equivale a percentil, tempo até interatividade ou teste de carga simultânea.

| Painel | Busca | Ficha | Equipe | Notificações | Clientes | Agenda | Relatórios | Novo lead |
| ------ | ----- | ----- | ------ | ------------ | -------- | ------ | ---------- | --------- |
| 583    | 495   | 469   | 455    | 459          | 152      | 154    | 470        | 456       |

A correção em src/lib/data.ts pagina produtos, equipe e especialidades por ordem estável, avança pelo número efetivamente recebido e interrompe em falha ou mudança de total. Cada tela ainda carrega todo o catálogo necessário em memória. Alterações simultâneas com total inalterado podem deslocar linhas entre consultas. Recarregar antes de editar especialidades em caso de mudança concorrente.

## Como repetir a prova

1. Usar cópia local sem .env.local, credenciais reais ou serviços externos. Executar pnpm lint, pnpm typecheck, pnpm test, pnpm build e pnpm format:check.
2. Em cluster PostgreSQL descartável novo sem roles da aplicação, definir CORE_TEST_DATABASE_URL para banco vazio motive_core_test_core em 127.0.0.1 com porta explícita. Executar pnpm test:core:concurrency. A suíte cria roles e dados apenas nesse ambiente de teste.
3. Os auxiliares desta máquina ficam fora do repositório em work/coexistence-planning (run-08.mjs, accept08.mjs e browser08.mjs). O primeiro provisiona seu próprio cluster e já inclui o passo 2. A prova requer build apontando para o simulador local na porta 55463, Chrome, binários PostgreSQL e PostgREST locais. Usar exclusivamente com fixtures. Não executar contra ambiente compartilhado.
4. Para restauração, usar destino isolado vazio, comparar dados, conferir permissões e testar acesso antes de aceitar qualquer substituição. Nunca restaurar por cima da origem. O ensaio desta fase comparou os dados e não substituiu nenhum ambiente.

## Roteiro de decisão da equipe

- ADMIN cria duas oportunidades fictícias, confere edição, vincula cliente, atribui e verifica dashboard. O agente inicia o atendimento, registra contato e agenda retorno. Transferir uma ficha. Conferir exclusão da carteira anterior, continuidade da agenda, resolução e fechamento. Validar resultados e CSV no mesmo período.
- Em caso de sessão perdida, entrar novamente e consultar ficha e histórico antes de repetir gravação. Se o acesso continuar indisponível, o administrador confere cadastro e situação do funcionário. Não compartilhar acessos. Suspender o piloto se houver exposição entre carteiras ou perda de registros.
- Verificar todo o roteiro por teclado e em celular físico, foco visível, leitura dos erros e dos avisos. Definir volume esperado, tempo máximo aceitável, responsável por cópias e tolerância a perda e indisponibilidade. Ensaiar restauração das permissões e acesso na infraestrutura autorizada.
- Pendentes de autorização separada a validação com Supabase Auth real e o ensaio em ambiente compartilhado. Não foram alterados dados remotos. A falha de um canal já conectado não foi induzida. O ensaio cobriu o canal ausente.
- Registrar responsável, data, resultado e ressalvas após a demonstração. O aceite da equipe e a autorização de publicação são decisões separadas.
