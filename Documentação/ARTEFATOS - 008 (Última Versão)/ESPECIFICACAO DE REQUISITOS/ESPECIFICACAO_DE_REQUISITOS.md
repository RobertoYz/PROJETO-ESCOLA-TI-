# ESPECIFICAÇÃO DE REQUISITOS — ANJO NEXUS (versão 008)

Requisitos **implementados** no código atual (`MVPs/Versão Atual`). Cada requisito indica os casos de uso que o realizam (documento `07 - DESCRICAO DOS CASOS DE USO`). O que estava na versão 007 e não foi implementado está na seção final, **Fora de Escopo MVP**.

A numeração foi refeita nesta versão. A tabela de correspondência com a 007 está no fim do documento.

---

## 1. REQUISITOS FUNCIONAIS

### Módulo 1 — Cadastro, autenticação e conta

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-01 | O sistema deve permitir o cadastro da consultoria em etapas: dados da consultoria e do titular (nome da consultoria, nome, e-mail e senha de no mínimo 8 caracteres), aceite dos termos, confirmação do e-mail, escolha do plano e da forma de pagamento. A agência e o usuário só devem ser gravados na confirmação final, numa única transação junto com a cobrança. | UC02 |
| RF-02 | O sistema deve definir automaticamente quem fez o cadastro como titular da consultoria (`agencias.owner_id`, perfil `consultor_admin`). | UC02 |
| RF-03 | O sistema deve confirmar o e-mail do cadastro com um código de 6 dígitos enviado por e-mail, válido por 15 minutos, com no máximo 5 tentativas e intervalo mínimo entre reenvios. Se o código estiver certo, deve emitir um token de verificação de uso único, exigido no registro. O sistema deve recusar e-mail já cadastrado antes de enviar o código. | UC03 |
| RF-04 | O sistema deve exigir o aceite das versões vigentes dos Termos de Uso e da Política de Privacidade e registrar a prova do aceite: versões, hashes SHA-256 dos documentos, HMAC do e-mail com identificador da chave, IP, navegador e data. Os documentos publicados devem ser imutáveis, e cada tipo deve ter uma única versão vigente. | UC02, UC04 |
| RF-05 | O sistema deve autenticar, na mesma tela, consultores e Administrador Global por e-mail e senha, e startups por login (sem "@") e senha, emitindo tokens de API. | UC06, UC53 |
| RF-06 | O sistema deve recusar o login de convites não ativados, de membros inativos e de consultorias suspensas pela administração, e encaminhar cada perfil para a sua área após o login. | UC06 |
| RF-07 | Quando a assinatura não estiver vigente, o login deve emitir um token restrito (`pagamento:gerenciar`) que permita apenas consultar a cobrança anterior (válida por 60 minutos), reaproveitá-la, gerar nova cobrança ou trocar o plano. Se a consulta encontrar a cobrança paga, o sistema deve ativar a assinatura por contingência. | UC07, UC08 |
| RF-08 | O sistema deve permitir que uma conta que nunca pagou cancele o próprio cadastro, apagando agência e usuário e liberando o e-mail. | UC09 |
| RF-09 | O sistema deve permitir a recuperação de senha por link enviado por e-mail, com token aleatório guardado como hash e validade de 60 minutos. A resposta deve ser a mesma exista ou não o e-mail, e o endereço do link deve vir sempre da configuração do servidor. | UC10 |
| RF-10 | O sistema deve permitir que o usuário autenticado altere nome, e-mail (único) e, opcionalmente, a senha, por um modal global. | UC13 |
| RF-11 | O sistema deve permitir encerrar a sessão revogando o token atual, inclusive no portal da startup. | UC12, UC55 |
| RF-12 | O sistema deve permitir que **apenas o titular** cancele a conta, exigindo a senha atual (conferida no servidor) e a ciência expressa da exclusão irreversível num modal próprio da aplicação. O cancelamento deve revogar os tokens de todos os membros e apagar fisicamente, numa transação, minutas, alertas, favoritos, Kanban e arquivos, startups, usuários e a agência, iniciando a contagem de retenção dos aceites dos termos. | UC52 |

