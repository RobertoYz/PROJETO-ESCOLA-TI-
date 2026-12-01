# AT02 — Geração e versionamento de minuta

Detalha os casos de uso UC35 (gerar), UC37 (editar e salvar nova versão) e UC38 (exportar). Foi escolhido porque concentra três regras importantes do produto: a cota mensal de IA, a cascata entre provedores e o versionamento que nunca sobrescreve.

## Código PlantUML

```plantuml
@startuml AT02_Geracao_Minuta
skinparam monochrome true
skinparam shadowing false
skinparam defaultFontName Arial
title Anjo Nexus - Atividade AT02: geração e versionamento de minuta

|Consultor|
start
:Selecionar startup ativa;
:Escolher processo do Kanban\n(card ligado a um edital);
:Escrever a ideia do projeto\n(mínimo de 15 caracteres);
:Pedir geração da minuta;

|Anjo Nexus|
if (Assinatura ativa e permissão\nminutas.gerenciar?) then (não)
  :Recusar com 403;
  stop
else (sim)
endif
if (Ainda há crédito de minutas\npor IA no mês?) then (não)
  :Informar limite atingido\ne sugerir upgrade;
  stop
else (sim)
endif
:Montar contexto com dados da startup,\ndo edital e a ideia do projeto;

|Provedores de IA|
:Gemini gera o texto;
|Anjo Nexus|
if (Resposta válida?) then (sim)
else (não)
  |Provedores de IA|
  :DeepSeek gera o texto;
  |Anjo Nexus|
  if (Resposta válida?) then (sim)
  else (não)
    |Provedores de IA|
    :Groq gera o texto;
    |Anjo Nexus|
    if (Resposta válida?) then (sim)
    else (não)
      :Gerar texto pelo motor\ndeterminístico local;
    endif
  endif
endif
:Gravar minuta na próxima versão\n(origem = ia, modelo usado, autor);
:Exibir texto no editor;

|Consultor|
while (Quer alterar o texto?) is (sim)
  :Editar no editor;
  :Salvar;
  |Anjo Nexus|
  :Gravar nova versão\n(origem = manual, versão + 1,\nparent = versão anterior);
  note right: A versão anterior\nnão é alterada.
  |Consultor|
endwhile (não)

switch (Próxima ação?)
case (copiar)
  :Copiar o texto\npara a área de transferência;
case (exportar)
  :Escolher DOCX ou PDF;
  |Anjo Nexus|
  :Gerar arquivo da versão aberta\n(OpenXML ou Dompdf);
  |Consultor|
  :Baixar arquivo;
case (encerrar)
endswitch
stop
@enduml
```

## Código Mermaid

O losango "fusão" representa o nó de junção da UML, onde os quatro caminhos da cascata voltam a um único fluxo.

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart TB
    %% Cada subgrafo representa uma raia. Losango = decisão; o losango "fusão" junta caminhos.
    Inicio((" "))

    subgraph C1["Consultor"]
        A1["Selecionar startup ativa"]
        A2["Escolher processo do Kanban (card ligado a um edital)"]
        A3["Escrever a ideia do projeto (mínimo de 15 caracteres)"]
        A4["Pedir geração da minuta"]
    end

    subgraph S1["Anjo Nexus"]
        D1{"Assinatura ativa e permissão minutas.gerenciar?"}
        B1["Recusar com 403"]
        D2{"Ainda há crédito de minutas por IA no mês?"}
        B2["Informar limite atingido e sugerir upgrade"]
        B3["Montar contexto com dados da startup, do edital e a ideia"]
    end

    subgraph IA["Provedores de IA"]
        P1["Gemini gera o texto"]
        P2["DeepSeek gera o texto"]
        P3["Groq gera o texto"]
    end

    subgraph S2["Anjo Nexus"]
        R1{"Resposta válida?"}
        R2{"Resposta válida?"}
        R3{"Resposta válida?"}
        B4["Gerar texto pelo motor determinístico local"]
        M1{"fusão"}
        B5["Gravar minuta na próxima versão (origem = ia, modelo usado, autor)"]
        B6["Exibir texto no editor"]
    end

    subgraph C2["Consultor"]
        D3{"Quer alterar o texto?"}
        A5["Editar no editor e salvar"]
        D4{"Próxima ação?"}
        A6["Copiar o texto para a área de transferência"]
        A7["Escolher DOCX ou PDF"]
        A8["Baixar arquivo"]
    end

    subgraph S3["Anjo Nexus"]
        B7["Gravar nova versão (origem = manual, versão + 1, parent = versão anterior)"]
        B8["Gerar arquivo da versão aberta (OpenXML ou Dompdf)"]
    end

    Fim1@{ shape: fr-circ, label: " " }
    Fim2@{ shape: fr-circ, label: " " }
    Fim3@{ shape: fr-circ, label: " " }

    Inicio --> A1 --> A2 --> A3 --> A4 --> D1
    D1 -- "não" --> B1 --> Fim1
    D1 -- "sim" --> D2
    D2 -- "não" --> B2 --> Fim2
    D2 -- "sim" --> B3 --> P1 --> R1
    R1 -- "sim" --> M1
    R1 -- "não" --> P2 --> R2
    R2 -- "sim" --> M1
    R2 -- "não" --> P3 --> R3
    R3 -- "sim" --> M1
    R3 -- "não" --> B4 --> M1
    M1 --> B5 --> B6 --> D3
    D3 -- "sim" --> A5 --> B7 --> D3
    D3 -- "não" --> D4
    D4 -- "copiar" --> A6 --> Fim3
    D4 -- "exportar" --> A7 --> B8 --> A8 --> Fim3
    D4 -- "encerrar" --> Fim3

    classDef inicial fill:#000,stroke:#000
    class Inicio inicial
