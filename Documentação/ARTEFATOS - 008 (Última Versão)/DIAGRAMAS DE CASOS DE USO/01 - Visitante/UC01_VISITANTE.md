# UC01 — Casos de uso do Visitante

Tudo o que uma pessoa **sem token de acesso** consegue fazer. São as rotas públicas de `routes/api.php`, protegidas só por limite de requisições (`throttle`).

## Código PlantUML

```plantuml
@startuml UC01_Visitante
skinparam monochrome true
skinparam shadowing false
skinparam actorStyle stick
skinparam packageStyle rectangle
skinparam defaultFontName Arial
left to right direction
title Anjo Nexus - Casos de uso do Visitante

actor "Visitante" as Visitante
actor "Gateway AbacatePay" as Abacate <<sistema>>
actor "Servidor SMTP" as Smtp <<sistema>>

rectangle "Anjo Nexus" {
  usecase "UC01 Consultar planos\nde assinatura" as UC01
  usecase "UC02 Cadastrar consultoria" as UC02
  usecase "UC03 Confirmar e-mail\npor código" as UC03
  usecase "UC04 Aceitar Termos de Uso e\nPolítica de Privacidade" as UC04
  usecase "UC05 Gerar cobrança\nda assinatura" as UC05
  usecase "UC06 Fazer login\n--\npontos de extensão:\npagamento pendente" as UC06
  usecase "UC07 Consultar cobrança\npendente\n--\npontos de extensão:\ngerar nova cobrança\ncancelar cadastro" as UC07
  usecase "UC08 Gerar nova cobrança\nou trocar plano" as UC08
  usecase "UC09 Cancelar cadastro\npendente" as UC09
  usecase "UC10 Recuperar senha" as UC10
  usecase "UC11 Ativar convite\nde equipe" as UC11
}

Visitante -- UC01
Visitante -- UC02
Visitante -- UC06
Visitante -- UC10
Visitante -- UC11
UC02 ..> UC03 : <<include>>
UC02 ..> UC04 : <<include>>
UC02 ..> UC05 : <<include>>
UC08 ..> UC05 : <<include>>

UC07 ..> UC06 : <<extend>>\n[pagamento pendente]
UC08 ..> UC07 : <<extend>>\n[cobrança expirada\nou troca de plano]
UC09 ..> UC07 : <<extend>>\n[usuário desiste]

UC03 -- Smtp
UC10 -- Smtp
UC05 -- Abacate
UC07 -- Abacate
@enduml
```

## Código Mermaid

Notação adaptada: elipse = nó arredondado; `«include»` e `«extend»` = setas tracejadas rotuladas; associação ator–caso de uso = linha sem seta.

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart LR
    Visitante["«ator»<br/>Visitante"]
    Abacate["«sistema»<br/>Gateway AbacatePay"]
    Smtp["«sistema»<br/>Servidor SMTP"]

    subgraph Sistema["Anjo Nexus"]
        UC01(["UC01 Consultar planos de assinatura"])
        UC02(["UC02 Cadastrar consultoria"])
        UC03(["UC03 Confirmar e-mail por código"])
        UC04(["UC04 Aceitar Termos de Uso e Política de Privacidade"])
        UC05(["UC05 Gerar cobrança da assinatura"])
        UC06(["UC06 Fazer login<br/>ponto de extensão: pagamento pendente"])
        UC07(["UC07 Consultar cobrança pendente<br/>pontos de extensão: gerar nova cobrança, cancelar cadastro"])
        UC08(["UC08 Gerar nova cobrança ou trocar plano"])
        UC09(["UC09 Cancelar cadastro pendente"])
        UC10(["UC10 Recuperar senha"])
        UC11(["UC11 Ativar convite de equipe"])
    end

    Visitante --- UC01
    Visitante --- UC02
    Visitante --- UC06
    Visitante --- UC10
    Visitante --- UC11

    UC02 -. "«include»" .-> UC03
    UC02 -. "«include»" .-> UC04
    UC02 -. "«include»" .-> UC05
    UC08 -. "«include»" .-> UC05

    UC07 -. "«extend» [pagamento pendente]" .-> UC06
    UC08 -. "«extend» [cobrança expirada ou troca de plano]" .-> UC07
    UC09 -. "«extend» [usuário desiste]" .-> UC07

    UC03 --- Smtp
    UC10 --- Smtp
    UC05 --- Abacate
    UC07 --- Abacate
