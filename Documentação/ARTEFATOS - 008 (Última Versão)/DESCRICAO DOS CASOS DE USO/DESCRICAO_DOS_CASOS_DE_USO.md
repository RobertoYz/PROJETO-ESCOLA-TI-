# DESCRIÇÃO DOS CASOS DE USO — ANJO NEXUS (versão 008)

Este documento descreve os **71 casos de uso implementados** no código atual (`MVPs/Versão Atual`). A numeração é a mesma dos diagramas da pasta `01 - DIAGRAMAS DE CASOS DE USO`. O que estava na versão 007 e não foi implementado está na seção final, **Fora de Escopo MVP**.

## Como ler

Cada caso de uso traz:

- **Atores**: primário (inicia) e secundários (sistemas acionados).
- **Pré-condições** e **pós-condições**.
- **Fluxo principal** numerado e **fluxos alternativos e de exceção** (A1, A2...), que indicam em qual passo começam.
- **Rotas**: endpoints de `routes/api.php` envolvidos.
- **Requisitos**: códigos da Especificação de Requisitos (pasta `08`) que o caso de uso atende.

## Regras gerais (valem para todos os casos de uso autenticados)

| Código | Regra |
|---|---|
| RG-01 | Toda rota protegida exige token Sanctum no cabeçalho `Authorization: Bearer`. Sem token válido, a API responde 401. |
| RG-02 | Toda consulta de dados de negócio filtra pela `agencia_id` do usuário autenticado (isolamento multi-tenant). Tentar acessar dado de outra consultoria resulta em 403 ou 404. |
| RG-03 | Startups (`/startups`) e minutas (`/minutas`, `/ia/*`) exigem assinatura vigente (middleware `check.pagamento`). Sem ela: 403 `PAGAMENTO_PENDENTE`; com bloqueio administrativo: 403 `CONSULTORIA_SUSPENSA`. |
| RG-04 | A assinatura é vigente quando `status_pagamento = ativo`, não há bloqueio administrativo e o vencimento mais 2 dias de carência ainda não passou. |
| RG-05 | O titular (`agencias.owner_id`) tem todas as permissões. Os demais consultores só fazem o que a lista `users.permissoes` permite. `assinatura.gerenciar` nunca é delegável. |
| RG-06 | Um usuário com `status` pendente ou inativo não autentica, e a inativação revoga todos os tokens dele na hora. |
| RG-07 | O token do portal da startup só acessa `/api/portal/*` e o logout. Um token de consultor não acessa `/api/portal/*`. |
| RG-08 | As rotas públicas sensíveis têm limite de requisições por minuto (`throttle`): login 15, cadastro 10, esqueci senha 5, CNPJ 20, convite 10 a 30. |
| RG-09 | Erros de cota respondem 403 com JSON padronizado: `codigo_erro`, `atual`, `limite`, `restantes` e `plano_atual`. |

---

# 1. Ator: Visitante

### UC01 — Consultar planos de assinatura

| | |
|---|---|
| **Atores** | Visitante |
| **Pré-condições** | Nenhuma. |
| **Pós-condições** | Os planos ficam listados para escolha. |
| **Rotas** | `GET /planos` |
| **Requisitos** | RF-13 |

**Fluxo principal**
1. O visitante abre a tela de seleção de plano.
2. O sistema lista os planos com nome, preço mensal e cotas: startups, membros da equipe, minutas por IA no mês, armazenamento total e tamanho máximo por arquivo.
3. O visitante compara e escolhe um plano (continua no UC02).

**Fluxos alternativos**
- **A1 (passo 2) — Nenhum plano cadastrado**: o sistema mostra a lista vazia. Os planos são criados pelo `PlanoSeeder`.

---

### UC02 — Cadastrar consultoria

| | |
|---|---|
| **Atores** | Visitante; Gateway AbacatePay (secundário, pelo UC05); Servidor SMTP (secundário, pelo UC03) |
| **Pré-condições** | O e-mail ainda não está cadastrado. |
| **Pós-condições** | Agência criada com `status_pagamento = pendente`; usuário titular criado e definido como `owner_id`; aceite dos termos registrado; cobrança gerada com link válido por 60 minutos. |
| **Rotas** | `GET /termos/vigentes`, `POST /auth/registrar-com-plano` (alias `POST /auth/registro`) |
| **Inclui** | UC03, UC04, UC05 |
| **Requisitos** | RF-01, RF-02, RF-03, RF-04, RF-14 |

**Fluxo principal**
1. O visitante informa o nome da consultoria, o próprio nome, o e-mail e a senha (mínimo de 8 caracteres).
2. O sistema mostra os documentos legais vigentes e o visitante os aceita (**UC04**).
3. O visitante confirma o e-mail (**UC03**).
4. O visitante escolhe o plano (UC01) e a forma de pagamento: PIX ou cartão.
5. O visitante confirma o cadastro.
6. O sistema abre uma transação, consome o token de verificação do e-mail e valida o aceite.
7. O sistema cria a agência com `status_pagamento = pendente`, cria o usuário com `perfil_acesso = consultor_admin` e grava o id dele em `agencias.owner_id`.
8. O sistema gera a cobrança (**UC05**).
9. O sistema registra o aceite dos termos e confirma a transação.
10. O sistema redireciona o visitante para o checkout do AbacatePay.

**Fluxos alternativos e de exceção**
- **E1 (passo 6) — Token de verificação ausente, vencido ou já usado**: o sistema recusa e pede para confirmar o e-mail de novo.
- **E2 (passo 6) — Documentos aceitos não são os vigentes**: o sistema recusa e pede para rever os termos.
- **E3 (passo 7) — E-mail cadastrado no meio do processo**: o sistema recusa com `EMAIL_JA_CADASTRADO`.
- **E4 (passo 8) — Gateway fora do ar ou recusou**: a transação é desfeita, nada fica gravado e o sistema informa a falha.

---

### UC03 — Confirmar e-mail por código

| | |
|---|---|
| **Atores** | Visitante; Servidor SMTP |
| **Pré-condições** | O visitante informou um e-mail válido. |
| **Pós-condições** | O sistema emite um token de verificação de uso único, guardado só como hash. |
| **Rotas** | `POST /auth/enviar-codigo-verificacao`, `POST /auth/verificar-codigo-email` |
| **Requisitos** | RF-03 |

**Fluxo principal**
1. O visitante pede o código.
2. O sistema confere o formato do e-mail e se ele já está cadastrado.
3. O sistema gera um código de 6 dígitos, guarda o hash com validade de 15 minutos, zera as tentativas e envia o código por e-mail.
4. O visitante digita o código.
5. O sistema confere o código, marca o e-mail como verificado e devolve o token de verificação.

**Fluxos alternativos e de exceção**
- **E1 (passo 2) — E-mail já cadastrado**: recusa com `EMAIL_JA_CADASTRADO` e sugere o login.
- **E2 (passo 3) — Pedido repetido antes do intervalo mínimo**: recusa com `AGUARDE_REENVIO` e informa quantos segundos faltam.
- **E3 (passo 5) — Código incorreto**: soma uma tentativa e informa quantas restam (de 5).
- **E4 (passo 5) — Quinta tentativa errada**: bloqueia com `LIMITE_TENTATIVAS_EXCEDIDO`; é preciso pedir outro código.
- **E5 (passo 5) — Código vencido**: recusa com `CODIGO_EXPIRADO`.

---

### UC04 — Aceitar Termos de Uso e Política de Privacidade

| | |
|---|---|
| **Atores** | Visitante |
| **Pré-condições** | Há uma versão vigente de cada documento (`documentos_legais.vigente_tipo`). |
| **Pós-condições** | Registro em `termos_aceites` com versões, hashes SHA-256 dos documentos, HMAC do e-mail e identificador da chave, IP, navegador e data. |
| **Rotas** | `GET /termos/vigentes`, `GET /termos/meu-aceite` |
| **Requisitos** | RF-04, RNF-09 |

**Fluxo principal**
1. O sistema devolve as versões vigentes dos Termos de Uso e da Política de Privacidade, com título, conteúdo e hash.
2. O visitante lê e marca o aceite.
3. No registro (UC02, passo 9), o sistema confere se as versões e os hashes aceitos são os vigentes e grava o aceite.

**Fluxos alternativos**
- **A1 — Usuário autenticado consulta o próprio aceite**: `GET /termos/meu-aceite` devolve as versões aceitas e a data.
- **E1 (passo 3) — Versão desatualizada**: o registro é recusado e o front manda o visitante rever os termos (`cadastro.html?rever-termos=1`).

---

### UC05 — Gerar cobrança da assinatura

| | |
|---|---|
| **Atores** | Gateway AbacatePay (secundário). É incluído pelo UC02 e pelo UC08. |
| **Pré-condições** | Agência, titular e plano definidos. |
| **Pós-condições** | `agencias.id_transacao`, `url_checkout` e `pagamento_expira_em` (agora + 60 minutos) gravados. |
| **Requisitos** | RF-16, RNF-12 |

