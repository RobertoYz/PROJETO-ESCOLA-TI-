# UC02A — Consultor: conta, Radar de editais e alertas

O Consultor tem muitos casos de uso, então o diagrama dele foi dividido em quatro partes (A a D) pelos módulos do sistema. Todas as partes têm o **mesmo ator**. A divisão é só para caber legível numa página ou num slide.

## Código PlantUML

```plantuml
@startuml UC02A_Consultor_Conta_Radar_Alertas
skinparam monochrome true
skinparam shadowing false
skinparam actorStyle stick
skinparam packageStyle rectangle
skinparam defaultFontName Arial
left to right direction
title Anjo Nexus - Consultor (parte A): conta, Radar de editais e alertas

actor "Usuário Autenticado" as Autenticado
actor "Consultor" as Consultor
actor "Servidor SMTP" as Smtp <<sistema>>

Consultor -up-|> Autenticado

rectangle "Anjo Nexus" {
  usecase "UC12 Encerrar sessão" as UC12
  usecase "UC13 Atualizar perfil\ndo usuário" as UC13

  usecase "UC14 Selecionar\nstartup ativa" as UC14
  usecase "UC15 Pesquisar editais\nno Radar" as UC15
  usecase "UC16 Visualizar detalhes\ndo edital\n--\npontos de extensão:\nfavoritar\nenviar ao Kanban" as UC16
  usecase "UC17 Favoritar edital" as UC17
  usecase "UC18 Enviar edital\npara o Kanban" as UC18

  usecase "UC19 Consultar alertas\nde compatibilidade" as UC19
  usecase "UC20 Consultar alertas\nde prazo crítico\n--\npontos de extensão:\nenviar por e-mail" as UC20
  usecase "UC21 Enviar alerta de\nprazo por e-mail" as UC21

  usecase "UC22 Baixar aplicativo\nAndroid" as UC22
}

Autenticado -- UC12
Autenticado -- UC13
Consultor -- UC14
Consultor -- UC15
Consultor -- UC16
Consultor -- UC19
Consultor -- UC20
Consultor -- UC22
UC17 ..> UC16 : <<extend>>
UC18 ..> UC16 : <<extend>>\n[startup ativa selecionada]
UC21 ..> UC20 : <<extend>>
UC21 -- Smtp
note bottom of UC18
  {requer permissão kanban.gerenciar}
end note
@enduml
```

## Código Mermaid

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart LR
    Autenticado["«ator»<br/>Usuário Autenticado<br/>{abstract}"]
    Consultor["«ator»<br/>Consultor"]
    Smtp["«sistema»<br/>Servidor SMTP"]

    Consultor -- "generalização" --> Autenticado

    subgraph Sistema["Anjo Nexus"]
        UC12(["UC12 Encerrar sessão"])
        UC13(["UC13 Atualizar perfil do usuário"])
        UC14(["UC14 Selecionar startup ativa"])
        UC15(["UC15 Pesquisar editais no Radar"])
        UC16(["UC16 Visualizar detalhes do edital<br/>pontos de extensão: favoritar, enviar ao Kanban"])
        UC17(["UC17 Favoritar edital"])
        UC18(["UC18 Enviar edital para o Kanban<br/>{requer kanban.gerenciar}"])
        UC19(["UC19 Consultar alertas de compatibilidade"])
        UC20(["UC20 Consultar alertas de prazo crítico<br/>ponto de extensão: enviar por e-mail"])
        UC21(["UC21 Enviar alerta de prazo por e-mail"])
        UC22(["UC22 Baixar aplicativo Android"])
    end

    Autenticado --- UC12
    Autenticado --- UC13
    Consultor --- UC14
    Consultor --- UC15
    Consultor --- UC16
    Consultor --- UC19
    Consultor --- UC20
    Consultor --- UC22

    UC17 -. "«extend»" .-> UC16
    UC18 -. "«extend» [startup ativa selecionada]" .-> UC16
    UC21 -. "«extend»" .-> UC20
    UC21 --- Smtp
