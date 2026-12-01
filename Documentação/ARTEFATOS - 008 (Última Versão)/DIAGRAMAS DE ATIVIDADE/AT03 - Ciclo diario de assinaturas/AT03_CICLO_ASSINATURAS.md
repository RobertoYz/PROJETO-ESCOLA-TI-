# AT03 — Ciclo diário de assinaturas

Detalha os casos de uso UC66 (processar ciclo de assinaturas) e UC67 (aplicar downgrades agendados), executados pelo Agendador toda madrugada. É aqui que ficam as regras de vigência: aviso de 5 dias, carência de 2 dias, suspensão e expurgo.

## Código PlantUML

As `partition` agrupam as fases do comando `assinaturas:processar-ciclo`, na mesma ordem do código.

```plantuml
@startuml AT03_Ciclo_Assinaturas
skinparam monochrome true
skinparam shadowing false
skinparam defaultFontName Arial
title Anjo Nexus - Atividade AT03: ciclo diário de assinaturas (cron)

|Agendador (Cron)|
start
:02:55 - disparar\nassinaturas:processar-downgrades;

|Anjo Nexus|
while (Há agência com downgrade agendado\ne assinatura vencida?) is (sim)
  if (Uso atual cabe nas cotas\ndo plano agendado?) then (sim)
    :Trocar plano_id pelo plano agendado;
  else (não)
    :Registrar aviso no log\n(downgrade cancelado);
  endif
  :Limpar plano_agendado_id;
endwhile (não)

|Agendador (Cron)|
:03:00 - disparar\nassinaturas:processar-ciclo;

|Anjo Nexus|
partition "Fase 0 - aviso preventivo" {
  while (Há agência ativa vencendo em até 5 dias\ne ainda sem aviso?) is (sim)
    :Enviar e-mail de vencimento próximo\nao titular;
    :Marcar alerta_vencimento_proximo_enviado_em;
  endwhile (não)
}

partition "A - contas que nunca pagaram" {
  while (Há agência pendente, sem vencimento,\ncriada há 3 dias ou mais?) is (sim)
    :Excluir agência e dependentes\nem cascata (exclusão física);
  endwhile (não)
}

partition "B - contas que já pagaram" {
  while (Há agência com assinatura vencida?) is (sim)
    if (Vencida há mais de 30 dias?) then (sim)
      :Excluir agência e dependentes\nem cascata (exclusão física);
    elseif (Vencida há mais de 2 dias?) then (sim)
      :Mudar status_pagamento para suspenso;
    else (carência: até 2 dias)
      if (Alerta de carência já enviado?) then (não)
        :Enviar e-mail de carência ao titular;
        :Marcar alerta_falha_pagamento_enviado_em;
      else (sim)
      endif
    endif
  endwhile (não)
}

partition "C - limpeza LGPD" {
  :Apagar fisicamente startups excluídas\nlogicamente há mais de 30 dias;
}

:Registrar totais no log do comando;
stop
@enduml
```

## Código Mermaid