**Fluxo principal**
1. O `AbacatePayAdapter` monta o pedido com valor do plano, forma de pagamento, dados do cliente, URLs de retorno e um `externalId` que identifica a cobrança.
2. O `AbacatePayService` envia o pedido ao gateway, com tempo limite de conexão e de resposta.
3. O adapter traduz a resposta para o formato interno.
4. O sistema grava o id da transação, o link de pagamento e a validade de 60 minutos.

**Exceções**
- **E1 (passo 2) — Tempo esgotado ou erro HTTP**: lança exceção; quem incluiu o caso de uso desfaz a operação.
- **E2 (passo 3) — Resposta sem link válido do AbacatePay**: tratada como falha.

---

### UC06 — Fazer login

| | |
|---|---|
| **Atores** | Visitante (que se torna Consultor, Consultor Titular ou Administrador Global) |
| **Pré-condições** | Conta existente. |
| **Pós-condições** | Token Sanctum completo emitido e usuário levado à área do perfil dele. |
| **Rotas** | `POST /auth/login` |
| **Ponto de extensão** | pagamento pendente (UC07) |
| **Requisitos** | RF-05, RF-06 |

**Fluxo principal**
1. O visitante informa o identificador e a senha.
2. O identificador tem "@", então o sistema autentica pela tabela `users`.
3. O sistema confere a senha e o `status` do usuário.
4. O sistema confere a consultoria: bloqueio administrativo e assinatura vigente (RG-04).
5. O sistema emite o token e devolve usuário, perfil, permissões efetivas e dados da agência e do plano.
6. O front leva o Administrador Global ao `admin-dashboard.html` e o consultor à seleção da startup ativa.

**Fluxos alternativos e de exceção**
- **A1 (passo 2) — Identificador sem "@"**: é o login do portal da startup (UC53).
- **A2 (passo 4) — Pagamento pendente ou assinatura vencida**: o sistema emite um token restrito com a habilidade `pagamento:gerenciar`, responde 403 com o status da conta e o front abre a tela de pendência (**UC07**).
- **E1 (passo 3) — Credenciais inválidas**: 401, com a mesma mensagem exista ou não o e-mail.
- **E2 (passo 3) — Convite ainda não ativado** (`status = pendente`): 403, orientando a usar o link e o PIN.
- **E3 (passo 3) — Membro inativado**: 403.
- **E4 (passo 4) — Consultoria suspensa pela administração**: 403 `CONSULTORIA_SUSPENSA`.
- **E5 — Muitas tentativas**: 429 (RG-08).

---

### UC07 — Consultar cobrança pendente

| | |
|---|---|
| **Atores** | Visitante com pagamento pendente; Gateway AbacatePay |
| **Pré-condições** | Login caiu no A2 do UC06 (token restrito). |
| **Pós-condições** | O visitante sabe se o link anterior ainda vale. |
| **Rotas** | `GET /pagamentos/consultar-anterior` |
| **Estende** | UC06 [pagamento pendente] |
| **Pontos de extensão** | UC08, UC09 |
| **Requisitos** | RF-07 |

**Fluxo principal**
1. O sistema identifica a conta pendente pelo token restrito (`resolverUsuarioPendente`).
2. O sistema consulta no AbacatePay a situação da última cobrança.
3. Se ela ainda está dentro dos 60 minutos e não foi paga, devolve o link para o usuário continuar o pagamento.

**Fluxos alternativos**
- **A1 (passo 2) — Cobrança já paga, mas o webhook ainda não chegou**: o sistema ativa a assinatura por contingência e libera o login.
- **A2 (passo 3) — Cobrança expirada**: o sistema informa e oferece o **UC08**.
- **A3 — Usuário desiste**: **UC09**.

---

### UC08 — Gerar nova cobrança ou trocar plano

| | |
|---|---|
| **Atores** | Visitante com pagamento pendente; Gateway AbacatePay (pelo UC05) |
| **Pré-condições** | Token restrito de pendência. |
| **Pós-condições** | Nova cobrança e novo link gravados; se o plano mudou, `plano_id` atualizado. |
| **Rotas** | `POST /planos/gerar-nova-cobranca` |
| **Estende** | UC07 [cobrança expirada ou troca de plano] |
| **Inclui** | UC05 |
| **Requisitos** | RF-07 |

**Fluxo principal**
1. O visitante escolhe o plano (o mesmo ou outro) e a forma de pagamento.
2. O sistema atualiza o plano da agência.
3. O sistema gera a cobrança (**UC05**) e devolve o novo link.

**Exceções**
- **E1 (passo 3) — Falha no gateway**: o sistema informa a falha e não altera a agência.

---

### UC09 — Cancelar cadastro pendente

| | |
|---|---|
| **Atores** | Visitante com pagamento pendente |
| **Pré-condições** | A conta nunca pagou (`Agencia::nuncaPagou()`). |
| **Pós-condições** | Agência, usuário e tokens apagados fisicamente; e-mail liberado para novo cadastro. |
| **Rotas** | `DELETE /auth/cancelar-cadastro-pendente` |
| **Estende** | UC07 [usuário desiste] |
| **Requisitos** | RF-08 |

**Fluxo principal**
1. O visitante confirma que quer desistir.
2. O sistema confere que a conta nunca foi paga.
3. O sistema apaga a agência e o usuário e devolve a confirmação.

**Exceções**
- **E1 (passo 2) — A conta já foi paga alguma vez**: recusa; o caminho correto é o cancelamento de conta (UC52).

---

### UC10 — Recuperar senha

| | |
|---|---|
| **Atores** | Visitante; Servidor SMTP |
| **Pré-condições** | Nenhuma. |
| **Pós-condições** | Senha trocada e pedido de recuperação apagado. |
| **Rotas** | `POST /auth/esqueci-senha`, `POST /auth/redefinir-senha` |
| **Requisitos** | RF-09 |

**Fluxo principal**
1. O visitante informa o e-mail.
2. O sistema responde sempre com a mesma mensagem, exista ou não a conta.
3. Se a conta existe, o sistema gera um token aleatório de 64 caracteres, guarda o hash em `password_reset_tokens` e envia o link. O endereço do link vem sempre da configuração (`FRONT_URL`), nunca da requisição.
4. O visitante abre o link e informa a nova senha duas vezes (mínimo de 8 caracteres).
5. O sistema confere o token e a validade de 60 minutos, troca a senha e apaga o pedido.

**Exceções**
- **E1 (passo 5) — Token inválido ou já usado**: recusa e pede um novo link.
- **E2 (passo 5) — Mais de 60 minutos**: recusa informando que o link expirou.
- **E3 — Muitas tentativas**: 429 (5 por minuto).

---

### UC11 — Ativar convite de equipe

| | |
|---|---|
| **Atores** | Visitante (consultor convidado) |
| **Pré-condições** | Convite criado pelo UC41 ou UC44, com `status = pendente`. |
| **Pós-condições** | Usuário com `status = ativo`, senha definida, e-mail marcado como verificado e dados do convite apagados. |
| **Rotas** | `GET /convites/{token}`, `POST /convites/aceitar` |
| **Requisitos** | RF-25 |

**Fluxo principal**
1. O convidado abre o link recebido por e-mail.
2. O sistema valida o token e mostra a consultoria, o nome e o e-mail (mascarado) do convidado e as tentativas restantes.
3. O convidado digita o PIN de 6 dígitos que recebeu do consultor por outro canal e define a senha.
4. O sistema confere o PIN, ativa o usuário e apaga token e PIN.

**Exceções**
- **E1 (passo 2 ou 4) — Convite vencido (48 horas)**: o sistema apaga o PIN e pede um novo convite.
- **E2 (passo 4) — PIN incorreto**: soma uma tentativa.
- **E3 (passo 4) — Quinta tentativa errada**: bloqueia o convite até o reenvio (UC44).

---

# 2. Ator: Usuário Autenticado (herdado por Consultor e Administrador Global)

### UC12 — Encerrar sessão

| | |
|---|---|
| **Atores** | Usuário Autenticado |
| **Pré-condições** | Token válido. |
| **Pós-condições** | Token atual revogado e dados de sessão do navegador apagados. |
| **Rotas** | `POST /auth/logout` |
| **Requisitos** | RF-11 |

**Fluxo principal**
1. O usuário clica em "Sair".
2. O sistema apaga o token usado na requisição.
3. O front limpa o armazenamento local e volta ao login.

---

### UC13 — Atualizar perfil do usuário

| | |
|---|---|
| **Atores** | Usuário Autenticado |
| **Pré-condições** | Token válido. |
| **Pós-condições** | Nome, e-mail e, se informada, senha atualizados. |
| **Rotas** | `GET /auth/perfil` (alias `GET /me`), `PUT /auth/perfil` |
| **Requisitos** | RF-10 |

**Fluxo principal**
1. O usuário abre o modal global "Meu perfil".
2. O sistema carrega nome, e-mail, perfil e dados da agência.
3. O usuário altera nome e e-mail e, se quiser, informa nova senha (mínimo de 8 caracteres).
4. O sistema valida e grava.

**Exceções**
- **E1 (passo 4) — E-mail já usado por outro usuário**: recusa com erro de validação no campo.

---

# 3. Ator: Consultor

> Todos os casos de uso desta seção valem também para o Consultor Titular, que herda do Consultor. Onde houver **{requer ...}**, o consultor que não é titular precisa ter aquela permissão em `users.permissoes`.