```

## Justificativa da modelagem

### Por que cada caso de uso existe

| Caso de uso | Por que existe | Onde está no código |
|---|---|---|
| UC12 Encerrar sessão | Revoga o token atual. Vale para qualquer `User`, por isso está ligado ao ator abstrato. | `POST /auth/logout` |
| UC13 Atualizar perfil do usuário | O usuário altera nome, e-mail e, opcionalmente, a senha, numa janela modal global. | `GET/PUT /auth/perfil` → `AuthController::obterPerfil` e `atualizarPerfil` |
| UC14 Selecionar startup ativa | O seletor global do menu define com qual startup o consultor está trabalhando. Radar, favoritos, Kanban e minutas usam essa escolha. | `seletorGlobalStartup.js`; o `startup_id` vai nas requisições |
| UC15 Pesquisar editais no Radar | Lista paginada no servidor com busca por texto, fontes, abrangência, compatibilidade mínima com a startup, orçamento mínimo, somente favoritos e ordenação. | `GET /editais` → `RadarEditaisService::lerParametros` e `listarPaginado` |
| UC16 Visualizar detalhes do edital | Mostra objetivo, datas, orçamento, documentos exigidos (checklist) e o diagnóstico do edital. | `GET /editais/{id}` → `RadarEditaisService::detalhe`; `detalheEdital.js` |
| UC17 Favoritar edital | Liga e desliga o favorito do usuário para a startup ativa (`edital_favoritos`). | `POST /editais/{id}/favoritar` → `EditalController::toggleFavorito` |
| UC18 Enviar edital para o Kanban | Cria um card na coluna Backlog do Kanban, vinculado ao edital e à startup ativa. | `enviarEditalParaKanban()` → `POST /kanban/cards` |
| UC19 Consultar alertas de compatibilidade | Ao abrir o painel, o front pede uma verificação; o sistema calcula a compatibilidade da startup com editais abertos e grava alertas para os de score alto. O usuário lê e marca como lido. | `/alertas/verificar`, `/alertas/match`, `/alertas/{id}/lido` → `AlertaMatchService` |
| UC20 Consultar alertas de prazo crítico | Mesmo mecanismo para editais que encerram em até 15 dias, classificados como crítico (até 3), urgente (até 7) ou atenção (até 15). | `/alertas/prazos-criticos/*` → `AlertaPrazoService` |
| UC21 Enviar alerta de prazo por e-mail | O usuário pode mandar um alerta de prazo para o próprio e-mail. | `POST /alertas/prazos-criticos/{id}/enviar-email` |
| UC22 Baixar aplicativo Android | Página com o link do APK e um QR Code para abrir no celular. | `paginas/baixar-app.html`, `front/downloads/anjonexus.apk` |

### Por que cada relacionamento é desse tipo

- **Associação Usuário Autenticado — UC12 e UC13**: as rotas valem para qualquer `User` com token, inclusive o Administrador Global. Ligar ao ator abstrato mostra isso sem duplicar.
- **Generalização Consultor → Usuário Autenticado**: o Consultor herda UC12 e UC13.
- **UC17 `<<extend>>` UC16**: favoritar é uma ação opcional dentro da tela de detalhes. O detalhe existe e termina sem ela.
- **UC18 `<<extend>>` UC16 [startup ativa selecionada]**: o botão só faz sentido com uma startup escolhida, porque o card precisa de `startup_id`. A condição de guarda fica no rótulo do extend.
- **UC21 `<<extend>>` UC20**: enviar por e-mail é opcional; consultar o alerta não depende disso.
- **Nota {requer permissão kanban.gerenciar} em UC18**: o `KanbanController::autorizarEscritaKanban` recusa com 403 quem não tem essa permissão. Uma nota de restrição é a forma UML de mostrar a regra sem criar um ator só para ela.
- **Por que UC15 não tem `<<extend>>` para "Filtrar favoritos"**: o filtro "somente favoritos" é um parâmetro da mesma consulta (`favoritos=1`), não um comportamento separado. Virou parte do fluxo do UC15 na descrição.

### Por que Servidor SMTP só aparece no UC21

É o único caso de uso desta parte que envia e-mail (`AlertaPrazoService::enviarEmailAlertaPrazo`). A verificação de alertas grava no banco, mas não envia mensagem.

### Observações de implementação que explicam o desenho

- A compatibilidade dos alertas (UC19) é calculada por regras em `MinutaAiService::calcularMatchEditais` (nicho, porte e orçamento). Não há chamada a IA, por isso o ator Provedores de IA não aparece aqui.
- Os alertas são gerados quando o front chama `/verificar`. Não existe tarefa agendada para isso, por isso o Agendador não aparece.
- `GET /editais/favoritos` existe no back-end, mas o front não usa. A visualização de favoritos é feita pelo filtro do UC15.
