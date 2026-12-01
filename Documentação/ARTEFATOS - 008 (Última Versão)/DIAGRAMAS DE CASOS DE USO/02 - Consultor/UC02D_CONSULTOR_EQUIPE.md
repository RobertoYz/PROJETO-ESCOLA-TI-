# UC02D — Consultor: gestão da equipe

Parte D do ator Consultor. Por padrão, só o titular gerencia a equipe. Mas a permissão `equipe.gerenciar` é **delegável**, então o caso de uso pertence ao ator Consultor, com restrição, e não exclusivamente ao Consultor Titular.

## Código PlantUML

```plantuml
@startuml UC02D_Consultor_Equipe
skinparam monochrome true
skinparam shadowing false
skinparam actorStyle stick
skinparam packageStyle rectangle
skinparam defaultFontName Arial
left to right direction
title Anjo Nexus - Consultor (parte D): gestão da equipe

actor "Consultor" as Consultor
actor "Servidor SMTP" as Smtp <<sistema>>

rectangle "Anjo Nexus" {
  usecase "UC40 Consultar equipe\ne cota de membros\n--\npontos de extensão:\nalterar permissões\nativar/inativar\nreenviar convite\nremover" as UC40
  usecase "UC41 Convidar consultor" as UC41
  usecase "UC42 Alterar permissões\nde membro" as UC42
  usecase "UC43 Ativar ou inativar\nmembro" as UC43
  usecase "UC44 Reenviar convite" as UC44
  usecase "UC45 Remover membro" as UC45
}

Consultor -- UC40
Consultor -- UC41
UC42 ..> UC40 : <<extend>>
UC43 ..> UC40 : <<extend>>
UC44 ..> UC40 : <<extend>>\n[convite pendente]
UC45 ..> UC40 : <<extend>>

UC41 -- Smtp
UC44 -- Smtp
note "{requer equipe.gerenciar}\n{titular e o próprio usuário não podem ser alvo}\n{quem não é titular só delega permissões que tem\ne não concede equipe.gerenciar}" as N1
N1 .. UC40
N1 .. UC41

note bottom of UC41
  {cota de membros do plano}
end note
@enduml
```

## Código Mermaid

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart LR
    Consultor["«ator»<br/>Consultor"]
    Smtp["«sistema»<br/>Servidor SMTP"]

    subgraph Sistema["Anjo Nexus"]
        UC40(["UC40 Consultar equipe e cota de membros<br/>{requer equipe.gerenciar}<br/>pontos de extensão: alterar permissões,<br/>ativar/inativar, reenviar convite, remover"])
        UC41(["UC41 Convidar consultor<br/>{requer equipe.gerenciar}<br/>{cota de membros do plano}"])
        UC42(["UC42 Alterar permissões de membro"])
        UC43(["UC43 Ativar ou inativar membro"])
        UC44(["UC44 Reenviar convite"])
        UC45(["UC45 Remover membro"])
    end

    Consultor --- UC40
    Consultor --- UC41

    UC42 -. "«extend»" .-> UC40
    UC43 -. "«extend»" .-> UC40
    UC44 -. "«extend» [convite pendente]" .-> UC40
    UC45 -. "«extend»" .-> UC40

    UC41 --- Smtp
    UC44 --- Smtp
```

## Justificativa da modelagem

### Por que cada caso de uso existe

| Caso de uso | Por que existe | Onde está no código |
|---|---|---|
| UC40 Consultar equipe e cota de membros | Lista os membros com status e permissões, e mostra quantos assentos o plano ainda permite. | `GET /equipe` → `EquipeService::listarMembros`, `obterResumoCotaEquipe` |
| UC41 Convidar consultor | Cria o usuário com `status = pendente` e as permissões escolhidas, gera um token de link e um PIN de 6 dígitos válidos por 48 horas e envia o link por e-mail. O PIN aparece só para quem convidou, que o repassa por outro canal. A cota é verificada com bloqueio da linha da agência (`lockForUpdate`). | `POST /equipe` → `EquipeService::convidar` |
| UC42 Alterar permissões de membro | Troca a lista de permissões delegadas. | `PUT /equipe/{id}/permissoes` |
| UC43 Ativar ou inativar membro | Inativar revoga na hora todos os tokens do membro. Reativar consome de novo um assento e passa pela verificação de cota. | `PATCH /equipe/{id}/status` |
| UC44 Reenviar convite | Gera novo PIN, renova os 48 horas e zera as tentativas. Só vale para convite pendente. | `POST /equipe/{id}/reenviar-convite` |
| UC45 Remover membro | Revoga tokens, apaga pedidos de recuperação de senha e exclui o usuário. | `DELETE /equipe/{id}` → `EquipeService::remover` |

### Por que cada relacionamento é desse tipo

- **UC42, UC43, UC44 e UC45 `<<extend>>` UC40**: todas são ações feitas sobre um membro escolhido na lista. Sem abrir a lista não há alvo, e nenhuma delas é obrigatória.
- **UC44 com guarda [convite pendente]**: `reenviarConvite` recusa membros que já ativaram a conta.
- **UC41 associado direto ao ator**: convidar não depende de escolher um membro existente.
- **Servidor SMTP em UC41 e UC44**: os dois chamam `dispararEmailConviteBestEffort`. É "best effort": se o e-mail falhar, o convite continua válido e o link pode ser copiado na tela.

### Por que as notas de restrição

Elas resumem a `EquipePolicy`:

1. `viewAny` e `create` exigem ser titular ou ter `equipe.gerenciar`.
2. `manageMember` impede agir sobre si mesmo e sobre o titular. Quem não é titular também não pode agir sobre outro membro que tenha `equipe.gerenciar`.
3. `assignPermissions` nunca concede `assinatura.gerenciar`. Quem não é titular não concede `equipe.gerenciar` e só repassa permissões que ele próprio tem (anti-delegação transitiva).

Uma nota UML de restrição registra essas regras sem inventar atores para cada combinação de permissões.

### Por que não está no diagrama do Consultor Titular

Se os casos de uso estivessem só no titular, o diagrama diria que um consultor com `equipe.gerenciar` não pode convidar ninguém, e o código permite. Como o titular herda do Consultor, ele continua executando todos esses casos de uso.

### Mudança em relação à versão anterior

A versão anterior tinha "Criar perfil de acesso secundário" e o titular definia a senha do membro. Agora o membro define a própria senha ao ativar o convite (UC11, no diagrama do Visitante). O titular nunca conhece a senha.
