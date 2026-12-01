# UC05 — Casos de uso do Administrador Global

O Administrador Global opera a plataforma inteira. Não pertence a nenhuma consultoria (`agencia_id` nulo) e só usa o painel `admin-dashboard.html`. Todas as rotas ficam em `/admin`, protegidas por `auth:sanctum` e pelo middleware `EnsureAdminGlobal`.

## Código PlantUML

```plantuml
@startuml UC05_Administrador_Global
skinparam monochrome true
skinparam shadowing false
skinparam actorStyle stick
skinparam packageStyle rectangle
skinparam defaultFontName Arial
left to right direction
title Anjo Nexus - Casos de uso do Administrador Global

actor "Usuário Autenticado" as Autenticado
actor "Administrador Global" as Admin
actor "Portais de Fomento\n(FINEP e FAPs)" as Portais <<sistema>>

Admin -up-|> Autenticado

rectangle "Anjo Nexus" {
  package "Painel administrativo" {
    usecase "UC56 Visualizar dashboard\nde métricas" as UC56
  }
  package "Consultorias" {
    usecase "UC57 Listar consultorias\n--\npontos de extensão:\nalterar status\najustar plano\nexcluir" as UC57
    usecase "UC58 Suspender ou reativar\nconsultoria" as UC58
    usecase "UC59 Ajustar plano\nda consultoria" as UC59
    usecase "UC60 Excluir consultoria" as UC60
  }
  package "Radares de editais" {
    usecase "UC61 Monitorar radares" as UC61
    usecase "UC62 Visualizar detalhes\ndo radar" as UC62
    usecase "UC63 Sincronizar radar\nmanualmente" as UC63
    usecase "UC64 Capturar e gravar\neditais da fonte" as UC64
  }
}

Admin -- UC56
Admin -- UC57
Admin -- UC61
Admin -- UC62
Admin -- UC63
UC58 ..> UC57 : <<extend>>
UC59 ..> UC57 : <<extend>>
UC60 ..> UC57 : <<extend>>
UC63 ..> UC64 : <<include>>

UC61 -- Portais
UC62 -- Portais
UC64 -- Portais
note bottom of UC60
  {exclusão física em cascata,
  em transação}
end note
@enduml
```

## Código Mermaid

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart LR
    Autenticado["«ator»<br/>Usuário Autenticado<br/>{abstract}"]
    Admin["«ator»<br/>Administrador Global"]
    Portais["«sistema»<br/>Portais de Fomento<br/>(FINEP e FAPs)"]

    Admin -- "generalização" --> Autenticado

    subgraph Sistema["Anjo Nexus"]
        subgraph Painel["Painel administrativo"]
            UC56(["UC56 Visualizar dashboard de métricas"])
        end
        subgraph Consultorias["Consultorias"]
            UC57(["UC57 Listar consultorias<br/>pontos de extensão: alterar status, ajustar plano, excluir"])
            UC58(["UC58 Suspender ou reativar consultoria"])
            UC59(["UC59 Ajustar plano da consultoria"])
            UC60(["UC60 Excluir consultoria<br/>{exclusão física em cascata}"])
        end
        subgraph Radares["Radares de editais"]
            UC61(["UC61 Monitorar radares"])
            UC62(["UC62 Visualizar detalhes do radar"])
            UC63(["UC63 Sincronizar radar manualmente"])
            UC64(["UC64 Capturar e gravar editais da fonte"])
        end
    end

    Admin --- UC56
    Admin --- UC57
    Admin --- UC61
    Admin --- UC62
    Admin --- UC63

    UC58 -. "«extend»" .-> UC57
    UC59 -. "«extend»" .-> UC57
    UC60 -. "«extend»" .-> UC57
    UC63 -. "«include»" .-> UC64

    UC61 --- Portais
    UC62 --- Portais
    UC64 --- Portais
