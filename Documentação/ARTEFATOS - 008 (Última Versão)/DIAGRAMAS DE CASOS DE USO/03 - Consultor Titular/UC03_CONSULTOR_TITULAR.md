# UC03 — Casos de uso exclusivos do Consultor Titular

O titular herda todos os casos de uso do Consultor (UC02A a UC02D). Este diagrama mostra só o que **apenas ele** pode fazer: cuidar da assinatura e encerrar a conta. No código, essas rotas testam `isOwner()` diretamente, e a permissão `assinatura.gerenciar` não pode ser delegada.

## Código PlantUML

```plantuml
@startuml UC03_Consultor_Titular
skinparam monochrome true
skinparam shadowing false
skinparam actorStyle stick
skinparam packageStyle rectangle
skinparam defaultFontName Arial
left to right direction
title Anjo Nexus - Casos de uso exclusivos do Consultor Titular

actor "Consultor" as Consultor
actor "Consultor Titular" as Titular
actor "Gateway AbacatePay" as Abacate <<sistema>>

Titular -up-|> Consultor

rectangle "Anjo Nexus" {
  usecase "UC46 Visualizar assinatura\ne consumo de cotas\n--\npontos de extensão:\nrenovar\nalterar forma de pagamento\ncancelar downgrade" as UC46
  usecase "UC47 Renovar assinatura" as UC47
  usecase "UC48 Alterar forma\nde pagamento" as UC48
  usecase "UC49 Simular troca\nde plano" as UC49
  usecase "UC50 Trocar plano\n(upgrade ou downgrade)" as UC50
  usecase "UC51 Cancelar downgrade\nagendado" as UC51
  usecase "UC52 Cancelar conta\n(exclusão LGPD)" as UC52
}

Titular -- UC46
Titular -- UC50
Titular -- UC52
UC47 ..> UC46 : <<extend>>\n[faltam 5 dias ou menos\nou assinatura vencida]
UC48 ..> UC46 : <<extend>>
UC51 ..> UC46 : <<extend>>\n[há downgrade agendado]
UC50 ..> UC49 : <<include>>

UC47 -- Abacate
UC48 -- Abacate
UC50 -- Abacate
note bottom of UC52
  {exige senha atual e
  ciência LGPD expressa}
end note
@enduml
```

## Código Mermaid

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart LR
    Consultor["«ator»<br/>Consultor"]
    Titular["«ator»<br/>Consultor Titular"]
    Abacate["«sistema»<br/>Gateway AbacatePay"]

    Titular -- "generalização" --> Consultor

    subgraph Sistema["Anjo Nexus"]
        UC46(["UC46 Visualizar assinatura e consumo de cotas<br/>pontos de extensão: renovar,<br/>alterar forma de pagamento, cancelar downgrade"])
        UC47(["UC47 Renovar assinatura"])
        UC48(["UC48 Alterar forma de pagamento"])
        UC49(["UC49 Simular troca de plano"])
        UC50(["UC50 Trocar plano (upgrade ou downgrade)"])
        UC51(["UC51 Cancelar downgrade agendado"])
        UC52(["UC52 Cancelar conta (exclusão LGPD)<br/>{exige senha atual e ciência LGPD}"])
    end

    Titular --- UC46
    Titular --- UC50
    Titular --- UC52

    UC47 -. "«extend» [faltam 5 dias ou menos ou assinatura vencida]" .-> UC46
    UC48 -. "«extend»" .-> UC46
    UC51 -. "«extend» [há downgrade agendado]" .-> UC46
    UC50 -. "«include»" .-> UC49

    UC47 --- Abacate
    UC48 --- Abacate
    UC50 --- Abacate
```

## Justificativa da modelagem

### Por que cada caso de uso existe

| Caso de uso | Por que existe | Onde está no código |
|---|---|---|
| UC46 Visualizar assinatura e consumo de cotas | Tela "Minha Assinatura": plano, forma de pagamento, vencimento, dias restantes, uso de startups, membros, minutas do mês e armazenamento. | `GET /assinatura/atual`, `GET /assinatura/consumo` |
| UC47 Renovar assinatura | Gera cobrança de mais 30 dias. Com assinatura ativa, só é liberada quando faltam 5 dias ou menos; o pagamento soma 30 dias ao vencimento atual, sem perder os dias restantes. | `POST /assinatura/renovar`; soma dos dias no `WebhookController` |
| UC48 Alterar forma de pagamento | Troca entre PIX e cartão. Se a conta não está ativa, já gera a cobrança com a nova forma. | `POST /assinatura/atualizar-forma-pagamento` |
| UC49 Simular troca de plano | Calcula, sem gravar nada, o tipo da troca, os dias restantes, o crédito em dias extras, o valor a pagar e os impedimentos de cota. | `GET /assinatura/simular-troca` → `TrocaPlanoService::simular` |
| UC50 Trocar plano | **Upgrade**: gera cobrança do plano novo; quando paga, o ciclo passa a ter 30 dias mais os dias extras do crédito. **Downgrade**: não cobra, fica agendado (`plano_agendado_id`) e é aplicado no vencimento; é recusado se o uso atual passar das cotas do plano menor. | `POST /assinatura/trocar-plano` → `TrocaPlanoService::trocar` |
| UC51 Cancelar downgrade agendado | Desfaz o agendamento antes do vencimento. | `DELETE /assinatura/downgrade-agendado` |
| UC52 Cancelar conta (exclusão LGPD) | Exige a senha atual e a confirmação de ciência. Revoga os tokens de todos os membros e apaga fisicamente agência, usuários, startups, Kanban, minutas, favoritos e alertas numa transação. O registro de aceite dos termos é preservado só pelo prazo legal. | `DELETE/POST /conta/cancelar` → `AuthController::cancelarConta` |

### Por que cada relacionamento é desse tipo

- **Generalização Titular → Consultor**: repete a do diagrama UC00 para lembrar que o titular também executa tudo do Consultor.
- **UC47 `<<extend>>` UC46 [faltam 5 dias ou menos ou assinatura vencida]**: o botão de renovar fica na tela da assinatura e só aparece nessa condição. O controller devolve 422 se a assinatura ativa tiver mais de 5 dias.
- **UC48 `<<extend>>` UC46**: trocar a forma de pagamento é opcional, a partir da mesma tela.
- **UC51 `<<extend>>` UC46 [há downgrade agendado]**: o botão só existe se `plano_agendado_id` estiver preenchido.
- **UC50 `<<include>>` UC49**: o `trocar` sempre recalcula a simulação (`resumo()`) antes de agir e recusa com 409 se o tipo mudou desde a simulação. A simulação é obrigatória e reaproveitada = `include`.
- **UC50 associado diretamente ao titular**: a troca de plano tem tela própria (`selecionar-plano.html`), não é só um botão da tela de assinatura.
- **Gateway AbacatePay em UC47, UC48 e UC50**: os três chamam `AbacatePayService::gerarCobranca`. No UC50, só o upgrade cobra.
- **Nota em UC52**: a regra de reautenticação está no fluxo principal, não é um caso de uso à parte.

### O que não aparece e por quê

- **Gerar cobrança da assinatura (UC05)**: o UC05 do Visitante descreve a primeira cobrança do cadastro. Aqui, cada caso de uso chama o gateway com parâmetros próprios (renovação, nova forma, upgrade com dias extras). Ligar tudo ao UC05 sugeriria um único fluxo.
- **Pró-rata cobrando a diferença**: não existe. O upgrade cobra o preço cheio do plano novo e converte o valor dos dias restantes em dias extras.