## 3.1 Conta, Radar e alertas

### UC14 — Selecionar startup ativa

| | |
|---|---|
| **Atores** | Consultor |
| **Pré-condições** | Pelo menos uma startup cadastrada. |
| **Pós-condições** | Startup ativa guardada no navegador e enviada como `startup_id` nas próximas requisições. |
| **Rotas** | `GET /startups` |
| **Requisitos** | RF-33 |

**Fluxo principal**
1. Depois do login, o front abre `selecionar-startup.html`; depois, o seletor fica no menu de todas as páginas.
2. O sistema lista as startups da consultoria.
3. O consultor escolhe uma.
4. O front guarda a escolha e recarrega o contexto da tela (Radar, Kanban, minutas, alertas).

**Fluxos alternativos**
- **A1 (passo 2) — Nenhuma startup**: o front leva ao cadastro (UC24).

---

### UC15 — Pesquisar editais no Radar

| | |
|---|---|
| **Atores** | Consultor |
| **Pré-condições** | Nenhuma para listar; startup ativa para os filtros de compatibilidade e favoritos. |
| **Pós-condições** | Página de editais exibida com os totais por fonte. |
| **Rotas** | `GET /editais` |
| **Requisitos** | RF-39, RF-41, RF-42 |

**Fluxo principal**
1. O consultor abre `busca-editais.html`.
2. O sistema devolve a primeira página (20 itens por padrão, no máximo 50), com título, fonte, região, prazo, orçamento, objetivo resumido, score de compatibilidade com a startup ativa e se é favorito.
3. O consultor combina os filtros:
   - busca por texto no título e no objetivo;
   - fontes (FINEP, FAPESP, FAPESC, FAPEMIG, FAPERJ, FAPERGS, FAPEMAT, FAPEG, FAPDF);
   - abrangência (nacional ou estadual);
   - perfil do proponente (empresa sozinha, pesquisador na empresa, apenas pesquisador, consórcio);
   - compatibilidade mínima (%);
   - orçamento mínimo;
   - somente favoritos.
4. O consultor escolhe a ordenação: maior compatibilidade, prazo mais próximo, maior orçamento ou título.
5. O sistema aplica tudo no servidor e devolve a página pedida.
6. O consultor navega entre as páginas.

**Fluxos alternativos**
- **A1 (passo 3) — "Somente favoritos" sem startup ativa**: considera os favoritos do usuário sem startup.
- **A2 (passo 5) — Nenhum resultado**: mostra a lista vazia com a opção de limpar filtros.

**Regras**: o score vem de `RadarEditaisService::calcularScoreMatch`, que compara nicho, porte e orçamento da startup com o edital.

---

### UC16 — Visualizar detalhes do edital

| | |
|---|---|
| **Atores** | Consultor |
| **Pré-condições** | Edital existente. |
| **Pós-condições** | Detalhe exibido. |
| **Rotas** | `GET /editais/{id}` |
| **Pontos de extensão** | favoritar (UC17); enviar ao Kanban (UC18) |
| **Requisitos** | RF-40 |

**Fluxo principal**
1. O consultor abre um edital da lista.
2. O sistema mostra título, fonte, status, datas (abertura, prazo, resultado), orçamento mínimo e máximo, objetivo, público, condição de financiamento e o diagnóstico de compatibilidade.
3. O sistema lista os documentos exigidos (checklist), cada um com link quando existir.
4. O consultor pode abrir o site oficial do edital (`source_url`).

**Exceções**
- **E1 (passo 1) — Edital inexistente**: 404.

---

### UC17 — Favoritar edital

| | |
|---|---|
| **Atores** | Consultor |
| **Estende** | UC16 |
| **Pós-condições** | Registro criado ou removido em `edital_favoritos` para o usuário e a startup ativa. |
| **Rotas** | `POST /editais/{id}/favoritar` |
| **Requisitos** | RF-42 |

**Fluxo principal**
1. O consultor clica em "Favoritar".
2. O sistema cria o favorito ligado ao usuário, ao edital e à startup ativa (ou sem startup, se não houver).
3. O botão muda para "Favoritado".

**Fluxos alternativos**
- **A1 (passo 2) — Já era favorito**: o sistema remove o favorito (alternância).

---

### UC18 — Enviar edital para o Kanban

| | |
|---|---|
| **Atores** | Consultor **{requer kanban.gerenciar}** |
| **Estende** | UC16 [startup ativa selecionada] |
| **Pós-condições** | Card criado na coluna Backlog, ligado ao edital e à startup. |
| **Rotas** | `POST /kanban/cards` |
| **Requisitos** | RF-43 |

**Fluxo principal**
1. O consultor clica em "Enviar para o Kanban".
2. O sistema cria o quadro da consultoria, se ainda não existir.
3. O sistema cria o card com o título do edital, `edital_id`, `startup_id` e nome da startup, no fim da coluna Backlog.
4. O front confirma e oferece abrir o Kanban.

**Exceções**
- **E1 (passo 1) — Administrador Global**: o front avisa que o envio é exclusivo das consultorias.
- **E2 (passo 3) — Sem permissão**: 403.

---

### UC19 — Consultar alertas de compatibilidade

| | |
|---|---|
| **Atores** | Consultor |
| **Pré-condições** | Startup ativa. |
| **Pós-condições** | Alertas novos gravados (sem duplicar) e contador atualizado. |
| **Rotas** | `POST /alertas/verificar`, `GET /alertas/match`, `GET /alertas/contador`, `PATCH /alertas/{id}/lido`, `POST /alertas/marcar-todos-lidos` |
| **Requisitos** | RF-46 |

**Fluxo principal**
1. Ao carregar o painel, o front pede a verificação para a startup ativa.
2. O sistema calcula, por regras, a compatibilidade da startup com cada edital (nicho, porte e público, orçamento), com pontos fortes e de atenção.
3. Para cada edital com score de 70% ou mais, o sistema grava um `AlertaMatch`, se ainda não existir.
4. O sistema devolve a lista e o número de não lidos.
5. O consultor abre um alerta e o sistema o marca como lido.

**Fluxos alternativos**
- **A1 (passo 5) — Marcar todos como lidos**.
- **E1 (passo 1) — Startup de outra consultoria**: 404.

---

### UC20 — Consultar alertas de prazo crítico

| | |
|---|---|
| **Atores** | Consultor |
| **Pré-condições** | Nenhuma (a startup ativa é opcional). |
| **Pós-condições** | Alertas de prazo gravados por nível de urgência. |
| **Rotas** | `POST /alertas/prazos-criticos/verificar`, `GET /alertas/prazos-criticos`, `GET /alertas/prazos-criticos/contador`, `PATCH /alertas/prazos-criticos/{id}/lido`, `POST /alertas/prazos-criticos/marcar-todos-lidos` |
| **Ponto de extensão** | enviar por e-mail (UC21) |
| **Requisitos** | RF-47 |

**Fluxo principal**
1. O front pede a verificação com o limite de 15 dias.
2. O sistema busca editais com prazo entre 12 horas atrás e 15 dias à frente.
3. O sistema classifica cada um: **crítico** (até 3 dias), **urgente** (até 7) ou **atenção** (até 15).
4. O sistema liga o alerta ao card do Kanban do mesmo edital, se houver, e grava um alerta por usuário, edital e nível.
5. O sistema devolve a lista e o número de não lidos; o consultor marca como lido.

**Fluxos alternativos**
- **A1 — A API recebe `enviar_email = true`**: alertas crítico e urgente ainda não enviados são mandados por e-mail na hora. O front atual não usa essa opção.

---

### UC21 — Enviar alerta de prazo por e-mail

| | |
|---|---|
| **Atores** | Consultor; Servidor SMTP |
| **Estende** | UC20 |
| **Pós-condições** | `email_enviado = true` e `email_enviado_em` preenchido. |
| **Rotas** | `POST /alertas/prazos-criticos/{id}/enviar-email` |
| **Requisitos** | RF-47 |

**Fluxo principal**
1. O consultor pede o envio de um alerta.
2. O sistema monta o e-mail com edital, prazo, dias restantes e urgência e envia ao e-mail do usuário.
3. O sistema marca o alerta como enviado.

**Exceções**
- **E1 (passo 2) — Falha no SMTP**: informa o erro e não marca como enviado.

---

### UC22 — Baixar aplicativo Android

| | |
|---|---|
| **Atores** | Consultor |
| **Pós-condições** | APK baixado ou QR Code lido no celular. |
| **Rotas** | arquivo estático `front/downloads/anjonexus.apk` |
| **Requisitos** | RF-61 |

**Fluxo principal**
1. O consultor abre `baixar-app.html`.
2. A página mostra o botão de download, um QR Code apontando para o APK e o passo a passo de instalação.
3. O consultor baixa no computador ou lê o QR Code com o celular.

---

## 3.2 Carteira de startups

### UC23 — Listar startups da carteira

| | |
|---|---|
| **Atores** | Consultor |
| **Rotas** | `GET /startups` |
| **Requisitos** | RF-28 |

**Fluxo principal**
1. O consultor abre `minhas-startups.html`.
2. O sistema lista as startups não excluídas da consultoria, com busca por nome fantasia, razão social ou CNPJ.
3. O consultor abre os detalhes de uma startup.