### Módulo 2 — Planos, cotas e pagamentos

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-13 | O sistema deve listar os planos de assinatura com preço mensal e as cinco cotas: startups, membros da equipe (nulo = ilimitado), minutas por IA no mês, armazenamento total em MB e tamanho máximo por arquivo em MB. | UC01 |
| RF-14 | O sistema deve aceitar pagamento por PIX ou cartão de crédito, escolhido no cadastro, na renovação e na troca de plano. | UC02, UC47, UC48, UC50 |
| RF-15 | O sistema deve aplicar as cotas do plano: bloquear novas startups, novos membros (ou reativações), novas minutas por IA no mês e novos anexos quando o limite for atingido, respondendo com os números da cota (atual, limite, restantes, plano) para o front sugerir upgrade. Minutas excluídas continuam contando no mês; versões salvas à mão não contam. | UC24, UC32, UC35, UC40, UC41, UC43 |
| RF-16 | O sistema deve criar as cobranças no AbacatePay com link válido por 60 minutos e identificador externo, e reaproveitar um link aberto da mesma forma de pagamento em vez de criar outro. | UC05, UC47 |
| RF-17 | O sistema deve receber as notificações do AbacatePay por webhook, aceitar apenas as que trazem o segredo configurado, ignorar eventos de cobranças antigas e: ativar e somar 30 dias ao vencimento vigente (renovação acumulativa) no pagamento principal; aplicar o plano novo com 30 dias mais os dias extras no pagamento de upgrade; suspender a conta no cancelamento ou estorno da cobrança principal. | UC71 |
| RF-18 | O sistema deve mostrar ao titular o plano, a forma de pagamento, o status, o vencimento, os dias restantes e o consumo de startups, membros, minutas do mês e armazenamento. | UC46 |
| RF-19 | O sistema deve liberar a renovação quando faltarem 5 dias ou menos para o vencimento (ou depois de vencida), sem perder os dias restantes. | UC47 |
| RF-20 | O sistema deve permitir trocar a forma de pagamento entre PIX e cartão, gerando a cobrança na hora se a conta não estiver ativa. | UC48 |
| RF-21 | O sistema deve simular uma troca de plano sem gravar nada, informando tipo (upgrade, downgrade ou troca imediata), dias restantes, crédito, dias extras, duração do novo ciclo, valor a pagar e impedimentos de cota. | UC49 |
| RF-22 | No upgrade, o sistema deve cobrar o preço cheio do plano novo e converter o valor dos dias restantes do plano atual em dias extras do novo ciclo. O plano atual deve continuar valendo até a confirmação do pagamento. | UC50 |
| RF-23 | No downgrade, o sistema deve recusar a troca se o uso atual passar das cotas do plano menor, listando o excedente; se couber, deve agendá-la para o vencimento, sem cobrança, permitindo cancelar o agendamento. No vencimento, deve aplicar o downgrade só se o uso ainda couber. | UC50, UC51, UC67 |
| RF-24 | O sistema deve processar diariamente o ciclo das assinaturas: avisar o titular por e-mail quando faltarem 5 dias ou menos; manter o acesso por 2 dias de carência após o vencimento, com um e-mail de aviso; suspender depois da carência; apagar em cascata as contas vencidas há mais de 30 dias e as que nunca pagaram em 3 dias. | UC66 |

### Módulo 3 — Equipe e controle de acesso

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-25 | O sistema deve convidar consultores por dois canais: link enviado por e-mail e PIN de 6 dígitos mostrado a quem convidou, para repasse por outro canal. O convite deve valer 48 horas, aceitar até 5 tentativas de PIN e permitir reenvio. Na ativação, o convidado define a própria senha. | UC11, UC41, UC44 |
| RF-26 | O sistema deve controlar o acesso por permissões atômicas: `startups.criar_editar`, `startups.excluir`, `kanban.gerenciar`, `minutas.gerenciar`, `equipe.gerenciar` e `assinatura.gerenciar`. O titular tem todas; `assinatura.gerenciar` não pode ser delegada; quem não é titular não concede `equipe.gerenciar` nem permissões que não tem. | UC41, UC42 |
| RF-27 | O sistema deve listar a equipe com status, permissões e cota de assentos, e permitir alterar permissões, inativar (revogando os tokens na hora), reativar (consumindo assento) e remover membros. Ninguém pode agir sobre si mesmo nem sobre o titular. | UC40, UC42, UC43, UC45 |

