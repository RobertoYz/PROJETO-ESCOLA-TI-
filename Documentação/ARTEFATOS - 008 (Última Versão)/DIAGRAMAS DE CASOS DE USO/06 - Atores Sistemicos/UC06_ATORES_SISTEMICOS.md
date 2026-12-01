# UC06 — Casos de uso iniciados por sistemas

Nem todo caso de uso começa com uma pessoa. Aqui estão os que começam pelo **cron da hospedagem** (que chama `php artisan schedule:run` a cada minuto) e pelo **AbacatePay** (que chama o webhook quando um pagamento muda de situação).

## Código PlantUML

```plantuml
@startuml UC06_Atores_Sistemicos
skinparam monochrome true
skinparam shadowing false
skinparam actorStyle stick
skinparam packageStyle rectangle
skinparam defaultFontName Arial
left to right direction
title Anjo Nexus - Casos de uso iniciados por sistemas (Agendador e Gateway)

actor "Agendador (Cron)" as Cron <<sistema>>
actor "Gateway AbacatePay" as Abacate <<sistema>>
actor "Portais de Fomento\n(FINEP e FAPs)" as Portais <<sistema>>
actor "Servidor SMTP" as Smtp <<sistema>>

rectangle "Anjo Nexus" {
  usecase "UC65 Sincronizar radares\nde editais" as UC65
  usecase "UC64 Capturar e gravar\neditais da fonte" as UC64
  usecase "UC66 Processar ciclo\nde assinaturas" as UC66
  usecase "UC67 Aplicar downgrades\nagendados" as UC67
  usecase "UC68 Limpar verificações\nde e-mail vencidas" as UC68
  usecase "UC69 Expurgar aceites de\ntermos vencidos" as UC69
  usecase "UC70 Limpar arquivos\npendentes do Kanban" as UC70
  usecase "UC71 Processar confirmação\nde pagamento" as UC71
}

Cron -- UC65
Cron -- UC66
Cron -- UC67
Cron -- UC68
Cron -- UC69
Cron -- UC70
Abacate -- UC71
UC65 ..> UC64 : <<include>>
UC64 -- Portais
UC66 -- Smtp
note right of Cron
  Horários (routes/console.php):
  02:55 UC67 | 03:00 UC66 | 03:10 UC68
  03:25 UC69 | 03:30 a 05:30 UC65
  (uma fonte a cada 15 min) | de hora em hora UC70
end note

note bottom of UC71
  {aceito só com o segredo do
  webhook correto (hash_equals)}
end note
@enduml
```

## Código Mermaid

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart LR
    Cron["«sistema»<br/>Agendador (Cron)"]
    Abacate["«sistema»<br/>Gateway AbacatePay"]
    Portais["«sistema»<br/>Portais de Fomento<br/>(FINEP e FAPs)"]
    Smtp["«sistema»<br/>Servidor SMTP"]

    subgraph Sistema["Anjo Nexus"]
        UC65(["UC65 Sincronizar radares de editais<br/>03:30 a 05:30, uma fonte a cada 15 min"])
        UC64(["UC64 Capturar e gravar editais da fonte"])
        UC66(["UC66 Processar ciclo de assinaturas<br/>03:00"])
        UC67(["UC67 Aplicar downgrades agendados<br/>02:55"])
        UC68(["UC68 Limpar verificações de e-mail vencidas<br/>03:10"])
        UC69(["UC69 Expurgar aceites de termos vencidos<br/>03:25"])
        UC70(["UC70 Limpar arquivos pendentes do Kanban<br/>de hora em hora"])
        UC71(["UC71 Processar confirmação de pagamento<br/>{segredo do webhook obrigatório}"])
    end

    Cron --- UC65
    Cron --- UC66
    Cron --- UC67
    Cron --- UC68
    Cron --- UC69
    Cron --- UC70
    Abacate --- UC71

    UC65 -. "«include»" .-> UC64
    UC64 --- Portais
    UC66 --- Smtp
