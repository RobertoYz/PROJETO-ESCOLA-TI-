# UC00 — Atores e generalizações

Este diagrama não tem casos de uso. Ele define **quem** aparece nos diagramas seguintes e como os atores se relacionam entre si. Os diagramas UC01 a UC06 usam exatamente estes nomes.

## Código PlantUML

```plantuml
@startuml UC00_Atores
skinparam monochrome true
skinparam shadowing false
skinparam actorStyle stick
skinparam defaultFontName Arial
title Anjo Nexus - Atores e generalizações

actor "Visitante" as Visitante
actor "Usuário Autenticado\n{abstract}" as Autenticado
actor "Consultor" as Consultor
actor "Consultor Titular" as Titular
actor "Administrador Global" as Admin
actor "Startup" as Startup

actor "Agendador (Cron)" as Cron <<sistema>>
actor "Gateway AbacatePay" as Abacate <<sistema>>
actor "Servidor SMTP" as Smtp <<sistema>>
actor "Provedores de IA\n(Gemini, DeepSeek, Groq)" as IA <<sistema>>
actor "BrasilAPI / ReceitaWS" as Receita <<sistema>>
actor "Portais de Fomento\n(FINEP e FAPs)" as Portais <<sistema>>

Consultor -up-|> Autenticado
Admin -up-|> Autenticado
Titular -up-|> Consultor

note right of Consultor
  Executa cada caso de uso conforme as
  permissões recebidas do titular:
  startups.criar_editar, startups.excluir,
  kanban.gerenciar, minutas.gerenciar,
  equipe.gerenciar
end note

note right of Titular
  Usuário cujo id está em agencias.owner_id.
  Tem todas as permissões e é o único que
  gerencia assinatura e cancela a conta.
end note

note bottom of Startup
  Autentica-se pela tabela
  startup_portal_acessos (não é um User).
  Acesso somente leitura.
end note
@enduml
```

## Código Mermaid

O Mermaid não tem diagrama de casos de uso nativo. A versão abaixo usa `flowchart` e escreve o estereótipo no próprio nó. A seta rotulada "generalização" substitui a seta de ponta vazada da UML. Para a notação UML fiel, use o PlantUML.

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart BT
    %% Mermaid não possui diagrama de casos de uso nativo.
    %% Atores representados como nós; a seta rotulada "generalização" indica generalização.
    Visitante["«ator»<br/>Visitante"]
    Autenticado["«ator»<br/>Usuário Autenticado<br/>{abstract}"]
    Consultor["«ator»<br/>Consultor"]
    Titular["«ator»<br/>Consultor Titular"]
    Admin["«ator»<br/>Administrador Global"]
    Startup["«ator»<br/>Startup"]

    Cron["«sistema»<br/>Agendador (Cron)"]
    Abacate["«sistema»<br/>Gateway AbacatePay"]
    Smtp["«sistema»<br/>Servidor SMTP"]
    IA["«sistema»<br/>Provedores de IA<br/>(Gemini, DeepSeek, Groq)"]
    Receita["«sistema»<br/>BrasilAPI / ReceitaWS"]
    Portais["«sistema»<br/>Portais de Fomento<br/>(FINEP e FAPs)"]

    Consultor -- "generalização" --> Autenticado
    Admin -- "generalização" --> Autenticado
    Titular -- "generalização" --> Consultor