### Módulo 4 — Carteira de startups

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-28 | O sistema deve permitir cadastrar, listar (com busca), consultar, editar e excluir startups da própria consultoria. O CNPJ não pode se repetir na mesma consultoria. | UC23, UC24, UC26, UC27 |
| RF-29 | O sistema deve armazenar da startup: CNPJ, razão social, nome fantasia, data de abertura, e-mail, telefone, endereço completo, porte, regime tributário, nicho de atuação e pitch. | UC24, UC26 |
| RF-30 | O sistema deve consultar os dados do CNPJ na BrasilAPI, com contingência automática na ReceitaWS e cache de 7 dias, depois de validar os dígitos verificadores, e preencher o formulário com razão social, nome fantasia, situação cadastral, data de abertura, CNAE, natureza jurídica, porte, endereço e contato. | UC25 |
| RF-31 | O sistema deve oferecer, na edição da startup, a sincronização sob demanda com a Receita Federal, ignorando o cache. | UC25, UC26 |
| RF-32 | A exclusão de startup deve ser lógica, revogar na hora o acesso dela ao portal e liberar a vaga da cota. A exclusão física deve ocorrer automaticamente depois de 30 dias. | UC27, UC66 |
| RF-33 | O sistema deve oferecer um seletor global para escolher a startup ativa, usada como contexto pelo Radar, favoritos, Kanban, minutas e alertas, sem novo login. | UC14 |

### Módulo 5 — Portal da startup

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-34 | O sistema deve permitir que o consultor crie e altere a credencial do portal de cada startup (login único de 3 a 60 caracteres sem "@", senha e ativo ou inativo). | UC28 |
| RF-35 | O sistema deve oferecer à startup um portal **somente leitura** com o nome da consultoria, o total de processos, a contagem por etapa e a lista dos processos dela no Kanban. | UC53, UC54 |

### Módulo 6 — Radar de editais

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-36 | O sistema deve capturar automaticamente editais de 9 fontes — FINEP (nacional), FAPESP (SP), FAPESC (SC), FAPEMIG (MG), FAPERJ (RJ), FAPERGS (RS), FAPEMAT (MT), FAPEG (GO) e FAPDF (DF) — com uma fonte a cada 15 minutos, entre 03:30 e 05:30. | UC64, UC65 |
| RF-37 | O sistema deve identificar cada edital por uma chave única (`external_id`: o id do portal ou um hash de título e link) e atualizar, em vez de duplicar, um edital já capturado. | UC64 |
| RF-38 | O sistema deve limpar e padronizar o texto capturado e normalizar o status em aberto (`active`) ou encerrado (`closed`). | UC64 |
| RF-39 | O sistema deve listar os editais com paginação no servidor (20 por página, no máximo 50) e filtros combinados: texto no título e no objetivo, fontes, abrangência, perfil do proponente, compatibilidade mínima, orçamento mínimo e somente favoritos. A ordenação deve ser por compatibilidade, prazo, orçamento ou título, e a lista deve trazer os totais por fonte. | UC15 |
| RF-40 | O sistema deve mostrar o detalhe do edital: datas, orçamento, objetivo, público, condição de financiamento, lista de documentos exigidos e link para o site oficial. | UC16 |
| RF-41 | O sistema deve calcular um índice de compatibilidade (%) entre a startup ativa e cada edital, por regras de nicho, porte e público e orçamento, com pontos fortes e de atenção. | UC15, UC19 |
| RF-42 | O sistema deve permitir favoritar e desfavoritar editais, ligando o favorito ao usuário e à startup ativa. | UC15, UC17 |
| RF-43 | O sistema deve permitir enviar um edital para a coluna Backlog do Kanban da startup ativa. | UC18 |
| RF-44 | O sistema deve permitir que o Administrador Global sincronize uma fonte ou todas na hora. | UC63 |
| RF-45 | O sistema deve oferecer um comando de servidor (`editais:processar-pdfs`) que extrai do PDF do edital, por expressões regulares, documentos exigidos, prazo, orçamento e faturamento. | — (comando operacional) |