---

### UC24 — Cadastrar startup

| | |
|---|---|
| **Atores** | Consultor **{requer startups.criar_editar}** |
| **Pré-condições** | Assinatura vigente (RG-03) e cota de startups disponível. |
| **Pós-condições** | Startup gravada e uma vaga da cota consumida. |
| **Rotas** | `POST /startups` |
| **Ponto de extensão** | buscar CNPJ (UC25) |
| **Requisitos** | RF-15, RF-28, RF-29 |

**Fluxo principal**
1. O consultor abre `cadastrar-startup.html`.
2. O consultor informa o CNPJ e, se quiser, pede a busca dos dados (**UC25**).
3. O consultor completa ou corrige razão social, nome fantasia, data de abertura, contato, endereço, porte, regime tributário, nicho de atuação e pitch.
4. O sistema confere a permissão (`StartupPolicy::create`) e a cota do plano (`PlanoQuotaService::assertCanCreateStartup`).
5. O sistema confere se o CNPJ já está na consultoria e grava.

**Exceções**
- **E1 (passo 4) — Cota atingida**: 403 com os números da cota e sugestão de upgrade (RG-09).
- **E2 (passo 5) — CNPJ já cadastrado nesta consultoria**: recusa.
- **E3 (passo 4) — Sem permissão**: 403.

---

### UC25 — Consultar dados do CNPJ

| | |
|---|---|
| **Atores** | Consultor; BrasilAPI / ReceitaWS |
| **Estende** | UC24 [usuário informa CNPJ e pede a busca]; UC26 [usuário pede sincronização] |
| **Rotas** | `GET /cnpj/{cnpj}`, `POST /cnpj/consultar` |
| **Requisitos** | RF-30, RF-31 |

**Fluxo principal**
1. O sistema confere os dígitos verificadores do CNPJ (`CnpjValidationRule`).
2. O sistema procura o CNPJ no cache (7 dias).
3. Sem cache, consulta a BrasilAPI.
4. O `BrasilApiCnpjAdapter` converte para o formato interno: razão social, nome fantasia, situação cadastral, data de abertura, CNAE (código e descrição), natureza jurídica, sócios, porte padronizado, endereço completo, telefone e e-mail, e sugere regime tributário e nicho de atuação.
5. O sistema guarda no cache e devolve; o front preenche o formulário.

**Fluxos alternativos e de exceção**
- **A1 (passo 3) — BrasilAPI falhou**: consulta a ReceitaWS e converte com `deReceitaWs`.
- **A2 (passo 2) — Sincronização da edição (UC26)**: ignora o cache e consulta de novo.
- **E1 (passo 1) — CNPJ inválido**: 422.
- **E2 (passos 3 e A1) — CNPJ não encontrado**: 404 (`CnpjNotFoundException`).
- **E3 — As duas APIs indisponíveis**: 503; o sistema pede para tentar depois ou preencher à mão.
- **E4 — Mais de 20 consultas por minuto**: 429.

---

### UC26 — Editar startup

| | |
|---|---|
| **Atores** | Consultor **{requer startups.criar_editar}** |
| **Pré-condições** | Startup da mesma consultoria; assinatura vigente. |
| **Rotas** | `GET /startups/{id}`, `PUT /startups/{id}` |
| **Ponto de extensão** | sincronizar com a Receita (UC25) |
| **Requisitos** | RF-29, RF-31 |

**Fluxo principal**
1. O consultor abre os detalhes da startup e escolhe "Editar".
2. O consultor altera os campos (os mesmos do UC24).
3. O consultor pode clicar em "Sincronizar com a Receita" (**UC25**); o front preenche os campos e pede confirmação.
4. O consultor salva; o sistema confere `StartupPolicy::update` e grava.

**Exceções**
- **E1 — Sem permissão**: o botão "Editar" não aparece e a API responde 403.

---

### UC27 — Excluir startup

| | |
|---|---|
| **Atores** | Consultor **{requer startups.excluir}** |
| **Pós-condições** | Startup com exclusão lógica; acesso ao portal e tokens da startup apagados; vaga da cota liberada. A exclusão física ocorre depois de 30 dias (UC66). |
| **Rotas** | `DELETE /startups/{id}` |
| **Requisitos** | RF-32 |

**Fluxo principal**
1. O consultor pede a exclusão e confirma no modal.
2. O sistema confere `StartupPolicy::delete`.
3. O sistema trava o registro, apaga a credencial do portal e os tokens dela e marca `deleted_at`.

---

### UC28 — Configurar acesso da startup ao portal

| | |
|---|---|
| **Atores** | Consultor **{requer startups.criar_editar}** |
| **Pós-condições** | Credencial criada ou atualizada em `startup_portal_acessos`. |
| **Rotas** | `POST`, `PUT` ou `PATCH /startups/{startup}/portal-acesso` |
| **Requisitos** | RF-34 |

**Fluxo principal**
1. Nos detalhes da startup, o consultor abre "Acesso ao portal".
2. O consultor define o login (3 a 60 caracteres: letras, números, ponto, hífen ou sublinhado; sem "@"), a senha e se o acesso está ativo.
3. O sistema normaliza o login, confere se é único e grava a senha como hash.

**Fluxos alternativos**
- **A1 — Desativar o acesso**: a startup deixa de conseguir entrar (UC53, E2).

**Exceções**
- **E1 (passo 3) — Login já usado**: recusa.

---

## 3.3 Kanban de processos

### UC29 — Visualizar quadro Kanban da startup

| | |
|---|---|
| **Atores** | Consultor |
| **Pré-condições** | Startup ativa. |
| **Pós-condições** | Quadro exibido; criado na primeira vez, se necessário. |
| **Rotas** | `GET /kanban?startup_id=` |
| **Requisitos** | RF-49 |

**Fluxo principal**
1. O consultor abre `kanban.html`.
2. O sistema busca o quadro da consultoria; se não existir, cria "Pipeline de Editais" com as colunas Backlog, A fazer, Em elaboração, Bloqueado, Pronto para Submissão e Submetido.
3. O sistema devolve as colunas com os cards da startup ativa, em ordem, com anexos e edital.

---

### UC30 — Criar card

| | |
|---|---|
| **Atores** | Consultor **{requer kanban.gerenciar}** |
| **Rotas** | `POST /kanban/cards` |
| **Requisitos** | RF-50 |

**Fluxo principal**
1. O consultor clica em "Novo card" numa coluna.
2. O consultor informa título, descrição e, se quiser, o edital.
3. O sistema grava o card na coluna escolhida (ou na primeira), depois do último card, ligado à startup ativa.

---

### UC31 — Mover card

| | |
|---|---|
| **Atores** | Consultor **{requer kanban.gerenciar}** |
| **Rotas** | `PATCH /kanban/cards/{id}/mover` |
| **Requisitos** | RF-50 |

**Fluxo principal**
1. O consultor arrasta o card para outra posição ou coluna.
2. O front envia a coluna de destino e as posições dos vizinhos.
3. O `CardMovementService` calcula a nova posição como o ponto médio entre os vizinhos e grava.

**Fluxos alternativos**
- **A1 — Card movido para uma coluna de elaboração ou proposta**: o sistema dispara o evento `CardMovedToProposal`, que hoje não tem efeito.

---

### UC32 — Editar card, prazo e anexos

| | |
|---|---|
| **Atores** | Consultor **{requer kanban.gerenciar}** |
| **Rotas** | `POST /kanban/cards/{id}/dados-anexos` (multipart) |
| **Requisitos** | RF-50, RF-51 |

**Fluxo principal**
1. O consultor abre o card.
2. O consultor altera título, descrição e prazo (gravado em `metadata`) e, se quiser, escolhe um arquivo.
3. O sistema confere se o arquivo cabe no limite por arquivo do plano e no espaço restante da consultoria.
4. O sistema grava o arquivo em `kanban_anexos/` no disco privado e cria o registro em `kanban_anexos`, tudo numa transação.

**Exceções**
- **E1 (passo 3) — Arquivo maior que o limite**: 422 `LIMITE_TAMANHO_ARQUIVO_EXCEDIDO`. O mesmo código é devolvido quando o arquivo passa do limite do próprio PHP.
- **E2 (passo 3) — Espaço do plano esgotado**: 422 `LIMITE_ARMAZENAMENTO_ATINGIDO`, com o consumo atual.
- **E3 (passo 4) — Falha ao gravar no disco**: a transação é desfeita.

---

### UC33 — Excluir card

| | |
|---|---|
| **Atores** | Consultor **{requer kanban.gerenciar}** |
| **Rotas** | `DELETE /kanban/cards/{id}` |
| **Requisitos** | RF-50 |

**Fluxo principal**
1. O consultor exclui o card e confirma.
2. O sistema apaga o card e os registros de anexo e coloca os arquivos físicos na fila `kanban_exclusoes_pendentes`.
3. A limpeza horária (UC70) apaga os arquivos do disco.

---

### UC34 — Gerenciar arquivos da startup

| | |
|---|---|
| **Atores** | Consultor (excluir **{requer kanban.gerenciar}**) |
| **Rotas** | `GET /startups/{startup}/arquivos`, `GET /kanban/anexos/{id}`, `DELETE /kanban/anexos/{id}`, `GET /assinatura/consumo` |
| **Requisitos** | RF-51 |