```

## Justificativa da modelagem

### Atores primários (iniciam casos de uso)

| Ator | Por que existe | Onde está no código |
|---|---|---|
| **Visitante** | Pessoa sem token. Pode ver os planos, se cadastrar, entrar, recuperar a senha e ativar um convite. Esses fluxos ficam fora do grupo `auth:sanctum`. | Rotas públicas de `routes/api.php` (`/planos`, `/auth/*`, `/convites/*`, `/pagamentos/consultar-anterior`). |
| **Usuário Autenticado** (abstrato, marcado com `{abstract}`) | Reúne o que é comum a qualquer linha da tabela `users` com token: sair e editar o próprio perfil. É abstrato porque ninguém é só "usuário autenticado"; todo usuário é Consultor ou Administrador Global. | `POST /auth/logout`, `GET/PUT /auth/perfil`. |
| **Consultor** | Membro da consultoria (`perfil_acesso` = `consultor_admin` ou `consultor_padrao`). Trabalha com Radar, startups, Kanban, minutas e equipe. Cada ação depende de uma permissão do enum `Permissao`. | `User::temPermissao()`, `app/Enums/Permissao.php`. |
| **Consultor Titular** | É o dono da conta: o usuário apontado por `agencias.owner_id`. Tem todas as permissões e é o **único** que gerencia assinatura e cancela a conta (`ASSINATURA_GERENCIAR` não é delegável). | `User::isOwner()`, `AssinaturaController`, `AuthController::cancelarConta`. |
| **Administrador Global** | Operador da plataforma (`perfil_acesso = admin_global`, sem agência). Usa só o painel `/admin`. | Middleware `EnsureAdminGlobal`, `AdminController`. |
| **Startup** | Cliente da consultoria que acompanha os próprios processos. **Não** é um `User`: autentica-se pelo model `StartupPortalAcesso` (que tem `HasApiTokens`) e o middleware `IsolarPortalStartup` limita o token às rotas `/api/portal/*`. | `StartupPortalService::autenticar`, `IsolarPortalStartup`. |
| **Agendador (Cron)** | O cron da hospedagem chama `schedule:run`, que dispara as tarefas de `routes/console.php`. Como ele inicia processos sem pessoa envolvida, é ator primário. | `routes/console.php`. |
| **Gateway AbacatePay** | Inicia um caso de uso ao chamar o webhook de confirmação de pagamento. | `POST /webhook/abacatepay`, `WebhookController`. |

### Atores secundários (sistemas que o Anjo Nexus aciona)

| Ator | Por que existe |
|---|---|
| **Gateway AbacatePay** | Também é secundário: recebe a criação e a consulta de cobranças (`AbacatePayService`). Por isso aparece nos dois papéis. |
| **Servidor SMTP** | Envia códigos de confirmação, convites, recuperação de senha, avisos de vencimento e alertas de prazo (`Mail::to(...)`). |
| **Provedores de IA** | Gemini, DeepSeek e Groq geram o texto da minuta, em cascata (`MinutaAiService::gerarMinuta`). São um único ator porque o caso de uso não muda conforme o provedor; a escolha é interna. |
| **BrasilAPI / ReceitaWS** | Fontes dos dados do CNPJ, com a ReceitaWS como contingência (`CnpjService`). Também ficam num só ator porque fazem o mesmo papel. |
| **Portais de Fomento** | Sites da FINEP e das FAPs lidos pelos 9 spiders (`app/Spiders`). |

### Generalizações

- **Consultor → Usuário Autenticado** e **Administrador Global → Usuário Autenticado**: os dois são linhas de `users`, entram pelo mesmo `POST /auth/login` com e-mail e usam as mesmas rotas de logout e perfil. A generalização evita repetir esses casos de uso em cada diagrama.
- **Consultor Titular → Consultor**: o titular faz tudo o que um consultor faz (no código, `temPermissao()` devolve `true` para qualquer permissão quando `isOwner()` é verdadeiro) e ainda tem casos de uso exclusivos. É o caso clássico de herança entre atores.
- **Startup não herda de ninguém**: as credenciais ficam em outra tabela, o token é de outro model e só vale para `/api/portal/*`. Se ela herdasse de Usuário Autenticado, herdaria perfil e logout de `users`, o que o código não permite.
- **Não existe ator "Consultor Padrão" separado**: no código atual, o que diferencia um consultor de outro é a lista `users.permissoes`, não o perfil. O valor `consultor_padrao` só define as permissões iniciais quando a lista está vazia. Por isso, nos diagramas, a restrição aparece como nota de permissão em cada caso de uso, e não como outro ator.
