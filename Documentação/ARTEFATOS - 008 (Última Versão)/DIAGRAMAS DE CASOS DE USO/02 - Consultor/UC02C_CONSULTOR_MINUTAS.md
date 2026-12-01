# UC02C — Consultor: minutas de proposta

Parte C do ator Consultor. A minuta é o rascunho da proposta que a startup vai submeter ao edital. Ela é gerada por IA e depois evolui em versões.

## Código PlantUML

```plantuml
@startuml UC02C_Consultor_Minutas
skinparam monochrome true
skinparam shadowing false
skinparam actorStyle stick
skinparam packageStyle rectangle
skinparam defaultFontName Arial
left to right direction
title Anjo Nexus - Consultor (parte C): minutas de proposta

actor "Consultor" as Consultor
actor "Provedores de IA\n(Gemini, DeepSeek, Groq)" as IA <<sistema>>

rectangle "Anjo Nexus" {
  usecase "UC35 Gerar minuta com IA" as UC35
  usecase "UC36 Consultar minutas\ne versões\n--\npontos de extensão:\neditar\nexportar\nexcluir" as UC36
  usecase "UC37 Editar minuta e\nsalvar nova versão" as UC37
  usecase "UC38 Exportar minuta\n(DOCX ou PDF)" as UC38
  usecase "UC39 Excluir versão\nde minuta" as UC39
}

Consultor -- UC35
Consultor -- UC36
UC37 ..> UC36 : <<extend>>
UC38 ..> UC36 : <<extend>>
UC39 ..> UC36 : <<extend>>

UC35 -- IA
note "{requer minutas.gerenciar}" as N1
N1 .. UC35
N1 .. UC37
N1 .. UC39

note right of UC35
  {cota mensal de minutas por IA do plano}
  Se todos os provedores falharem,
  usa o motor determinístico local.
end note
@enduml
```

## Código Mermaid

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart LR
    Consultor["«ator»<br/>Consultor"]
    IA["«sistema»<br/>Provedores de IA<br/>(Gemini, DeepSeek, Groq)"]

    subgraph Sistema["Anjo Nexus"]
        UC35(["UC35 Gerar minuta com IA<br/>{requer minutas.gerenciar}<br/>{cota mensal do plano}"])
        UC36(["UC36 Consultar minutas e versões<br/>pontos de extensão: editar, exportar, excluir"])
        UC37(["UC37 Editar minuta e salvar nova versão<br/>{requer minutas.gerenciar}"])
        UC38(["UC38 Exportar minuta (DOCX ou PDF)"])
        UC39(["UC39 Excluir versão de minuta<br/>{requer minutas.gerenciar}"])
    end

    Consultor --- UC35
    Consultor --- UC36

    UC37 -. "«extend»" .-> UC36
    UC38 -. "«extend»" .-> UC36
    UC39 -. "«extend»" .-> UC36

    UC35 --- IA
```

## Justificativa da modelagem

### Por que cada caso de uso existe

| Caso de uso | Por que existe | Onde está no código |
|---|---|---|
| UC35 Gerar minuta com IA | O consultor escolhe um processo (card do Kanban da startup, vinculado a um edital), escreve a ideia do projeto (mínimo 15 caracteres) e pede a geração. O sistema confere a cota mensal, monta o contexto com dados da startup e do edital e chama os provedores em cascata (Gemini → DeepSeek → Groq → motor determinístico local). | `POST /minutas/gerar` → `MinutaController::gerar`, `MinutaLimitService`, `MinutaAiService::gerarMinuta` |
| UC36 Consultar minutas e versões | Lista as minutas da consultoria, abre uma minuta e mostra a cadeia de versões. É o ponto de partida das outras ações. | `GET /minutas`, `GET /minutas/{id}` |
| UC37 Editar minuta e salvar nova versão | Salvar a edição **não sobrescreve**: cria outra linha com `versao` seguinte, `origem = manual` e `parent_minuta_id` apontando para a anterior. O texto também pode ser copiado com um clique. | `PUT /minutas/{id}` → `MinutaController::update`; `copiarMinuta()` em `minutas.js` |
| UC38 Exportar minuta (DOCX ou PDF) | Gera o arquivo Word com OpenXML via `ZipArchive` e o PDF com Dompdf em A4. | `GET /minutas/{id}/exportar-docx`, `GET /minutas/{id}/exportar-pdf`, `DocumentExportService` |
| UC39 Excluir versão de minuta | Exclusão lógica. A versão excluída continua contando no consumo do mês e o número dela não é reaproveitado. | `DELETE /minutas/{id}` |

### Por que cada relacionamento é desse tipo

- **UC37, UC38 e UC39 `<<extend>>` UC36**: os três só começam depois que o consultor abriu uma minuta na consulta, e todos são opcionais. O UC36 declara os três pontos de extensão.
- **UC35 associado diretamente ao Consultor**: gerar é um objetivo próprio e não depende de abrir uma minuta existente.
- **UC35 — Provedores de IA**: é o único caso de uso que chama IA. Editar, exportar e excluir trabalham só com o banco.
- **Por que não há `<<include>>` "Inserir pitch"**: na versão anterior, a geração incluía revisar o pitch da startup. No código atual, o campo obrigatório é `ideia_projeto`, digitado na hora. O pitch da startup entra no contexto automaticamente, sem passo do usuário.
- **Por que não há "Verificar cota" como caso de uso**: é uma regra do UC35, mostrada na nota de restrição. Quando a cota acaba, o sistema recusa com o código `LIMITE_MINUTAS_ATINGIDO` e o front mostra a sugestão de upgrade.

### Por que as notas de permissão estão nesses casos de uso

O `MinutaController` testa `Permissao::MINUTAS_GERENCIAR` em `gerar`, `update` e `destroy`. Consultar e exportar não testam permissão, por isso UC36 e UC38 não têm a nota. Todas as rotas `/minutas` ficam no grupo `check.pagamento`, então exigem assinatura ativa. Isso vale para o ator inteiro e está na descrição dos casos de uso.

### O que não foi modelado

- `POST /ia/match-editais` existe, mas o front não usa. Não virou caso de uso.
- A geração não é transmitida em tempo real (sem streaming). O front espera a resposta completa.