```

## Justificativa da modelagem

### Por que cada caso de uso existe

| Caso de uso | Por que existe | Onde está no código |
|---|---|---|
| UC56 Visualizar dashboard de métricas | Indicadores consolidados: usuários (ativos, inativos, pendentes); consultorias por situação (ativas, suspensas, pendentes, canceladas); consultorias e faturamento estimado por plano; receita mensal estimada (MRR) e divisão PIX/cartão; editais totais, abertos, por fonte e por região. | `GET /admin/dashboard` → `AdminService::obterMetricasDashboard` |
| UC57 Listar consultorias | Tabela com plano, titular, situação e vencimento de cada consultoria. É de onde saem as ações administrativas. | `GET /admin/agencias` |
| UC58 Suspender ou reativar consultoria | Suspender liga o `bloqueio_administrativo`, grava motivo, data e autor, e revoga na hora os tokens de todos os usuários. Reativar desliga o bloqueio e, se a assinatura estiver vencida, dá mais 30 dias. | `PATCH /admin/agencias/{id}/status` → `AdminService::alterarStatusAgencia` |
| UC59 Ajustar plano da consultoria | Troca o plano sem cobrança e pode somar dias extras à assinatura (cortesia ou correção manual). | `POST /admin/agencias/{id}/ajustar-plano` |
| UC60 Excluir consultoria | Apaga fisicamente a consultoria e tudo o que depende dela, numa transação. | `DELETE /admin/agencias/{id}` → `AdminService::excluirAgencia` |
| UC61 Monitorar radares | Mostra, para cada uma das 9 fontes, a última sincronização, a quantidade de editais e se o portal de origem está respondendo. | `GET /admin/radares/status` |
| UC62 Visualizar detalhes do radar | Dados de uma fonte específica e os editais dela. | `GET /admin/radares/{fonte}/detalhes` |
| UC63 Sincronizar radar manualmente | Roda a captura de uma fonte na hora, sem esperar o horário do cron. | `POST /admin/radares/{fonte}/sincronizar` → `Artisan::call('editais:sync', ...)` |
| UC64 Capturar e gravar editais da fonte | Executa o spider da fonte e grava ou atualiza os editais. É compartilhado com o Agendador (diagrama UC06). | `SyncAllEditais`, `app/Spiders/*`, `SalvarNoBancoProcessor` |

### Por que cada relacionamento é desse tipo

- **Generalização Administrador Global → Usuário Autenticado**: ele herda UC12 (Encerrar sessão) e UC13 (Atualizar perfil). O login dele é o UC06 do Visitante.
- **UC58, UC59 e UC60 `<<extend>>` UC57**: no front (`adminDashboard.js`), as três ações são botões e modais da tabela de consultorias. Todas são opcionais e dependem de escolher uma linha.
- **UC63 `<<include>>` UC64**: toda sincronização manual executa exatamente a mesma captura do cron. O `include` mostra o reaproveitamento e liga este diagrama ao UC06, onde o Agendador inclui o mesmo UC64.
- **UC62 e UC63 associados diretamente ao ator**: o painel abre os detalhes e dispara a sincronização a partir do cartão de cada radar, sem passar obrigatoriamente pelo monitoramento.
- **Portais de Fomento em UC61, UC62 e UC64**: UC61 e UC62 testam se o portal responde (`testarConexaoPortal`); o UC64 lê as páginas.
- **Nota em UC60**: exclusão irreversível, sem exclusão lógica. Merece destaque porque o UC52 (cancelamento pelo titular) tem a mesma consequência.

### Por que alguns itens não viraram caso de uso

- `GET /admin/agencias/{id}` existe no back-end, mas o front não usa. Não foi modelado como "Visualizar detalhes da consultoria".
- O painel não mostra o volume de requisições de IA. Esse indicador estava na versão anterior e foi para "Fora de Escopo MVP".
- O Administrador Global não usa Radar, Kanban nem minutas. O front avisa que o envio ao Kanban é exclusivo de consultorias e o middleware de pagamento o deixa passar só por não ter agência. Por isso ele não herda do Consultor.
