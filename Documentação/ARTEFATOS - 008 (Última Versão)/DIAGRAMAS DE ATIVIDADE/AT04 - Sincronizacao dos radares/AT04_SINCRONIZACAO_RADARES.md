# AT04 — Sincronização de um radar de editais

Detalha os casos de uso UC65 (sincronizar radares, pelo Agendador), UC63 (sincronizar manualmente, pelo Administrador Global) e UC64 (capturar e gravar editais da fonte), que os dois incluem. A atividade descreve **uma** fonte; o cron a executa nove vezes por madrugada, uma para cada órgão.

| Horário | Fonte | Horário | Fonte |
|---|---|---|---|
| 03:30 | FINEP (nacional) | 04:30 | FAPERJ (RJ) |
| 03:45 | FAPESP (SP) | 04:45 | FAPERGS (RS) |
| 04:00 | FAPESC (SC) | 05:00 | FAPEMAT (MT) |
| 04:15 | FAPEMIG (MG) | 05:15 | FAPEG (GO) |
| | | 05:30 | FAPDF (DF) |

## Código PlantUML

A legenda detalha o que acontece em "Gravar item", para não repetir as cinco ações dentro do laço.

```plantuml
@startuml AT04_Sincronizacao_Radares
skinparam monochrome true
skinparam shadowing false
skinparam defaultFontName Arial
title Anjo Nexus - Atividade AT04: sincronização de um radar de editais

|Agendador (Cron)|
start
:No horário da fonte (03:30 a 05:30),\ndisparar editais:sync --fonte=X;
note right
  O Administrador Global também
  inicia esta atividade (UC63).
end note

|Anjo Nexus|
if (Execução anterior da mesma\nfonte ainda rodando?) then (sim)
  :Pular esta execução\n(withoutOverlapping);
  stop
else (não)
endif
:Iniciar o spider da fonte (Roach PHP);
:Pedir a lista de editais abertos;

|Portais de Fomento|
:Devolver a lista de editais;

|Anjo Nexus|
if (Fonte = FINEP e a consulta\ndireta não trouxe dados?) then (sim)
  :Renderizar a página com Browsershot\n(Chrome sem interface);
  |Portais de Fomento|
  :Devolver a página renderizada;
  |Anjo Nexus|
else (não)
endif
if (Falha ao acessar ou ler o portal?) then (sim)
  :Registrar o erro da fonte no log;
  stop
else (não)
endif

:Extrair os links dos editais;
while (Há edital na lista?) is (sim)
  |Portais de Fomento|
  :Devolver a página de detalhe;
  |Anjo Nexus|
  :Extrair título, datas, orçamento,\nobjetivo, público e documentos exigidos;
  :Gravar item (ver ações abaixo);
endwhile (não)

if (Fonte com catálogo fixo\n(FAPDF, FAPEG ou FAPEMAT)?) then (sim)
  :Gravar cada item do\ncatálogo estruturado;
else (não)
endif

:Registrar o resultado em\nstorage/logs/cron_editais.log;
stop

legend bottom
  "Gravar item" (SalvarNoBancoProcessor e Edital::booted):
  1. limpar o texto e normalizar o status (active ou closed);
  2. usar o id do portal como external_id ou gerar hash de título e link;
  3. Edital::updateOrCreate pela chave external_id (não duplica);
  4. preencher objetivo a partir do conteúdo, se vazio;
  5. invalidar a versão do cache do catálogo.
endlegend
@enduml
```

