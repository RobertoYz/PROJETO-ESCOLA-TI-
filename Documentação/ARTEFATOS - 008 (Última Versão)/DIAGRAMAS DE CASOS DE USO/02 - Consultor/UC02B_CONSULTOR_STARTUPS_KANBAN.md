# UC02B — Consultor: carteira de startups e Kanban

Parte B do ator Consultor. Agrupa os casos de uso que mantêm as startups clientes da consultoria e o quadro Kanban que acompanha cada processo de inscrição em edital.

## Código PlantUML

```plantuml
@startuml UC02B_Consultor_Startups_Kanban
skinparam monochrome true
skinparam shadowing false
skinparam actorStyle stick
skinparam packageStyle rectangle
skinparam defaultFontName Arial
left to right direction
title Anjo Nexus - Consultor (parte B): carteira de startups e Kanban

actor "Consultor" as Consultor
actor "BrasilAPI / ReceitaWS" as Receita <<sistema>>

rectangle "Anjo Nexus" {
  package "Carteira de startups" {
    usecase "UC23 Listar startups\nda carteira" as UC23
    usecase "UC24 Cadastrar startup\n--\npontos de extensão:\nbuscar CNPJ" as UC24
    usecase "UC25 Consultar dados\ndo CNPJ" as UC25
    usecase "UC26 Editar startup\n--\npontos de extensão:\nsincronizar com a Receita" as UC26
    usecase "UC27 Excluir startup" as UC27
    usecase "UC28 Configurar acesso\nda startup ao portal" as UC28
  }
  package "Kanban de processos" {
    usecase "UC29 Visualizar quadro\nKanban da startup" as UC29
    usecase "UC30 Criar card" as UC30
    usecase "UC31 Mover card" as UC31
    usecase "UC32 Editar card,\nprazo e anexos" as UC32
    usecase "UC33 Excluir card" as UC33
    usecase "UC34 Gerenciar arquivos\nda startup" as UC34
  }
}

Consultor -- UC23
Consultor -- UC24
Consultor -- UC26
Consultor -- UC27
Consultor -- UC28
Consultor -- UC29
Consultor -- UC30
Consultor -- UC31
Consultor -- UC32
Consultor -- UC33
Consultor -- UC34
UC25 ..> UC24 : <<extend>>\n[usuário informa CNPJ\ne pede a busca]
UC25 ..> UC26 : <<extend>>\n[usuário pede\nsincronização]
UC25 -- Receita
note "{requer startups.criar_editar}" as N1
N1 .. UC24
N1 .. UC26
N1 .. UC28

note "{requer startups.excluir}" as N2
N2 .. UC27

note "{requer kanban.gerenciar}" as N3
N3 .. UC30
N3 .. UC31
N3 .. UC32
N3 .. UC33

note bottom of UC34
  Listar e baixar: qualquer consultor.
  Excluir arquivo: {requer kanban.gerenciar}
end note
@enduml
```

## Código Mermaid

No Mermaid, as restrições de permissão ficam dentro do nó do caso de uso, porque ele não tem nota ligada a vários elementos.

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart LR
    Consultor["«ator»<br/>Consultor"]
    Receita["«sistema»<br/>BrasilAPI / ReceitaWS"]

    subgraph Sistema["Anjo Nexus"]
        subgraph Carteira["Carteira de startups"]
            UC23(["UC23 Listar startups da carteira"])
            UC24(["UC24 Cadastrar startup<br/>ponto de extensão: buscar CNPJ<br/>{requer startups.criar_editar}"])
            UC25(["UC25 Consultar dados do CNPJ"])
            UC26(["UC26 Editar startup<br/>ponto de extensão: sincronizar com a Receita<br/>{requer startups.criar_editar}"])
            UC27(["UC27 Excluir startup<br/>{requer startups.excluir}"])
            UC28(["UC28 Configurar acesso da startup ao portal<br/>{requer startups.criar_editar}"])
        end
        subgraph Kanban["Kanban de processos"]
            UC29(["UC29 Visualizar quadro Kanban da startup"])
            UC30(["UC30 Criar card<br/>{requer kanban.gerenciar}"])
            UC31(["UC31 Mover card<br/>{requer kanban.gerenciar}"])
            UC32(["UC32 Editar card, prazo e anexos<br/>{requer kanban.gerenciar}"])
            UC33(["UC33 Excluir card<br/>{requer kanban.gerenciar}"])
            UC34(["UC34 Gerenciar arquivos da startup<br/>{excluir requer kanban.gerenciar}"])
        end
    end

    Consultor --- UC23
    Consultor --- UC24
    Consultor --- UC26
    Consultor --- UC27
    Consultor --- UC28
    Consultor --- UC29
    Consultor --- UC30
    Consultor --- UC31
    Consultor --- UC32
    Consultor --- UC33
    Consultor --- UC34

    UC25 -. "«extend» [usuário informa CNPJ e pede a busca]" .-> UC24
    UC25 -. "«extend» [usuário pede sincronização]" .-> UC26
    UC25 --- Receita