### Módulo 7 — Alertas

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-46 | O sistema deve gerar alertas de compatibilidade, sem duplicar, para editais com índice de 70% ou mais em relação à startup ativa, quando o painel for aberto. | UC19 |
| RF-47 | O sistema deve gerar alertas de prazo para editais que encerram em até 15 dias, classificados como crítico (até 3 dias), urgente (até 7) ou atenção (até 15), ligados ao card do Kanban do mesmo edital, e permitir enviá-los por e-mail. | UC20, UC21 |
| RF-48 | O sistema deve mostrar o número de alertas não lidos de cada tipo e permitir marcar um ou todos como lidos. | UC19, UC20 |

### Módulo 8 — Kanban de processos

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-49 | O sistema deve manter um quadro Kanban por consultoria, criado no primeiro acesso com as colunas Backlog, A fazer, Em elaboração, Bloqueado, Pronto para Submissão e Submetido, e mostrar só os cards da startup ativa. | UC29 |
| RF-50 | O sistema deve permitir criar, editar (título, descrição e prazo), mover entre e dentro das colunas (posição fracionária, sem renumerar) e excluir cards. | UC30 a UC33 |
| RF-51 | O sistema deve permitir anexar arquivos aos cards, respeitando o limite por arquivo e o espaço total do plano; listar os arquivos de cada startup; baixar só arquivos da própria consultoria; excluir arquivos; e apagar do disco, de hora em hora, os arquivos de cards e anexos excluídos. | UC32, UC34, UC70 |

### Módulo 9 — Minutas de proposta

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-52 | O sistema deve gerar a minuta a partir de um processo (startup e edital) e da ideia do projeto (mínimo de 15 caracteres), montando o contexto com os dados da startup (inclusive o pitch) e do edital. Deve chamar os provedores em cascata — Gemini, DeepSeek, Groq — com chave sorteada entre as configuradas, e usar um motor determinístico local se todos falharem. | UC35 |
| RF-53 | O sistema deve oferecer um editor do texto da minuta e um botão para copiar o texto inteiro. | UC37 |
| RF-54 | Ao salvar uma edição, o sistema deve criar uma nova versão numerada e ligada à anterior (`origem = manual`), sem alterar a anterior, registrando autor e modelo. | UC37 |
| RF-55 | O sistema deve exportar qualquer versão para Word (.docx, OpenXML) e PDF (A4). | UC38 |
| RF-56 | O sistema deve listar as minutas e versões por startup, edital ou processo, e permitir excluir versões com exclusão lógica (o número não é reaproveitado e o crédito não volta). | UC36, UC39 |

### Módulo 10 — Administração global

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-57 | O sistema deve oferecer um painel exclusivo para o Administrador Global. | UC56 |
| RF-58 | O painel deve mostrar usuários por status, consultorias por status, consultorias e faturamento estimado por plano, receita mensal estimada (MRR), divisão PIX/cartão e editais por fonte, região e situação. | UC56 |
| RF-59 | O sistema deve permitir ao Administrador Global listar e filtrar consultorias, suspender (revogando os tokens de todos os usuários) ou reativar, ajustar o plano sem cobrança (com dias extras opcionais) e excluir uma consultoria com todos os dados. | UC57 a UC60 |
| RF-60 | O sistema deve mostrar a situação de cada radar (total e abertos, última sincronização, método de extração, resposta, código HTTP e latência do portal) e o detalhe com os últimos editais. | UC61, UC62 |

### Módulo 11 — Aplicativo e rotinas de manutenção

| Código | Requisito | Casos de uso |
|---|---|---|
| RF-61 | O sistema deve oferecer uma página com o download do aplicativo Android, um QR Code para abrir no celular e o guia de instalação. | UC22 |
| RF-62 | O sistema deve executar rotinas diárias de manutenção: apagar verificações de e-mail vencidas há mais de 24 horas e expurgar os aceites de termos cuja retenção acabou (exceto os de preservação excepcional). | UC68, UC69 |

---

## 2. REQUISITOS NÃO FUNCIONAIS

