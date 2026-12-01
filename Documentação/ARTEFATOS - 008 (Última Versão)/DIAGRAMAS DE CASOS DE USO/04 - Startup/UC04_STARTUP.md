# UC04 — Casos de uso da Startup (portal de acompanhamento)

A startup cliente recebe da consultoria um login e uma senha (UC28) e acompanha, sem poder alterar nada, em que etapa estão os processos de inscrição dela.

## Código PlantUML

```plantuml
@startuml UC04_Startup
skinparam monochrome true
skinparam shadowing false
skinparam actorStyle stick
skinparam packageStyle rectangle
skinparam defaultFontName Arial
left to right direction
title Anjo Nexus - Casos de uso da Startup (portal de acompanhamento)

actor "Startup" as Startup

rectangle "Anjo Nexus" {
  usecase "UC53 Entrar no portal\nda startup" as UC53
  usecase "UC54 Acompanhar processos\n(somente leitura)" as UC54
  usecase "UC55 Sair do portal" as UC55
}

Startup -- UC53
Startup -- UC54
Startup -- UC55
note right of UC54
  {pré-condição: sessão aberta pelo UC53}
  {o token só acessa /api/portal/*}
end note
@enduml
```

## Código Mermaid

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart LR
    Startup["«ator»<br/>Startup"]

    subgraph Sistema["Anjo Nexus"]
        UC53(["UC53 Entrar no portal da startup"])
        UC54(["UC54 Acompanhar processos (somente leitura)<br/>{o token só acessa /api/portal/*}"])
        UC55(["UC55 Sair do portal"])
    end

    Startup --- UC53
    Startup --- UC54
    Startup --- UC55
```

## Justificativa da modelagem

### Por que cada caso de uso existe

| Caso de uso | Por que existe | Onde está no código |
|---|---|---|
| UC53 Entrar no portal da startup | A startup usa a mesma tela de login dos consultores, mas digita um login **sem "@"**. O back-end detecta isso e autentica pelo `StartupPortalAcesso`, recusando acesso desativado. O token sai com a habilidade `portal-startup`. | `POST /auth/login` → `StartupPortalService::autenticar` |
| UC54 Acompanhar processos (somente leitura) | Mostra o nome da consultoria e os cards do Kanban da startup agrupados por etapa, com total de processos. | `GET /portal/acompanhamento` → `StartupPortalService::acompanhamento`; `portal-startup.html` |
| UC55 Sair do portal | Revoga o token. O middleware abre uma exceção só para a rota de logout. | `POST /auth/logout`; `IsolarPortalStartup` |

### Por que o diagrama tem só associações

- **Não há `<<include>>` de UC53 em UC54**: entrar é **pré-condição** de acompanhar, não um passo de dentro dele. Na UML, pré-condição vai na descrição do caso de uso ou numa nota, não num `include`. Por isso a nota em UC54.
- **Não há `<<extend>>`**: o portal não tem ações opcionais. É somente leitura: não há edição, upload, comentário nem download.
- **UC53 separado do UC06 (Fazer login)**: as duas entradas usam a mesma tela e a mesma rota, mas autenticam tabelas diferentes, emitem tokens com habilidades diferentes e levam a áreas diferentes. Para o ator Startup, o objetivo é "entrar no portal", e o ator não é um Visitante comum: ele já recebeu uma credencial.

### Por que a nota de restrição

O `IsolarPortalStartup` roda antes de toda rota da API. Para um token de `StartupPortalAcesso`, ele só deixa passar `/api/portal/*` (e o logout). Isso garante tecnicamente o "somente leitura" e o isolamento: a startup não consegue chamar `/kanban`, `/minutas` ou `/editais`, mesmo conhecendo as rotas.

### Diferenças em relação à versão anterior

- O portal **não mostra minutas**. O `acompanhamento()` devolve só os processos do Kanban.
- O portal **não aplica logotipo nem identidade visual da consultoria**, porque a tabela `agencias` não tem esses campos. Mostra apenas o nome da consultoria. Os dois itens foram para "Fora de Escopo MVP".