As partições viraram subgrafos. Os laços `while` aparecem como decisões com uma seta voltando para elas.

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart TB
    Inicio((" "))

    subgraph R1["Agendador (Cron)"]
        T1["02:55 - disparar assinaturas:processar-downgrades"]
    end

    subgraph S1["Anjo Nexus - downgrades agendados"]
        L1{"Há agência com downgrade agendado e assinatura vencida?"}
        D1{"Uso atual cabe nas cotas do plano agendado?"}
        A1["Trocar plano_id pelo plano agendado"]
        A2["Registrar aviso no log (downgrade cancelado)"]
        A3["Limpar plano_agendado_id"]
    end

    subgraph R2["Agendador (Cron)"]
        T2["03:00 - disparar assinaturas:processar-ciclo"]
    end

    subgraph F0["Anjo Nexus - Fase 0: aviso preventivo"]
        L2{"Há agência ativa vencendo em até 5 dias e ainda sem aviso?"}
        B1["Enviar e-mail de vencimento próximo ao titular"]
        B2["Marcar alerta_vencimento_proximo_enviado_em"]
    end

    subgraph FA["Anjo Nexus - A: contas que nunca pagaram"]
        L3{"Há agência pendente, sem vencimento, criada há 3 dias ou mais?"}
        C1["Excluir agência e dependentes em cascata (exclusão física)"]
    end

    subgraph FB["Anjo Nexus - B: contas que já pagaram"]
        L4{"Há agência com assinatura vencida?"}
        D2{"Vencida há mais de 30 dias?"}
        D3{"Vencida há mais de 2 dias?"}
        E1["Excluir agência e dependentes em cascata (exclusão física)"]
        E2["Mudar status_pagamento para suspenso"]
        D4{"Alerta de carência já enviado?"}
        E3["Enviar e-mail de carência ao titular e marcar alerta_falha_pagamento_enviado_em"]
    end

    subgraph FC["Anjo Nexus - C: limpeza LGPD"]
        G1["Apagar fisicamente startups excluídas logicamente há mais de 30 dias"]
        G2["Registrar totais no log do comando"]
    end

    Fim@{ shape: fr-circ, label: " " }

    Inicio --> T1 --> L1
    L1 -- "sim" --> D1
    D1 -- "sim" --> A1 --> A3
    D1 -- "não" --> A2 --> A3
    A3 --> L1
    L1 -- "não" --> T2 --> L2
    L2 -- "sim" --> B1 --> B2 --> L2
    L2 -- "não" --> L3
    L3 -- "sim" --> C1 --> L3
    L3 -- "não" --> L4
    L4 -- "sim" --> D2
    D2 -- "sim" --> E1 --> L4
    D2 -- "não" --> D3
    D3 -- "sim" --> E2 --> L4
    D3 -- "não: carência até 2 dias" --> D4
    D4 -- "não" --> E3 --> L4
    D4 -- "sim" --> L4
    L4 -- "não" --> G1 --> G2 --> Fim

    classDef inicial fill:#000,stroke:#000
    class Inicio inicial
```

## Justificativa da modelagem

### Por que estas raias

| Raia | Por quê |
|---|---|
| Agendador (Cron) | Dispara os dois comandos nos horários de `routes/console.php`. Não decide nada, só inicia. |
| Anjo Nexus | Executa todas as regras. O servidor SMTP não ganhou raia: só recebe as mensagens. |

### Por que o downgrade vem antes do ciclo

O downgrade roda às **02:55** e o ciclo às **03:00**. Assim, quando o ciclo avaliar a agência, ela já estará no plano novo. Por isso os dois aparecem em sequência, e não em paralelo.

### Por que cada decisão existe

| Decisão | Regra | Onde está no código |
|---|---|---|
| Uso atual cabe nas cotas do plano agendado? | O downgrade é cancelado (com aviso no log) se houver mais startups ou membros do que o plano menor permite. | `TrocaPlanoService::aplicarDowngradeVencido` |
| Agência ativa vencendo em até 5 dias e ainda sem aviso? | Um aviso por ciclo, controlado por `alerta_vencimento_proximo_enviado_em`. | Fase 0 de `ProcessarCicloAssinaturas` |
| Agência pendente, sem vencimento, criada há 3 dias ou mais? | Quem se cadastrou e nunca pagou é apagado (padrão de 3 dias, configurável em `assinaturas.dias_expurgo_nunca_pago`). | Bloco A |
| Vencida há mais de 30 dias? | Expurgo legal (configurável em `assinaturas.dias_expurgo_suspensa`). | Bloco B, fase 3 |
| Vencida há mais de 2 dias? | Suspensão. O acesso é cortado pelo `CheckPagamentoAtivo`. | Bloco B, fase 2 |
| Alerta de carência já enviado? | Durante os 2 dias de carência o acesso continua; o titular recebe um único e-mail. | Bloco B, fase 1 |

### Por que a ordem das perguntas do bloco B

Primeiro "mais de 30 dias", depois "mais de 2 dias". Se a ordem fosse a inversa, uma conta vencida há 40 dias cairia em "suspender" e nunca seria apagada. A estrutura `if / elseif / else` do diagrama reproduz o `if ... continue` do código.

### Por que a carência não muda o status

Entre o vencimento e 2 dias depois, `status_pagamento` continua `ativo` e `Agencia::isPagamentoAtivo()` devolve verdadeiro, porque soma 2 dias ao vencimento. O cron só avisa. Isso protege contra atrasos do gateway ou do próprio cron.

### Por que a limpeza de startups está aqui

Startups excluídas pelo consultor ficam em exclusão lógica (UC27). O mesmo comando diário apaga de vez as que passaram de 30 dias, cumprindo a eliminação de dados sem precisar de outra tarefa agendada.