**Fluxo principal**
1. Nos detalhes da startup, o consultor abre "Arquivos".
2. O sistema lista todos os anexos dos cards da startup, com nome, tamanho, card e data, e o consumo de armazenamento da consultoria.
3. O consultor baixa um arquivo; o sistema confere se é da mesma consultoria e devolve o arquivo.

**Fluxos alternativos**
- **A1 — Excluir arquivo**: o sistema confere a permissão, apaga o registro, agenda a exclusão física e devolve o consumo atualizado.

---

## 3.4 Minutas de proposta

### UC35 — Gerar minuta com IA

| | |
|---|---|
| **Atores** | Consultor **{requer minutas.gerenciar}**; Provedores de IA |
| **Pré-condições** | Assinatura vigente (RG-03); startup ativa; edital escolhido (normalmente por um card do Kanban); crédito de minutas por IA no mês. |
| **Pós-condições** | Minuta gravada com a próxima `versao` daquela startup e edital, `origem = ia`, `modelo_ia_usado` e `autor_nome`. Um crédito do mês consumido. |
| **Rotas** | `GET /minutas/consumo`, `POST /minutas/gerar` |
| **Requisitos** | RF-15, RF-52 |

**Fluxo principal**
1. O consultor abre `minutas.html`; o sistema mostra o consumo do mês (usadas, limite, disponíveis).
2. O consultor escolhe um processo do Kanban da startup ativa (card ligado a um edital).
3. O consultor escreve a ideia do projeto (mínimo de 15 caracteres) e pede a geração.
4. O sistema confere a permissão, que a startup e o card são da consultoria e que o card é do mesmo edital.
5. O sistema confere o crédito do mês.
6. O sistema monta o contexto com dados da startup (inclusive o pitch), do edital e a ideia.
7. O sistema chama o Gemini, com uma chave sorteada entre as configuradas.
8. O sistema grava a minuta e a mostra na etapa de revisão (continua no UC37 ou UC38).

**Fluxos alternativos e de exceção**
- **A1 (passo 7) — Gemini falhou**: tenta o DeepSeek; se falhar, o Groq; se falhar, gera o texto pelo motor determinístico local. A minuta é gravada de qualquer jeito, com o nome do motor usado.
- **E1 (passo 4) — Sem permissão**: 403.
- **E2 (passo 5) — Crédito esgotado**: recusa com `LIMITE_MINUTAS_ATINGIDO` e os números do consumo; o front sugere upgrade.
- **E3 (passo 3) — Ideia com menos de 15 caracteres**: erro de validação.

---

### UC36 — Consultar minutas e versões

| | |
|---|---|
| **Atores** | Consultor |
| **Pré-condições** | Assinatura vigente. |
| **Rotas** | `GET /minutas` (filtros `startup_id`, `edital_id`, `kanban_card_id`), `GET /minutas/{id}` |
| **Pontos de extensão** | editar (UC37); exportar (UC38); excluir (UC39) |
| **Requisitos** | RF-56 |

**Fluxo principal**
1. O consultor abre a lista de minutas da startup ativa.
2. O sistema lista as minutas da consultoria com título, edital, versão, origem, modelo, autor e data.
3. O consultor abre uma minuta.
4. O sistema mostra o texto e a lista de versões daquela proposta.

---

### UC37 — Editar minuta e salvar nova versão

| | |
|---|---|
| **Atores** | Consultor **{requer minutas.gerenciar}** |
| **Estende** | UC36 |
| **Pós-condições** | Nova linha em `minutas` com `versao` seguinte, `origem = manual` e `parent_minuta_id` apontando para a versão aberta. A versão aberta não muda. Nenhum crédito consumido. |
| **Rotas** | `PUT /minutas/{id}` |
| **Requisitos** | RF-53, RF-54 |

**Fluxo principal**
1. O consultor edita o texto no editor.
2. O consultor salva.
3. O sistema calcula o próximo número de versão (contando também as excluídas) e grava a nova versão.
4. O sistema devolve a mensagem "atualizada para a versão vN" e a nova versão aparece na lista.

**Fluxos alternativos**
- **A1 — Copiar o texto**: o botão "Copiar" põe o texto na área de transferência.
- **A2 — Sair sem salvar com alterações**: o front pede confirmação de descarte.

---

### UC38 — Exportar minuta (DOCX ou PDF)

| | |
|---|---|
| **Atores** | Consultor |
| **Estende** | UC36 |
| **Rotas** | `GET /minutas/{id}/exportar-docx`, `GET /minutas/{id}/exportar-pdf` |
| **Requisitos** | RF-55 |

**Fluxo principal**
1. O consultor escolhe "Baixar DOCX" ou "Baixar PDF" para a versão aberta.
2. No DOCX, o `DocumentExportService` monta o documento OpenXML num `ZipArchive`, com título, startup, edital e as seções.
3. No PDF, o sistema gera o HTML da minuta e o Dompdf converte em A4.
4. O navegador baixa o arquivo `Minuta_{id}_v{versao}`.

---

### UC39 — Excluir versão de minuta

| | |
|---|---|
| **Atores** | Consultor **{requer minutas.gerenciar}** |
| **Estende** | UC36 |
| **Pós-condições** | Versão com exclusão lógica. Continua contando no consumo do mês e o número dela não é reaproveitado. |
| **Rotas** | `DELETE /minutas/{id}` |
| **Requisitos** | RF-56 |

**Fluxo principal**
1. O consultor pede a exclusão de uma versão e confirma.
2. O sistema confere permissão e consultoria e marca `deleted_at`.

---

## 3.5 Gestão da equipe

> Todos os casos de uso desta seção exigem ser o titular ou ter **{equipe.gerenciar}** (`EquipePolicy`). Ninguém age sobre si mesmo nem sobre o titular. Quem não é titular não age sobre outro membro que tenha `equipe.gerenciar`.

### UC40 — Consultar equipe e cota de membros

| | |
|---|---|
| **Atores** | Consultor **{requer equipe.gerenciar}** |
| **Rotas** | `GET /equipe` |
| **Pontos de extensão** | alterar permissões (UC42); ativar ou inativar (UC43); reenviar convite (UC44); remover (UC45) |
| **Requisitos** | RF-15, RF-27 |

**Fluxo principal**
1. O consultor abre `equipe.html`.
2. O sistema lista os membros com nome, e-mail, status (pendente, ativo, inativo), permissões, quem convidou e validade do convite.
3. O sistema mostra a cota: assentos usados, limite do plano, restantes ou "ilimitado", e o catálogo de permissões que o consultor pode delegar.

---

### UC41 — Convidar consultor

| | |
|---|---|
| **Atores** | Consultor **{requer equipe.gerenciar}**; Servidor SMTP |
| **Pré-condições** | Cota de membros disponível; e-mail não cadastrado. |
| **Pós-condições** | Usuário criado com `status = pendente`, `perfil_acesso = consultor_padrao`, permissões escolhidas, token do link e PIN (cifrado) válidos por 48 horas. |
| **Rotas** | `POST /equipe` |
| **Requisitos** | RF-15, RF-25, RF-26 |

**Fluxo principal**
1. O consultor abre `convidar-usuario.html` e informa nome e e-mail.
2. O consultor escolhe as permissões (ou um pacote pronto) em `permissoes-usuario.html`.
3. O sistema confere as regras de delegação (`EquipePolicy::assignPermissions`).
4. O sistema trava a linha da agência, confere a cota (`validarLimiteEquipe`) e cria o membro.
5. O sistema envia por e-mail o link de ativação, **sem o PIN**.
6. O sistema mostra o PIN de 6 dígitos e o link na tela, para o consultor repassar o PIN por outro canal.

**Exceções**
- **E1 (passo 3) — Tentou conceder `assinatura.gerenciar`, ou, sem ser titular, `equipe.gerenciar` ou uma permissão que ele não tem**: 403.
- **E2 (passo 4) — Cota de membros atingida**: 403 com os números da cota.
- **E3 (passo 5) — Falha no e-mail**: o convite continua válido; a tela avisa e mostra o link para copiar.

---

### UC42 — Alterar permissões de membro

| | |
|---|---|
| **Atores** | Consultor **{requer equipe.gerenciar}** |
| **Estende** | UC40 |
| **Rotas** | `PUT /equipe/{id}/permissoes` |
| **Requisitos** | RF-26, RF-27 |

**Fluxo principal**
1. O consultor escolhe um membro e abre as permissões.
2. O consultor marca ou desmarca as permissões delegáveis: `startups.criar_editar`, `startups.excluir`, `kanban.gerenciar`, `minutas.gerenciar` e, só para o titular, `equipe.gerenciar`.
3. O sistema confere `manageMember` e `assignPermissions` e grava.

---

### UC43 — Ativar ou inativar membro

| | |
|---|---|
| **Atores** | Consultor **{requer equipe.gerenciar}** |
| **Estende** | UC40 |
| **Rotas** | `PATCH /equipe/{id}/status` |
| **Requisitos** | RF-27 |

**Fluxo principal**
1. O consultor escolhe "Inativar" num membro ativo.
2. O sistema muda o status para `inativo` e revoga todos os tokens dele.