```

## Justificativa da modelagem

### Por que o Agendador e o AbacatePay são atores primários

Na UML, ator é qualquer entidade externa que interage com o sistema, pessoa ou não. O cron e o gateway ficam fora do Anjo Nexus e **iniciam** a interação, então são atores primários desses casos de uso. Sem eles, as regras de vencimento, expurgo e confirmação de pagamento ficariam sem dono nos diagramas.

### Por que cada caso de uso existe

| Caso de uso | Por que existe | Onde está no código |
|---|---|---|
| UC64 Capturar e gravar editais da fonte | Roda o spider da fonte (Roach PHP), limpa o texto e grava com `updateOrCreate` pela chave `external_id` (id do portal ou hash de título e link). Não duplica editais. | `app/Spiders/*`, `SalvarNoBancoProcessor`, `LimpaTextoTrait` |
| UC65 Sincronizar radares de editais | Roda o UC64 para as 9 fontes, uma a cada 15 minutos, das 03:30 às 05:30, sem sobreposição (`withoutOverlapping`). O escalonamento evita picos de memória na hospedagem compartilhada. | `routes/console.php`, `editais:sync --fonte=` |
| UC66 Processar ciclo de assinaturas | (1) Avisa por e-mail quando faltam 5 dias ou menos. (2) Entre o vencimento e 2 dias depois: carência, com acesso mantido e e-mail de alerta. (3) Depois de 2 dias: suspende. (4) Depois de 30 dias vencida, ou 3 dias sem nunca ter pago: apaga a consultoria em cascata. (5) Apaga de vez startups excluídas há mais de 30 dias. | `assinaturas:processar-ciclo` → `ProcessarCicloAssinaturas` |
| UC67 Aplicar downgrades agendados | No vencimento, troca para o plano agendado pelo UC50, se o uso ainda couber nas cotas. | `assinaturas:processar-downgrades` → `TrocaPlanoService::aplicarDowngradeVencido` |
| UC68 Limpar verificações de e-mail vencidas | Apaga pedidos de código de cadastro consumidos ou vencidos há mais de 24 horas. | `auth:limpar-verificacoes-email` (em `routes/console.php`) |
| UC69 Expurgar aceites de termos vencidos | Apaga registros de aceite cuja retenção legal acabou (padrão de 5 anos após o encerramento), exceto os marcados para preservação excepcional. | `termos:expurgar-aceites-vencidos` |
| UC70 Limpar arquivos pendentes do Kanban | Apaga do disco os arquivos de cards excluídos, que ficaram na fila `kanban_exclusoes_pendentes`. | `ArmazenamentoKanbanService::limparPendencias` |
| UC71 Processar confirmação de pagamento | Confere o segredo do webhook. Se o pagamento foi aprovado: ativa a conta, soma 30 dias (ou 30 + dias extras, no upgrade) e aplica o plano do upgrade. Se foi cancelado: suspende. | `POST /webhook/abacatepay` → `WebhookController`, `AbacatePayAdapter::deWebhookPayload` |

### Por que cada relacionamento é desse tipo

- **UC65 `<<include>>` UC64**: a sincronização agendada sempre executa a captura. O mesmo UC64 é incluído pelo UC63 (sincronização manual do Administrador Global). Um caso de uso incluído por dois outros é o uso típico do `include`: evita descrever a captura duas vezes.
- **UC64 — Portais de Fomento**: é quem de fato acessa os sites externos.
- **UC66 — Servidor SMTP**: o comando envia os e-mails de vencimento próximo e de carência.
- **Sem `<<include>>` entre UC66 e UC67**: são comandos independentes, com horários próprios (02:55 e 03:00). O downgrade roda antes para que o ciclo das 03:00 já veja o plano novo.
- **Nota com horários no Agendador**: o horário faz parte do requisito (as tarefas foram escalonadas de propósito), mas não muda o comportamento do caso de uso. Por isso ficou em nota, não no nome.
- **Nota no UC71**: o `hash_equals` com o segredo configurado é a única proteção da rota pública. É uma restrição importante do caso de uso.

### O que existe no código mas não foi modelado como caso de uso

| Item | Motivo |
|---|---|
| `editais:processar-pdfs` (extrai do PDF a lista de documentos exigidos, prazo e orçamento por regex) | Não está agendado. Só roda se alguém executar o comando no servidor. Fica registrado na especificação como recurso operacional. |
| Job `AnalyzeEditalWithIA` e `DeepSeekService` | Só são chamados pelo comando de teste `TestJob`. Não fazem parte de nenhum fluxo real. |
| Evento `CardMovedToProposal` | É disparado, mas não tem listener. |
| Alertas de compatibilidade e de prazo | São gerados quando o front chama `/verificar` (UC19 e UC20), não pelo cron. |