```

## Justificativa da modelagem

### Por que cada caso de uso existe

| Caso de uso | Por que existe | Onde está no código |
|---|---|---|
| UC23 Listar startups da carteira | Mostra as startups da própria consultoria, com busca. A consulta sempre filtra por `agencia_id`. | `GET /startups` → `StartupController::index` |
| UC24 Cadastrar startup | Cria a startup. Antes, verifica a cota do plano (`PlanoQuotaService::assertCanCreateStartup`) e se o CNPJ já existe na consultoria (chave única `agencia_id + cnpj`). | `POST /startups`, `StartupPolicy::create` |
| UC25 Consultar dados do CNPJ | Busca razão social, nome fantasia, endereço, porte e data de abertura na BrasilAPI, com contingência na ReceitaWS e cache de 7 dias. | `GET /cnpj/{cnpj}` → `CnpjService::consultar`, `BrasilApiCnpjAdapter` |
| UC26 Editar startup | Altera dados cadastrais, porte, regime tributário, nicho de atuação e pitch. | `PUT /startups/{id}`, `StartupPolicy::update` |
| UC27 Excluir startup | Exclusão lógica (`SoftDeletes`). O cron apaga de vez depois de 30 dias. | `DELETE /startups/{id}`, `StartupPolicy::delete` |
| UC28 Configurar acesso da startup ao portal | Define login (3 a 60 caracteres, sem "@"), senha e se o acesso está ativo. É o que permite o ator Startup entrar. | `POST/PUT/PATCH /startups/{startup}/portal-acesso` → `StartupPortalService::salvar` |
| UC29 Visualizar quadro Kanban da startup | Mostra as 6 colunas padrão (Backlog, A fazer, Em elaboração, Bloqueado, Pronto para Submissão, Submetido) com os cards da startup ativa. O quadro é criado na primeira vez. | `GET /kanban` → `KanbanService::getOrCreateBoard` |
| UC30 Criar card | Cria um processo de inscrição. Pode vir vinculado a um edital (veja UC18). | `POST /kanban/cards` |
| UC31 Mover card | Arrasta o card entre colunas ou dentro da coluna. A posição é um número fracionário calculado entre os vizinhos. | `PATCH /kanban/cards/{id}/mover` → `CardMovementService::move` |
| UC32 Editar card, prazo e anexos | Altera título, descrição e `metadata` (onde fica o prazo) e envia arquivo, respeitando o limite por arquivo e o espaço total do plano. | `POST /kanban/cards/{id}/dados-anexos` → `ArmazenamentoKanbanService::atualizarCard` |
| UC33 Excluir card | Remove o card; os arquivos físicos vão para a fila de exclusão. | `DELETE /kanban/cards/{id}`, trait `ExcluiAnexosDoKanban` |
| UC34 Gerenciar arquivos da startup | Lista todos os anexos dos cards da startup, permite baixar e excluir. | `GET /startups/{startup}/arquivos`, `GET/DELETE /kanban/anexos/{id}` |

### Por que cada relacionamento é desse tipo

- **UC25 `<<extend>>` UC24**: no cadastro, o consultor **pode** digitar o CNPJ e pedir a busca para preencher o formulário. Também pode preencher tudo à mão. Como a busca é opcional e acontece num ponto definido do cadastro, é `extend`.
- **UC25 `<<extend>>` UC26**: na edição existe o botão "Sincronizar com a Receita" (`btnSincronizarReceita`). De novo, opcional.
- **Por que UC25 não é `<<include>>`**: `include` significaria que todo cadastro consulta o CNPJ, e o código aceita salvar sem consultar.
- **UC25 — BrasilAPI / ReceitaWS**: as duas APIs fazem o mesmo papel (a segunda é contingência), por isso são um só ator secundário.
- **Notas de restrição `{requer ...}`**: cada nota corresponde a um teste real de permissão:
  - `startups.criar_editar` → `StartupPolicy::create` e `update` (UC24, UC26 e UC28, porque salvar o acesso ao portal chama `authorize('update')`).
  - `startups.excluir` → `StartupPolicy::delete` (UC27).
  - `kanban.gerenciar` → `KanbanController::autorizarEscritaKanban` (UC30 a UC33) e `ArquivoKanbanController::excluir` (parte de UC34).
- **UC23 e UC29 sem nota**: listar startups e ver o quadro só exigem pertencer à mesma consultoria (`StartupPolicy::view` compara `agencia_id`).

### Por que não há casos de uso para "verificar cota" ou "validar CNPJ"

Esses passos são internos ao sistema e não têm valor para o ator sozinhos. Caso de uso representa um objetivo do ator. As verificações aparecem nos fluxos e nas regras de negócio da descrição dos casos de uso, não como elipses.

### Por que UC31 não aciona "gerar minuta"

O `CardMovementService` dispara o evento `CardMovedToProposal` quando o card entra numa coluna de elaboração, mas nenhum listener está registrado. Como o evento não produz efeito, não foi modelado.