| Código | Categoria | Requisito |
|---|---|---|
| RNF-01 | Segurança / Arquitetura | Multi-tenant em banco único: todo dado de negócio deve chegar à `agencia_id`, e toda consulta deve filtrar pela consultoria do usuário autenticado, impedindo o acesso a dados de outra consultoria pela API. |
| RNF-02 | Segurança | A autenticação deve ser *stateless*, por tokens Laravel Sanctum (Bearer), com habilidades por tipo de token (`pagamento:gerenciar`, `portal-startup`). |
| RNF-03 | Segurança | O controle de acesso deve usar policies (`StartupPolicy`, `EquipePolicy`), o enum `Permissao` e middlewares (`CheckPagamentoAtivo`, `EnsureAdminGlobal`). |
| RNF-04 | Segurança | O token do portal da startup só pode acessar `/api/portal/*` e o logout, e um token de consultor não pode acessar `/api/portal/*` (`IsolarPortalStartup`). |
| RNF-05 | Segurança | As rotas públicas sensíveis devem ter limite de requisições por minuto (login 15, cadastro 10, esqueci senha 5, redefinir senha 5, CNPJ 20, convite 10 a 30), respondendo 429 quando excedido. |
| RNF-06 | Segurança | Senhas devem ser guardadas com hash; tokens de API, de recuperação de senha, códigos e tokens de verificação de e-mail devem ser guardados só como hash; o PIN do convite deve ser cifrado; o e-mail no registro de aceite deve ser guardado como HMAC com identificador de chave. |
| RNF-07 | Arquitetura | As integrações externas (AbacatePay, BrasilAPI e ReceitaWS) devem passar por adapters que traduzem os formatos de terceiros para o modelo interno. |
| RNF-08 | Disponibilidade | A geração de minutas não pode falhar por indisponibilidade de IA: cascata Gemini → DeepSeek → Groq, várias chaves sorteadas por provedor e motor determinístico local no fim. |
| RNF-09 | LGPD | O encerramento da conta deve apagar fisicamente os dados numa transação atômica, liberando e-mails e CNPJs; startups excluídas devem ser apagadas em definitivo em 30 dias; contas vencidas em 30 dias; o aceite dos termos deve ser mantido só pelo prazo legal configurado (padrão de 5 anos) e depois expurgado. |
| RNF-10 | Tecnologia | Back-end em PHP 8.2 ou superior com Laravel 12 e MySQL 8; front-end em HTML, CSS e JavaScript puro (ES modules), sem framework; aplicativo Android empacotado com Capacitor 7. |
| RNF-11 | Infraestrutura | O sistema deve funcionar em hospedagem compartilhada (HostGator), sem processos permanentes: tarefas pelo cron (`schedule:run` a cada minuto), cache em arquivo, e-mails síncronos e captura de editais dentro do processo agendado. |
| RNF-12 | Resiliência | As chamadas ao AbacatePay devem ter tempo limite (padrão de 10 s para resposta e 5 s para conexão), para não prender a requisição do usuário. |
| RNF-13 | Desempenho | A listagem do Radar deve ser paginada e filtrada no servidor, com índices em `editals` (`deadline`, `status`, `fonte`, `status + fonte`), catálogo em cache com controle de versão e resposta 304 (ETag) para clientes com o catálogo atualizado. Critério de aceite no teste de carga k6: p95 < 250 ms e p99 < 500 ms na listagem; p95 < 100 ms nas respostas 304. |
| RNF-14 | Desempenho | O código deve evitar consultas N+1: o carregamento preguiçoso de relações é bloqueado fora da produção (`Model::preventLazyLoading`). |
| RNF-15 | Segurança / Desempenho | O Apache deve forçar HTTPS, comprimir as respostas textuais (`mod_deflate`) e definir o cache dos arquivos estáticos (`mod_expires`). O back-end deve ficar fora do diretório público, acessado só pelo `laravel_api.php`. |
| RNF-16 | Integridade | As operações que verificam uma condição e depois gravam devem rodar em transação com bloqueio de linha (`lockForUpdate`), evitando resultados errados em acessos simultâneos: convite e reativação de membros, anexos do Kanban, geração e versionamento de minutas, webhook, renovação, verificação de e-mail e login do portal. (A criação de startup confere a cota sem bloqueio.) |
| RNF-17 | Portabilidade | O front deve detectar o ambiente e usar a API local (`127.0.0.1:8000`) no desenvolvimento e `https://anjonexus.com.br/api` em produção e no aplicativo. |
| RNF-18 | Desempenho | A captura de editais deve ser escalonada (uma fonte por vez, a cada 15 minutos, na madrugada) e sem sobreposição da mesma fonte, para não estourar a memória da hospedagem. |
| RNF-19 | Usabilidade / API | Os erros de negócio devem ser devolvidos em JSON com `codigo_erro` estável (por exemplo `PAGAMENTO_PENDENTE`, `LIMITE_MINUTAS_ATINGIDO`, `DOWNGRADE_EXCEDE_COTA_PLANO`), para o front mostrar a mensagem e a ação adequadas. |
| RNF-20 | Segurança | Ações destrutivas (cancelar conta, excluir startup, remover membro, excluir consultoria) devem pedir confirmação num modal próprio da aplicação, não em alertas nativos do navegador. |
| RNF-21 | Qualidade | O sistema deve ter testes automatizados: PHPUnit (unidade e funcionalidade, em `back/tests`), Playwright (fim a fim, em `back/tests-e2e`) e k6 (carga, em `back/tests/performance`), nunca executados contra a produção. |
| RNF-22 | Entrega | O APK deve ser compilado pelo GitHub Actions (`build-apk.yml`) e publicado em `front/downloads/anjonexus.apk`. |