**Fluxos alternativos e de exceção**
- **A1 — Reativar membro inativo**: o sistema confere a cota (o membro volta a ocupar um assento) e muda para `ativo`.
- **E1 — Membro com convite pendente**: não pode ser ativado nem inativado por aqui; o caminho é reenviar ou remover.
- **E2 (A1) — Cota atingida**: 403.

---

### UC44 — Reenviar convite

| | |
|---|---|
| **Atores** | Consultor **{requer equipe.gerenciar}**; Servidor SMTP |
| **Estende** | UC40 [convite pendente] |
| **Rotas** | `POST /equipe/{id}/reenviar-convite` |
| **Requisitos** | RF-25 |

**Fluxo principal**
1. O consultor escolhe "Reenviar convite" num membro pendente.
2. O sistema gera novo PIN, renova a validade para 48 horas e zera as tentativas.
3. O sistema reenvia o link por e-mail e mostra o novo PIN na tela.

**Exceções**
- **E1 — Membro já ativou a conta**: recusa.

---

### UC45 — Remover membro

| | |
|---|---|
| **Atores** | Consultor **{requer equipe.gerenciar}** |
| **Estende** | UC40 |
| **Pós-condições** | Usuário excluído, tokens revogados e pedidos de recuperação de senha apagados. Minutas que ele escreveu ficam com `user_id` nulo e mantêm `autor_nome`. |
| **Rotas** | `DELETE /equipe/{id}` |
| **Requisitos** | RF-27 |

**Fluxo principal**
1. O consultor escolhe "Remover" e confirma.
2. O sistema confere `manageMember`, revoga os tokens, apaga os pedidos de recuperação de senha e exclui o usuário.

---

# 4. Ator: Consultor Titular

> Casos de uso exclusivos do titular (`User::isOwner()`). Um consultor que não é titular recebe 403 em todos eles.

### UC46 — Visualizar assinatura e consumo de cotas

| | |
|---|---|
| **Atores** | Consultor Titular |
| **Rotas** | `GET /assinatura/atual`, `GET /assinatura/consumo` |
| **Pontos de extensão** | renovar (UC47); alterar forma de pagamento (UC48); cancelar downgrade (UC51) |
| **Requisitos** | RF-18 |

**Fluxo principal**
1. O titular abre `assinatura.html`.
2. O sistema mostra o plano, o preço, a forma de pagamento (PIX ou cartão), o status, a data de vencimento e os dias restantes.
3. O sistema mostra o consumo: startups, membros, minutas por IA no mês e armazenamento (usado e limite).
4. O sistema indica se a renovação já está liberada, se há upgrade aguardando pagamento e se há downgrade agendado.

---

### UC47 — Renovar assinatura

| | |
|---|---|
| **Atores** | Consultor Titular; Gateway AbacatePay |
| **Estende** | UC46 [faltam 5 dias ou menos, ou assinatura vencida] |
| **Pós-condições** | Cobrança gerada. Quando o webhook confirmar, o vencimento passa a ser o vencimento atual + 30 dias (ou hoje + 30, se já venceu). |
| **Rotas** | `POST /assinatura/renovar` |
| **Requisitos** | RF-19 |

**Fluxo principal**
1. O titular clica em "Renovar".
2. O sistema confere que faltam 5 dias ou menos.
3. O sistema gera a cobrança na forma de pagamento atual e devolve o link.
4. O titular paga; a confirmação chega pelo **UC71**.

**Fluxos alternativos e de exceção**
- **A1 (passo 3) — Já existe cobrança aberta, dentro dos 60 minutos e com a mesma forma de pagamento**: o sistema reaproveita o link, sem criar outra (idempotência).
- **A2 (passo 1) — Renovar com outra forma de pagamento**: o titular escolhe PIX ou cartão e o sistema gera a cobrança na forma escolhida.
- **E1 (passo 2) — Faltam mais de 5 dias**: 422 com os dias restantes.

---

### UC48 — Alterar forma de pagamento

| | |
|---|---|
| **Atores** | Consultor Titular; Gateway AbacatePay |
| **Estende** | UC46 |
| **Rotas** | `POST /assinatura/atualizar-forma-pagamento` |
| **Requisitos** | RF-20 |

**Fluxo principal**
1. O titular escolhe PIX ou cartão.
2. Com a assinatura ativa, o sistema só grava a nova forma, que vale para a próxima cobrança.

**Fluxos alternativos**
- **A1 (passo 2) — Assinatura não está ativa**: o sistema já gera uma cobrança com a nova forma e devolve o link do checkout.

---

### UC49 — Simular troca de plano

| | |
|---|---|
| **Atores** | Consultor Titular |
| **Pós-condições** | Nada é gravado. |
| **Rotas** | `GET /assinatura/simular-troca?plano_id=` |
| **Requisitos** | RF-21 |

**Fluxo principal**
1. O titular escolhe um plano diferente do atual em `selecionar-plano.html`.
2. O sistema classifica a troca:
   - **upgrade**: plano mais caro, com assinatura ativa;
   - **downgrade**: plano mais barato, com assinatura ativa;
   - **troca imediata**: assinatura não ativa.
3. No upgrade, o sistema calcula o crédito dos dias restantes (preço atual × dias ÷ 30) e o converte em dias extras do plano novo.
4. No downgrade, o sistema verifica se as startups e os membros atuais cabem no plano novo e lista os impedimentos.
5. O sistema devolve tipo, dias restantes, crédito, dias extras, duração do novo ciclo, valor a pagar e se a troca é permitida.

**Exceções**
- **E1 (passo 1) — Plano igual ao atual**: 422.

---

### UC50 — Trocar plano (upgrade ou downgrade)

| | |
|---|---|
| **Atores** | Consultor Titular; Gateway AbacatePay |
| **Inclui** | UC49 |
| **Rotas** | `POST /assinatura/trocar-plano` |
| **Requisitos** | RF-22, RF-23 |

**Fluxo principal (upgrade)**
1. O titular confirma o upgrade, escolhendo a forma de pagamento.
2. O sistema refaz a simulação (**UC49**) e confere se o tipo é o mesmo que o titular viu.
3. O sistema gera a cobrança do plano novo, marcada como troca, e grava `plano_upgrade_pendente_id`, `upgrade_transacao_id`, `upgrade_dias_extras` e `upgrade_forma_pagamento`.
4. O titular paga. Quando o webhook confirmar (UC71), o plano muda e o vencimento passa a ser hoje + 30 + dias extras. Até lá, o plano atual continua valendo.

**Fluxos alternativos e de exceção**
- **A1 (passo 2) — Downgrade**: se houver impedimento, recusa com `DOWNGRADE_EXCEDE_COTA_PLANO` e a lista do que precisa ser excluído. Se não houver, grava `plano_agendado_id`, que será aplicado no vencimento (UC67), e não gera cobrança.
- **A2 (passo 2) — Troca imediata (conta não ativa)**: gera a cobrança do plano escolhido.
- **E1 (passo 2) — O tipo mudou desde a simulação**: 409; o titular precisa simular de novo.
- **E2 (passo 3) — Gateway não identificou a cobrança**: 502.
- **A3 (A1) — Já há upgrade aguardando pagamento**: o upgrade pendente é descartado e o downgrade é agendado.

---

### UC51 — Cancelar downgrade agendado

| | |
|---|---|
| **Atores** | Consultor Titular |
| **Estende** | UC46 [há downgrade agendado] |
| **Rotas** | `DELETE /assinatura/downgrade-agendado` |
| **Requisitos** | RF-23 |

**Fluxo principal**
1. O titular clica em "Cancelar downgrade".
2. O sistema limpa `plano_agendado_id`; o plano atual continua no próximo ciclo.

---

### UC52 — Cancelar conta (exclusão LGPD)

| | |
|---|---|
| **Atores** | Consultor Titular |
| **Pré-condições** | Ser o titular. |
| **Pós-condições** | Consultoria e todos os dados dela apagados fisicamente; todos os tokens revogados; e-mails e CNPJs liberados; aceites dos termos mantidos com início da contagem de retenção (padrão de 5 anos). |
| **Rotas** | `DELETE` ou `POST /conta/cancelar` |
| **Requisitos** | RF-12, RNF-09 |

**Fluxo principal**
1. O titular abre "Cancelar conta" em `perfil.html`.
2. O sistema mostra um modal próprio (não um `confirm` do navegador) explicando que a exclusão é irreversível.
3. O titular digita a senha atual e marca a ciência da exclusão pela LGPD.
4. O sistema confere a senha no servidor.
5. Numa transação, o sistema revoga os tokens de todos os membros e apaga, nesta ordem: minutas, alertas, favoritos, Kanban (cards, colunas, quadros e arquivos), startups, pedidos de recuperação de senha, usuários e a agência.
6. O sistema inicia a contagem de retenção dos aceites dos termos desses usuários.
7. O front limpa a sessão e volta à página inicial.

**Exceções**
- **E1 (passo 1) — Não é o titular**: 403.
- **E2 (passo 3) — Ciência não marcada**: erro de validação.
- **E3 (passo 4) — Senha incorreta**: recusa e não apaga nada.
- **E4 (passo 5) — Erro no meio**: a transação é desfeita por inteiro.