## Código Mermaid

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart TB
    Inicio((" "))

    subgraph R1["Agendador (Cron) - ou Administrador Global pelo UC63"]
        T1["No horário da fonte (03:30 a 05:30), disparar editais:sync --fonte=X"]
    end

    subgraph S1["Anjo Nexus"]
        D1{"Execução anterior da mesma fonte ainda rodando?"}
        A1["Pular esta execução (withoutOverlapping)"]
        A2["Iniciar o spider da fonte (Roach PHP)"]
        A3["Pedir a lista de editais abertos"]
    end

    subgraph P1["Portais de Fomento"]
        B1["Devolver a lista de editais"]
    end

    subgraph S2["Anjo Nexus"]
        D2{"Fonte = FINEP e a consulta direta não trouxe dados?"}
        A4["Renderizar a página com Browsershot (Chrome sem interface)"]
    end

    subgraph P2["Portais de Fomento"]
        B2["Devolver a página renderizada"]
    end

    subgraph S3["Anjo Nexus"]
        M1{"fusão"}
        D3{"Falha ao acessar ou ler o portal?"}
        A5["Registrar o erro da fonte no log"]
        A6["Extrair os links dos editais"]
        L1{"Há edital na lista?"}
    end

    subgraph P3["Portais de Fomento"]
        B3["Devolver a página de detalhe"]
    end

    subgraph S4["Anjo Nexus"]
        A7["Extrair título, datas, orçamento, objetivo, público e documentos exigidos"]
        A8["Gravar item: limpar texto, normalizar status, definir external_id,<br/>updateOrCreate, preencher objetivo, invalidar cache do catálogo"]
        D4{"Fonte com catálogo fixo (FAPDF, FAPEG ou FAPEMAT)?"}
        A9["Gravar cada item do catálogo estruturado"]
        A10["Registrar o resultado em storage/logs/cron_editais.log"]
    end

    Fim1@{ shape: fr-circ, label: " " }
    Fim2@{ shape: fr-circ, label: " " }
    Fim3@{ shape: fr-circ, label: " " }

    Inicio --> T1 --> D1
    D1 -- "sim" --> A1 --> Fim1
    D1 -- "não" --> A2 --> A3 --> B1 --> D2
    D2 -- "sim" --> A4 --> B2 --> M1
    D2 -- "não" --> M1
    M1 --> D3
    D3 -- "sim" --> A5 --> Fim2
    D3 -- "não" --> A6 --> L1
    L1 -- "sim" --> B3 --> A7 --> A8 --> L1
    L1 -- "não" --> D4
    D4 -- "sim" --> A9 --> A10
    D4 -- "não" --> A10
    A10 --> Fim3

    classDef inicial fill:#000,stroke:#000
    class Inicio inicial
```

## Justificativa da modelagem

### Por que estas raias

| Raia | Por quê |
|---|---|
| Agendador (Cron) | Inicia a atividade no horário da fonte. A nota lembra que o Administrador Global inicia a mesma atividade pelo painel (UC63 inclui UC64). |
| Anjo Nexus | Spider, processador e model. É quem decide e grava. |
| Portais de Fomento | Os sites dos órgãos. Ficam numa raia própria porque estão fora do controle do sistema e são a principal fonte de falha. |

### Por que cada decisão existe

| Decisão | Por quê | Onde está no código |
|---|---|---|
| Execução anterior da mesma fonte ainda rodando? | Na hospedagem compartilhada, duas capturas da mesma fonte ao mesmo tempo dobrariam o uso de memória e poderiam gravar dados repetidos. | `->withoutOverlapping()` em `routes/console.php` |
| Fonte = FINEP e a consulta direta não trouxe dados? | A FINEP é lida primeiro por consulta direta. Se falhar, o spider renderiza a página com Browsershot. As outras fontes são lidas direto do HTML. | `FinepSpider` |
| Falha ao acessar ou ler o portal? | Cada fonte é isolada num `try/catch`: o erro de uma não impede as outras, que rodam em outros horários. | `SyncAllEditais::handle` |
| Há edital na lista? | O spider visita a página de detalhe de cada edital encontrado. | `parse` e `parseEditalDetalhe` dos spiders |
| Fonte com catálogo fixo? | FAPDF, FAPEG e FAPEMAT têm, no próprio código, uma lista de editais (`catalogoEstruturado*`) gravada em toda execução, para garantir dados mesmo quando o site muda. | `FapdfSpider`, `FapegSpider`, `FapematSpider` |

### Por que "Gravar item" é uma ação só

Os cinco passos da legenda acontecem sempre juntos e sem decisão do usuário: `SalvarNoBancoProcessor` limpa e normaliza, e o `Edital::updateOrCreate` grava e dispara os eventos `saving` e `saved` do model. Representar cada passo dentro do laço deixaria o diagrama longo sem acrescentar regra nova.

### Por que não duplica editais

A chave é `external_id`, que é única no banco. Se o portal fornece um identificador, ele é usado; se não, o spider gera um hash a partir do título e do link. Rodar a mesma fonte duas vezes **atualiza** o edital em vez de criar outro.

### Por que invalidar o cache do catálogo

O Radar responde rápido usando um catálogo em cache com versão (`Edital::getCatalogCacheVersion`). Cada gravação aumenta a versão (`bumpCatalogCacheVersion`), e a próxima consulta reconstrói o cache com os editais novos.

### O que não aparece

- **Análise do edital por IA** e **extração do PDF**: não fazem parte da sincronização agendada. O PDF só é processado pelo comando manual `editais:processar-pdfs`.
- **Filas**: a captura roda dentro do próprio processo do cron, sem enfileirar jobs.