---

## 3. FORA DE ESCOPO MVP

Requisitos da versão 007 (ou planejados) que **não estão implementados** no código atual.

### 3.1 Requisitos funcionais fora de escopo

| Código na 007 | Requisito | Situação atual |
|---|---|---|
| RF-07 | Bloquear a recuperação de senha autônoma para contas secundárias. | Qualquer consultor usa a recuperação. O portal da startup não tem recuperação. |
| RF-08 | O titular redefine ou altera a senha dos usuários secundários. | Substituído pelo convite com PIN: o membro define a própria senha. |
| RF-09 | Inserir e editar dados fiscais e cadastrais da agência. | `agencias` tem só o nome. |
| RF-10 | Upload e edição do logotipo da consultoria. | Não existe. |
| RF-36 | Aplicar logotipo e identidade visual da consultoria no portal da startup. | O portal mostra só o nome da consultoria. |
| RF-37 (parte) | A startup acessa o histórico de minutas pelo portal. | O portal mostra só os processos do Kanban. |
| RF-25 | Cobrar a diferença pró-rata no upgrade. | Substituído: cobra o preço cheio e converte o crédito em dias extras (RF-22 atual). |
| RF-39 / RF-40 (parte) | Faturamento e nível de maturidade tecnológica (TRL) da startup. | Só existem porte e nicho de atuação. |
| RF-46 | Barra de progresso do preenchimento do perfil da startup. | Não existe. |
| RF-47 | Tags de nichos de mercado da startup. | O nicho é um único campo de texto. |
| RF-49 (parte) | Capturar editais da Bahia (FAPESB) e de Pernambuco (FACEPE). | Sem spider. As fontes são as 9 do RF-36 atual. |
| RF-57 (parte) | Filtro específico para editais com orçamento explícito. | Há filtro de orçamento mínimo (RF-39), não um filtro "tem orçamento". |
| RF-66 / RF-67 | Alertas de prazo 72 horas e 24 horas antes, em vários canais, monitorados continuamente. | Níveis de 15, 7 e 3 dias, gerados ao abrir o painel; e-mail sob demanda. |
| RF-68 / RF-69 | Extrair do edital, por IA, regras, cronogramas e contrapartidas. | O job `AnalyzeEditalWithIA` não é usado. Há só extração por regex por comando manual (RF-45). |
| RF-70 | Lista interativa de checagem dos documentos exigidos. | A lista de documentos é exibida, mas não é marcável. |
| RF-71 / RF-73 (parte) | Cruzar automaticamente, em segundo plano, novos editais com todas as startups e notificar. | O cruzamento só ocorre para a startup ativa, quando o painel é aberto. |
| RF-72 (parte) | Compatibilidade calculada por IA. | Calculada por regras (RF-41). |
| RF-74 | Janela para inserir ou confirmar o pitch antes de gerar a minuta. | Substituído pela ideia do projeto; o pitch entra automaticamente. |
| RF-86 | Indicador de requisições de IA no painel administrativo. | Não existe. |
| RF-88 (parte) | Projeção financeira da plataforma. | Há só o MRR estimado atual. |
| RF-105 | Integração com WhatsApp. | Não existe. |
| — | Página própria de editais favoritos. | Os favoritos aparecem pelo filtro do Radar. A rota `GET /editais/favoritos` existe, mas o front não usa. |
| — | Notificações do sistema operacional no navegador e no celular. | `notificacaoMobile.js` e `sw.js` existem, mas nenhuma página os carrega. |
| — | Geração automática de minuta ao mover o card para a coluna de elaboração. | O evento `CardMovedToProposal` é disparado, mas não tem listener. |