---

# 5. Ator: Startup

### UC53 — Entrar no portal da startup

| | |
|---|---|
| **Atores** | Startup |
| **Pré-condições** | Credencial configurada pelo UC28 e ativa. |
| **Pós-condições** | Token com a habilidade `portal-startup` emitido; `ultimo_acesso_em` atualizado. |
| **Rotas** | `POST /auth/login` |
| **Requisitos** | RF-05, RF-35 |

**Fluxo principal**
1. A startup abre `login.html` e informa o login (sem "@") e a senha.
2. O sistema vê que o identificador não é e-mail e usa o `StartupPortalService::autenticar`.
3. O sistema normaliza o login, confere o formato, trava a credencial e confere a senha.
4. O sistema confere se o acesso está ativo, emite o token e devolve os dados da startup e da consultoria.
5. O front abre `portal-startup.html`.

**Exceções**
- **E1 (passo 3) — Login com formato inválido, inexistente ou senha errada**: 401 "Credenciais incorretas", com a mesma mensagem em todos os casos.
- **E2 (passo 4) — Acesso desativado ou startup excluída**: 403 `PORTAL_DESATIVADO`.

---

### UC54 — Acompanhar processos (somente leitura)

| | |
|---|---|
| **Atores** | Startup |
| **Pré-condições** | Sessão aberta pelo UC53. |
| **Rotas** | `GET /portal/acompanhamento` |
| **Requisitos** | RF-35, RNF-04 |

**Fluxo principal**
1. O portal pede o acompanhamento.
2. O middleware `IsolarPortalStartup` confere que o token é do portal e tem a habilidade `portal-startup`.
3. O sistema devolve o nome da consultoria, os dados da startup, o total de processos, a contagem por etapa e a lista de processos (cards do Kanban da startup) com a etapa de cada um.
4. O portal mostra tudo sem botões de edição.

**Exceções**
- **E1 (passo 2) — Token do portal tentando outra rota da API**: 403.
- **E2 (passo 2) — Acesso desativado depois do login**: 403 `PORTAL_DESATIVADO`.

---

### UC55 — Sair do portal

| | |
|---|---|
| **Atores** | Startup |
| **Rotas** | `POST /auth/logout` |
| **Requisitos** | RF-11 |

**Fluxo principal**
1. A startup clica em "Sair".
2. O middleware deixa passar só a rota de logout; o sistema apaga o token.
3. O front limpa a sessão e volta ao login.

---

# 6. Ator: Administrador Global

> Todas as rotas exigem `perfil_acesso = admin_global` (`EnsureAdminGlobal`). Qualquer outro usuário recebe 403.

### UC56 — Visualizar dashboard de métricas

| | |
|---|---|
| **Atores** | Administrador Global |
| **Rotas** | `GET /admin/dashboard` |
| **Requisitos** | RF-57, RF-58 |

**Fluxo principal**
1. Depois do login, o admin vai para `admin-dashboard.html`.
2. O sistema calcula e mostra:
   - usuários: total, ativos, inativos e pendentes;
   - consultorias: total, ativas, suspensas, pendentes e canceladas;
   - por plano: preço, número de consultorias e faturamento estimado;
   - financeiro: receita mensal estimada (MRR) e divisão PIX/cartão;
   - editais: total, abertos, por fonte e por região.

---

### UC57 — Listar consultorias

| | |
|---|---|
| **Atores** | Administrador Global |
| **Rotas** | `GET /admin/agencias` |
| **Pontos de extensão** | alterar status (UC58); ajustar plano (UC59); excluir (UC60) |
| **Requisitos** | RF-59 |

**Fluxo principal**
1. O admin abre a aba de consultorias.
2. O sistema lista, paginado, cada consultoria com titular, plano, status, bloqueio e vencimento.
3. O admin pode filtrar por texto, status e plano.

---

### UC58 — Suspender ou reativar consultoria

| | |
|---|---|
| **Atores** | Administrador Global |
| **Estende** | UC57 |
| **Rotas** | `PATCH /admin/agencias/{id}/status` |
| **Requisitos** | RF-59 |

**Fluxo principal (suspender)**
1. O admin escolhe "Suspender" e informa o motivo.
2. O sistema muda o status para `suspenso`, liga o bloqueio administrativo, grava motivo, data e autor e revoga os tokens de todos os usuários da consultoria.

**Fluxos alternativos**
- **A1 — Reativar**: o sistema muda para `ativo`, desliga o bloqueio e, se a assinatura estiver vencida, dá mais 30 dias.
- **A2 — Mudar para `cancelado` ou `pendente`**: só altera o status.
- **E1 — Status inválido**: recusa.

---

### UC59 — Ajustar plano da consultoria

| | |
|---|---|
| **Atores** | Administrador Global |
| **Estende** | UC57 |
| **Rotas** | `POST /admin/agencias/{id}/ajustar-plano` |
| **Requisitos** | RF-59 |

**Fluxo principal**
1. O admin abre o modal "Ajustar plano", escolhe o plano e, se quiser, os dias extras.
2. O sistema troca o plano e deixa a assinatura `ativo`, sem cobrança.
3. Se houver dias extras, soma-os ao vencimento atual (ou a hoje, se já venceu). Se não houver e a assinatura estiver vencida, dá 30 dias.

---

### UC60 — Excluir consultoria

| | |
|---|---|
| **Atores** | Administrador Global |
| **Estende** | UC57 |
| **Pós-condições** | Consultoria, startups (exclusão física), cards, minutas, usuários e tokens apagados numa transação. |
| **Rotas** | `DELETE /admin/agencias/{id}` |
| **Requisitos** | RF-59 |

**Fluxo principal**
1. O admin escolhe "Excluir" e confirma no modal.
2. Numa transação, o sistema apaga cards e minutas de cada startup e a startup em definitivo, revoga tokens e apaga os usuários, e por fim apaga a agência (o banco completa a cascata).

---

### UC61 — Monitorar radares

| | |
|---|---|
| **Atores** | Administrador Global; Portais de Fomento |
| **Rotas** | `GET /admin/radares/status` |
| **Requisitos** | RF-60 |

**Fluxo principal**
1. O admin abre a aba de radares.
2. Para cada uma das 9 fontes, o sistema mostra órgão, região, URL do portal, método de extração, total de editais, editais abertos e data da última sincronização.
3. O sistema testa a conexão com cada portal e mostra a situação do servidor, o código HTTP e a latência.

**Fluxos alternativos**
- **A1 — Forçar atualização**: o sistema refaz o teste de conexão em vez de usar o resultado guardado.

---

### UC62 — Visualizar detalhes do radar

| | |
|---|---|
| **Atores** | Administrador Global; Portais de Fomento |
| **Rotas** | `GET /admin/radares/{fonte}/detalhes` |
| **Requisitos** | RF-60 |

**Fluxo principal**
1. O admin clica em "Ver detalhes" num radar.
2. O sistema mostra os mesmos dados do monitoramento, a contagem de editais fechados e os últimos editais capturados daquela fonte.

---

### UC63 — Sincronizar radar manualmente

| | |
|---|---|
| **Atores** | Administrador Global |
| **Inclui** | UC64 |
| **Rotas** | `POST /admin/radares/{fonte}/sincronizar` |
| **Requisitos** | RF-44 |

**Fluxo principal**
1. O admin clica em "Sincronizar agora" numa fonte (ou em todas).
2. O sistema executa `editais:sync --fonte=X` na hora (**UC64**).
3. O sistema limpa o resultado guardado do monitoramento e devolve se deu certo, a duração em segundos, o total de editais no banco e a saída do comando.

**Fluxos alternativos**
- **A1 — FAPDF ou FAPEG**: também roda o comando próprio da fonte, que garante o catálogo estruturado.

---

# 7. Atores sistêmicos

### UC64 — Capturar e gravar editais da fonte

| | |
|---|---|
| **Atores** | Portais de Fomento (secundário). Incluído por UC63 e UC65. |
| **Pós-condições** | Editais da fonte criados ou atualizados sem duplicar; cache do catálogo invalidado. |
| **Requisitos** | RF-36, RF-37, RF-38 |

**Fluxo principal** (detalhado no diagrama AT04)
1. O sistema inicia o spider Roach PHP da fonte.
2. O spider lê a lista de editais e a página de detalhe de cada um.
3. Para cada edital, extrai título, link, datas, orçamento, objetivo, público, documentos exigidos e região.
4. O `SalvarNoBancoProcessor` limpa o texto, normaliza o status (`active` ou `closed`) e grava com `updateOrCreate` pela chave `external_id`.
5. O model completa o objetivo, se estiver vazio, e invalida a versão do cache do catálogo.

**Fluxos alternativos e de exceção**
- **A1 (passo 2) — FINEP**: tenta a consulta direta; se não houver dados, renderiza a página com Browsershot.
- **A2 (passo 3) — FAPDF, FAPEG e FAPEMAT**: também gravam o catálogo estruturado fixo no código do spider.
- **E1 (passo 2) — Portal fora do ar ou HTML diferente do esperado**: o erro da fonte é registrado no log; as outras fontes não são afetadas.

---

### UC65 — Sincronizar radares de editais