```

## Justificativa da modelagem

### Por que estas raias

| Raia | Por quê |
|---|---|
| Consultor | Escolhe o contexto, escreve a ideia, edita e exporta. |
| Anjo Nexus | Valida acesso e cota, monta o contexto, decide a cascata e grava as versões. |
| Provedores de IA | Três serviços externos, numa raia só, porque fazem o mesmo papel. A ordem entre eles é decisão do Anjo Nexus, por isso as decisões "Resposta válida?" ficam na raia do sistema. |

### Por que cada decisão existe

| Decisão | Onde está no código |
|---|---|
| Assinatura ativa e permissão `minutas.gerenciar`? | O middleware `check.pagamento` protege todo o grupo `/minutas`; `MinutaController::gerar` testa `temPermissao(MINUTAS_GERENCIAR)`. |
| Ainda há crédito de minutas por IA no mês? | `MinutaLimitService::obterConsumoMinutas`: conta as minutas com `origem = ia` do mês, **inclusive as excluídas** (`withTrashed`). Se acabou, devolve `LIMITE_MINUTAS_ATINGIDO`. |
| Resposta válida? (três vezes) | `MinutaAiService::gerarMinuta`: Gemini → DeepSeek → Groq. Em cada provedor, a chave é sorteada entre as configuradas. |
| Quer alterar o texto? | Laço de edição: cada "Salvar" chama `PUT /minutas/{id}`. |
| Próxima ação? | Copiar (`copiarMinuta` no front), exportar (`exportar-docx` ou `exportar-pdf`) ou só sair. |

### Por que a cascata termina num motor local

Se os três provedores falharem (limite de uso, chave inválida, fora do ar), o sistema ainda entrega um texto montado por modelo fixo (`gerarMinutaFallback`) e grava "Motor Determinístico Local" em `modelo_ia_usado`. O fluxo nunca termina em erro por falta de IA. Por isso não há saída de erro depois do Groq.

### Por que editar gera nova versão em vez de alterar

`MinutaController::update` cria outra linha com `versao` seguinte, `origem = manual` e `parent_minuta_id` apontando para a anterior. Assim:

- o histórico fica completo, mostrando quem escreveu cada versão (`autor_nome`) e com qual modelo;
- versões manuais **não** consomem crédito, porque a cota conta só `origem = ia`.

A nota no diagrama deixa explícito que a versão anterior continua intacta.

### Por que "Próxima ação?" é decisão e não paralelismo

Copiar, exportar e sair são alternativas escolhidas pelo usuário, não atividades simultâneas. Por isso foi usado `switch` (decisão) e não `fork` (barra de paralelismo).

### O que não aparece

- **Transmissão em tempo real (streaming)**: o texto chega inteiro, numa resposta só.
- **Pedido do pitch**: o pitch da startup já entra no contexto automaticamente. O usuário só escreve a ideia do projeto.