### 3.2 Requisitos não funcionais fora de escopo

| Código na 007 | Requisito | Situação atual |
|---|---|---|
| RNF-05 | Carregar a lista de editais em até 5 segundos. | Substituído por um critério mais rigoroso, medido com k6 (RNF-13 atual). |
| RNF-06 / RNF-07 / RNF-08 | Mineração, leitura de anexos e envio de e-mails em segundo plano, por filas. | Não há fila em uso: a hospedagem não permite workers. Os spiders rodam no processo do cron e os e-mails são síncronos. |
| RNF-11 (parte) | Persistir o diagnóstico de IA de cada edital para custo zero na listagem. | Os campos `ai_*` existem, mas nenhum fluxo ativo os preenche. |
| RNF-13 / RNF-14 | WebSockets e atualização do Kanban em tempo real para outros membros. | Não existe. |
| RNF-15 | Transmitir a minuta em tempo real (streaming). | A resposta chega inteira. |
| RNF-16 / RNF-17 | Trilha de auditoria imutável com data, IP, usuário e papel. | Há só os logs do Laravel e os registros de bloqueio administrativo (`bloqueado_por_id`, `bloqueado_em`). |
| RNF-18 | Portal da startup *mobile-first*. | Adiado para a fase mobile. |

---

## 4. Correspondência com a versão 007

| 008 | 007 |
|---|---|
| RF-01, RF-02 | RF-01, RF-02, RF-89 |
| RF-03, RF-04 | RF-99, RF-100 |
| RF-05, RF-06 | RF-03, RF-04 |
| RF-07, RF-08 | RF-90, RF-91, RF-92, RF-93 |
| RF-09 | RF-05, RF-06 |
| RF-10 | RF-95 |
| RF-12 | RF-11, RF-12, RF-13 |
| RF-13, RF-15 | RF-14 a RF-19, RF-42, RF-104 |
| RF-14, RF-16, RF-17 | RF-24, RF-26, RF-27, RF-103 |
| RF-18, RF-19 | RF-101 |
| RF-20 a RF-23 | RF-20 a RF-23 |
| RF-24 | RF-27, RF-102 |
| RF-25 a RF-27 | RF-28 a RF-33 (reescritos para permissões por membro) |
| RF-28 a RF-31 | RF-38, RF-39 (parte), RF-41, RF-43 a RF-45, RF-48, RF-96 |
| RF-33 | RF-94 |
| RF-34, RF-35 | RF-34, RF-35, RF-37 (parte) |
| RF-36 a RF-40 | RF-49 a RF-56 |
| RF-41, RF-46 | RF-71 a RF-73 (por regras) |
| RF-42 | RF-58, RF-59 |
| RF-47 | RF-66, RF-67 (reescritos) |
| RF-49 a RF-51 | RF-60 a RF-65, RF-104 |
| RF-52 a RF-56 | RF-75 a RF-84, RF-97 |
| RF-57 a RF-60 | RF-85, RF-87, RF-88 (parte) |
| RF-61 | RF-98 |
| RNF-01 a RNF-04 | RNF-01, RNF-02, RNF-04 |
| RNF-07 | RNF-25 |
| RNF-08 | RNF-22 |
| RNF-09, RNF-20 | RNF-23, RNF-24 |
| RNF-10 | RNF-09, RNF-10 |
| RNF-17 | RNF-21 |
| RNF-22 | RNF-20 |

Requisitos novos desta versão, sem correspondente na 007: RF-11, RF-44, RF-45, RF-48, RF-62, RNF-05, RNF-06, RNF-11 a RNF-16, RNF-18, RNF-19 e RNF-21.