| | |
|---|---|
| **Atores** | Agendador (Cron) |
| **Inclui** | UC64 |
| **Requisitos** | RF-36 |

**Fluxo principal**
1. Entre 03:30 e 05:30, a cada 15 minutos, o agendador dispara `editais:sync --fonte=X` para uma fonte: FINEP, FAPESP, FAPESC, FAPEMIG, FAPERJ, FAPERGS, FAPEMAT, FAPEG e FAPDF, nessa ordem.
2. O sistema executa o **UC64** e registra a saída em `storage/logs/cron_editais.log`.

**Fluxos alternativos**
- **A1 (passo 1) — A execução anterior da mesma fonte ainda não terminou**: pula (`withoutOverlapping`).

---

### UC66 — Processar ciclo de assinaturas

| | |
|---|---|
| **Atores** | Agendador (Cron); Servidor SMTP |
| **Requisitos** | RF-24, RF-32 |

**Fluxo principal** (detalhado no diagrama AT03)
1. Às 03:00, o agendador dispara `assinaturas:processar-ciclo`.
2. **Aviso preventivo**: para cada consultoria ativa que vence em até 5 dias e ainda não foi avisada, envia e-mail ao titular e marca o aviso.
3. **Nunca pagou**: apaga em cascata as consultorias pendentes, sem vencimento, criadas há 3 dias ou mais.
4. **Vencidas**: para cada consultoria com vencimento no passado:
   - mais de 30 dias: apaga em cascata;
   - mais de 2 dias: muda para `suspenso`;
   - até 2 dias (carência): se ainda não avisou, envia o e-mail de carência e marca o aviso.
5. **Limpeza LGPD**: apaga fisicamente as startups com exclusão lógica há mais de 30 dias.
6. Registra os totais de cada etapa.

---

### UC67 — Aplicar downgrades agendados

| | |
|---|---|
| **Atores** | Agendador (Cron) |
| **Requisitos** | RF-23 |

**Fluxo principal**
1. Às 02:55, o agendador dispara `assinaturas:processar-downgrades`.
2. Para cada consultoria com downgrade agendado e assinatura vencida, o sistema confere se o uso cabe no plano agendado.
3. Se cabe, troca o plano; se não cabe, registra um aviso no log e mantém o plano atual.
4. Em ambos os casos, limpa `plano_agendado_id`.

---

### UC68 — Limpar verificações de e-mail vencidas

| | |
|---|---|
| **Atores** | Agendador (Cron) |
| **Requisitos** | RF-62 |

**Fluxo principal**
1. Às 03:10, o agendador dispara `auth:limpar-verificacoes-email`.
2. O sistema apaga os registros de `email_verificacoes_cadastro` consumidos ou vencidos há mais de 24 horas.

---

### UC69 — Expurgar aceites de termos vencidos

| | |
|---|---|
| **Atores** | Agendador (Cron) |
| **Requisitos** | RF-62, RNF-09 |

**Fluxo principal**
1. Às 03:25, o agendador dispara `termos:expurgar-aceites-vencidos`.
2. O sistema apaga, em lotes, os aceites com `retencao_ate` no passado e sem `preservacao_excepcional`.

**Fluxos alternativos**
- **A1 — Opção `--dry-run`**: só conta quantos seriam apagados.

---

### UC70 — Limpar arquivos pendentes do Kanban

| | |
|---|---|
| **Atores** | Agendador (Cron) |
| **Requisitos** | RF-51, RF-62 |

**Fluxo principal**
1. De hora em hora, o agendador chama `ArmazenamentoKanbanService::limparPendencias`.
2. Para cada linha de `kanban_exclusoes_pendentes`, o sistema apaga o arquivo do disco e, se conseguir, apaga a linha.

**Fluxos alternativos**
- **A1 (passo 2) — Outro anexo ainda usa o mesmo arquivo**: não apaga o arquivo, só a linha da fila.

**Exceções**
- **E1 (passo 2) — Falha ao apagar o arquivo**: a linha fica para a próxima execução.

---

### UC71 — Processar confirmação de pagamento

| | |
|---|---|
| **Atores** | Gateway AbacatePay |
| **Rotas** | `POST /webhook/abacatepay?webhookSecret=...` |
| **Requisitos** | RF-17 |

**Fluxo principal**
1. O AbacatePay chama o webhook com o evento do pagamento.
2. O sistema compara o segredo recebido com o configurado (`hash_equals`).
3. O `AbacatePayAdapter` extrai o identificador externo, o id da transação e o status traduzido.
4. O sistema localiza a agência pelo identificador externo.
5. Pagamento aprovado da cobrança principal: status `ativo`; vencimento = vencimento atual + 30 dias (ou hoje + 30, se já venceu); avisos de vencimento zerados.

**Fluxos alternativos e de exceção**
- **A1 (passo 5) — Pagamento aprovado da cobrança de upgrade**: aplica o plano do upgrade e a forma de pagamento dele; vencimento = hoje + 30 + dias extras; limpa os dados do upgrade.
- **A2 (passo 5) — Upgrade cancelado ou expirado**: descarta o upgrade pendente e mantém o plano atual.
- **A3 (passo 5) — Cobrança principal cancelada ou estornada**: muda para `suspenso` (se não há upgrade pendente).
- **A4 (passo 5) — Evento de uma cobrança antiga** (id diferente do atual): ignora.
- **E1 (passo 2) — Segredo ausente ou errado**: 401 e registro no log.
- **E2 (passo 3) — Sem identificador externo**: ignora e registra no log.

---

# 8. Fora de Escopo MVP

Casos de uso que estavam na versão 007 (ou foram planejados) e **não existem no código atual**. Ficam registrados para as próximas fases.

| Caso de uso (007 ou planejado) | Situação no código atual |
|---|---|
| Inserir e editar dados fiscais da consultoria (parte do antigo UC-08) | A tabela `agencias` só tem o nome. Não há CNPJ, endereço nem dados fiscais da consultoria. |
| Enviar e trocar o logotipo da consultoria (parte do antigo UC-08) | Não há campo nem upload de logotipo. |
| Aplicar a identidade visual da consultoria no portal da startup (antigo UC-41) | O portal mostra só o nome da consultoria. |
| Visualizar histórico de minutas pelo portal da startup (antigo UC-25 para a Startup) | O portal mostra só os processos do Kanban. |
| Recuperar senha pelo portal da startup | Não existe. A senha é redefinida pelo consultor no UC28. |
| Titular define ou redefine a senha de membros (antigos UC-36 e UC-37) | Substituído pelo convite com PIN: o membro define a própria senha (UC11). |
| Bloquear a recuperação de senha de contas secundárias | Qualquer consultor pode usar o UC10. |
| Configurar tags de nicho, TRL e faturamento da startup (parte do antigo UC-12) | A startup tem só `nicho_atuacao` (texto único) e `porte`. Não há TRL, faturamento nem tags. |
| Barra de progresso de preenchimento do perfil da startup | Não existe. |
| Visualizar favoritos em página própria (antigo UC-18) | Não há página. Os favoritos aparecem pelo filtro do Radar (UC15). A rota `GET /editais/favoritos` existe, mas o front não usa. |
| Inserir ou revisar o pitch antes de gerar a minuta (antigo UC-20) | Substituído pela ideia do projeto (UC35). O pitch entra no contexto sem passo do usuário. |
| Processar o anexo do edital com IA e gerar o checklist (antigo UC-26) | O job `AnalyzeEditalWithIA` não é disparado por nenhum fluxo. O checklist vem dos spiders e do comando manual `editais:processar-pdfs`, por regex. |
| Calcular a compatibilidade por IA (parte do antigo UC-27) | A compatibilidade é calculada por regras (nicho, porte e orçamento), sem IA. |
| Gerar alertas de compatibilidade e de prazo automaticamente pelo cron (partes dos antigos UC-27 e UC-28) | Os alertas só são gerados quando o front chama `/verificar`. |
| Avisos de prazo 72 horas e 24 horas antes, em vários canais (antigo UC-28) | Os níveis são 15, 7 e 3 dias; o e-mail é enviado sob demanda (UC21). Não há outro canal. |
| Notificações do sistema operacional no navegador ou no celular | O módulo `notificacaoMobile.js` e o `sw.js` existem, mas nenhuma página os carrega. |
| Integrar e enviar alertas pelo WhatsApp (antigo UC-54) | Não existe. |
| Capturar editais da FAPESB (BA) e da FACEPE (PE) (parte do antigo UC-39) | Não há spider para esses estados. Os 9 radares são FINEP, SP, SC, MG, RJ, RS, MT, GO e DF. |
| Indicador de requisições de IA no painel administrativo (parte do antigo UC-40) | O dashboard não mede o uso de IA. |
| Ver detalhes de uma consultoria no painel administrativo | A rota `GET /admin/agencias/{id}` existe, mas o front não usa. |
| Atualizar o Kanban em tempo real para outros membros | Não há WebSockets; cada usuário vê as mudanças ao recarregar. |
| Mostrar a minuta sendo gerada em tempo real (streaming) | A resposta chega inteira. |
| Usar a coluna de elaboração para acionar a geração da minuta | O evento `CardMovedToProposal` é disparado, mas não tem listener. |