```

## Justificativa da modelagem

### Por que cada caso de uso existe

| Caso de uso | Por que existe | Onde está no código |
|---|---|---|
| UC01 Consultar planos de assinatura | A tela de escolha de plano lista os planos com preços e cotas antes do cadastro. | `GET /planos` → `PlanoController::listarPlanos` |
| UC02 Cadastrar consultoria | Cria a agência, o usuário titular e a cobrança numa única transação. É o objetivo principal do visitante. | `POST /auth/registrar-com-plano` → `AuthController::registrarComPlano` |
| UC03 Confirmar e-mail por código | O cadastro só é aceito com um token de verificação gerado após o usuário digitar o código de 6 dígitos enviado por e-mail (15 minutos de validade, 5 tentativas). | `POST /auth/enviar-codigo-verificacao`, `POST /auth/verificar-codigo-email`, `VerificacaoEmailCadastroService` |
| UC04 Aceitar Termos de Uso e Política de Privacidade | O registro grava um `TermoAceite` com as versões e os hashes dos documentos vigentes. Sem aceite, o cadastro é recusado. | `GET /termos/vigentes`, `TermoAceiteService::validar` e `registrar` |
| UC05 Gerar cobrança da assinatura | Cria a cobrança PIX ou cartão no AbacatePay e devolve o link de pagamento, válido por 60 minutos. | `AbacatePayService::gerarCobranca` |
| UC06 Fazer login | Entrada única. Se o identificador tem "@", autentica um `User`; se não, autentica o portal da startup (diagrama UC04 — Startup). | `POST /auth/login` → `AuthController::login` |
| UC07 Consultar cobrança pendente | Quem pagou ainda não consegue entrar: recebe um token restrito (`pagamento:gerenciar`) e vê se a cobrança anterior ainda vale. | `GET /pagamentos/consultar-anterior` |
| UC08 Gerar nova cobrança ou trocar plano | Se o link expirou ou o usuário quer outro plano, uma nova cobrança é emitida. | `POST /planos/gerar-nova-cobranca` |
| UC09 Cancelar cadastro pendente | Apaga fisicamente a conta que nunca pagou e libera o e-mail. | `DELETE /auth/cancelar-cadastro-pendente` |
| UC10 Recuperar senha | Envia link com token (hash no banco, 60 minutos) e permite definir nova senha. A resposta é igual exista ou não o e-mail. | `POST /auth/esqueci-senha`, `POST /auth/redefinir-senha` |
| UC11 Ativar convite de equipe | O consultor convidado abre o link e digita o PIN de 6 dígitos para definir a senha (48 horas, 5 tentativas). | `GET /convites/{token}`, `POST /convites/aceitar` → `EquipeService::aceitarConvite` |

### Por que cada relacionamento é desse tipo

- **UC02 `<<include>>` UC03, UC04 e UC05**: os três acontecem **sempre** que o cadastro é concluído. O `registrarComPlano` exige o token de e-mail verificado, exige o aceite dos termos e gera a cobrança dentro da mesma transação. Comportamento obrigatório e reutilizável = `include`.
- **UC08 `<<include>>` UC05**: gerar nova cobrança sempre chama a mesma criação de cobrança. Reaproveitar o UC05 evita descrever a integração duas vezes.
- **UC07 `<<extend>>` UC06 [pagamento pendente]**: o login normal termina com o token completo. Só quando `agencia->isPagamentoAtivo()` é falso o login devolve 403 com um token restrito e o fluxo de pendência começa. Comportamento opcional que depende de condição = `extend`, com o ponto de extensão declarado no UC06.
- **UC08 e UC09 `<<extend>>` UC07**: a partir da tela de pendência o usuário pode, se quiser, gerar outra cobrança ou desistir. Nenhum dos dois é obrigatório.
- **Setas do include e do extend**: na UML, o `include` aponta do caso base para o incluído, e o `extend` aponta da extensão para o caso base. Os dois diagramas seguem essa direção.

### Por que os atores secundários estão ligados a esses casos de uso

- **Servidor SMTP** em UC03 e UC10: os dois disparam `Mail::to(...)`. O UC11 não envia e-mail (quem envia é o UC41, quando um consultor convida).
- **Gateway AbacatePay** em UC05 e UC07: o UC05 cria a cobrança e o UC07 consulta a situação dela no gateway.

### O que ficou de fora e por quê

- **Consultar e pesquisar editais**: `GET /editais` também é rota pública, mas o front só abre o Radar depois do login. O caso de uso fica no diagrama do Consultor.
- **Webhook de pagamento**: é iniciado pelo AbacatePay, não pelo visitante. Está no diagrama UC06 (atores sistêmicos).
