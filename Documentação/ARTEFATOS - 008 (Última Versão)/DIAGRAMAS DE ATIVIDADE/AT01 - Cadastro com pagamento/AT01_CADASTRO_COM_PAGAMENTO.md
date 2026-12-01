# AT01 — Cadastro da consultoria com pagamento

Detalha o fluxo dos casos de uso UC02 a UC05 (cadastro, confirmação de e-mail, aceite dos termos e cobrança) até a confirmação pelo webhook (UC71). Foi escolhido por ser o fluxo com mais participantes e mais pontos de falha.

## Código PlantUML

```plantuml
@startuml AT01_Cadastro_com_Pagamento
skinparam monochrome true
skinparam shadowing false
skinparam defaultFontName Arial
title Anjo Nexus - Atividade AT01: cadastro da consultoria com pagamento

|Visitante|
start
:Informar nome da consultoria,\nnome do titular, e-mail e senha;
:Ler e aceitar Termos de Uso\ne Política de Privacidade vigentes;
:Pedir código de confirmação;

|Anjo Nexus|
:Validar formato e disponibilidade do e-mail;
if (E-mail disponível?) then (não)
  :Informar que o e-mail\njá está em uso;
  stop
else (sim)
endif

repeat
  :Gerar código de 6 dígitos\n(validade de 15 minutos);
  :Enviar código por e-mail;
  |Visitante|
  repeat
    :Digitar o código recebido;
    |Anjo Nexus|
    :Conferir código;
    backward:Somar uma tentativa\ne pedir novamente;
  repeat while (Código incorreto e\nmenos de 5 tentativas?) is (sim) not (não)
repeat while (Código correto?) is (não: bloqueado\nou expirado)
->sim;
:Emitir token de verificação\nde uso único;

|Visitante|
:Escolher plano de assinatura;
:Escolher forma de pagamento\n(PIX ou cartão);
:Confirmar cadastro;

|Anjo Nexus|
:Iniciar transação no banco;
:Consumir token de verificação\ne validar aceite dos termos;
:Criar agência (status pendente)\ne usuário titular (owner);
:Pedir criação da cobrança;

|AbacatePay|
:Criar cobrança e devolver\nlink de pagamento;

|Anjo Nexus|
if (Cobrança criada?) then (não)
  :Desfazer a transação\n(nada fica gravado);
  :Informar falha no pagamento;
  stop
else (sim)
  :Registrar aceite dos termos\n(versões, hashes, HMAC do e-mail);
  :Gravar link e validade de 60 minutos;
  :Confirmar transação;
endif

|Visitante|
:Pagar no checkout do AbacatePay;

|AbacatePay|
:Enviar webhook com\na situação do pagamento;

|Anjo Nexus|
if (Segredo do webhook válido?) then (não)
  :Recusar com 401;
  stop
else (sim)
endif
if (Pagamento aprovado?) then (sim)
  :Ativar assinatura por 30 dias;
  :Liberar acesso completo no login;
else (não)
  :Manter cadastro pendente;
  note right
    O usuário regulariza pelo login
    (UC07 a UC09). Se nunca pagar,
    o cron apaga a conta em 3 dias.
  end note
endif
stop
@enduml
```

## Código Mermaid

O Mermaid não tem raias (*swimlanes*). Cada trecho de raia virou um subgrafo com o nome do participante, na ordem em que a atividade passa por eles.

```mermaid
%%{init: {'theme': 'neutral'}}%%
flowchart TB
    %% Mermaid não tem raias de atividade. Cada subgrafo representa uma raia.
    %% Círculo cheio = início; círculo com anel = fim; losango = decisão.

    Inicio((" "))

    subgraph V1["Visitante"]
        A1["Informar nome da consultoria, nome do titular, e-mail e senha"]
        A2["Ler e aceitar Termos de Uso e Política de Privacidade vigentes"]
        A3["Pedir código de confirmação"]
    end

    subgraph S1["Anjo Nexus"]
        B1["Validar formato e disponibilidade do e-mail"]
        D1{"E-mail disponível?"}
        B2["Informar que o e-mail já está em uso"]
        B3["Gerar código de 6 dígitos (15 minutos) e enviar por e-mail"]
    end

    subgraph V2["Visitante"]
        C1["Digitar o código recebido"]
    end

    subgraph S2["Anjo Nexus"]
        B4["Conferir código"]
        D2{"Código correto?"}
        D3{"Menos de 5 tentativas e dentro da validade?"}
        B5["Emitir token de verificação de uso único"]
    end

    subgraph V3["Visitante"]
        C2["Escolher plano de assinatura"]
        C3["Escolher forma de pagamento (PIX ou cartão)"]
        C4["Confirmar cadastro"]
    end

    subgraph S3["Anjo Nexus"]
        E1["Iniciar transação no banco"]
        E2["Consumir token de verificação e validar aceite dos termos"]
        E3["Criar agência (pendente) e usuário titular (owner)"]
        E4["Pedir criação da cobrança"]
    end

    subgraph G1["AbacatePay"]
        F1["Criar cobrança e devolver link de pagamento"]
    end

    subgraph S4["Anjo Nexus"]
        D4{"Cobrança criada?"}
        E5["Desfazer a transação e informar falha"]
        E6["Registrar aceite dos termos (versões, hashes, HMAC do e-mail)"]
        E7["Gravar link e validade de 60 minutos e confirmar transação"]
    end

    subgraph V4["Visitante"]
        C5["Pagar no checkout do AbacatePay"]
    end

    subgraph G2["AbacatePay"]
        F2["Enviar webhook com a situação do pagamento"]
    end

    subgraph S5["Anjo Nexus"]
        D5{"Segredo do webhook válido?"}
        E8["Recusar com 401"]
        D6{"Pagamento aprovado?"}
        E9["Ativar assinatura por 30 dias e liberar acesso no login"]
        E10["Manter cadastro pendente (regularização pelo login; expurgo em 3 dias)"]
    end

    Fim1@{ shape: fr-circ, label: " " }
    Fim2@{ shape: fr-circ, label: " " }
    Fim3@{ shape: fr-circ, label: " " }
    Fim4@{ shape: fr-circ, label: " " }
    Fim5@{ shape: fr-circ, label: " " }

    Inicio --> A1 --> A2 --> A3 --> B1 --> D1
    D1 -- "não" --> B2 --> Fim1
    D1 -- "sim" --> B3 --> C1 --> B4 --> D2
    D2 -- "não" --> D3
    D3 -- "sim" --> C1
    D3 -- "não: bloqueado ou expirado" --> B3
    D2 -- "sim" --> B5 --> C2 --> C3 --> C4 --> E1 --> E2 --> E3 --> E4 --> F1 --> D4
    D4 -- "não" --> E5 --> Fim2
    D4 -- "sim" --> E6 --> E7 --> C5 --> F2 --> D5
    D5 -- "não" --> E8 --> Fim3
    D5 -- "sim" --> D6
    D6 -- "sim" --> E9 --> Fim4
    D6 -- "não" --> E10 --> Fim5

    %% Preto apenas para o nó inicial, como na notação UML.
    classDef inicial fill:#000,stroke:#000
    class Inicio inicial
```

## Justificativa da modelagem

### Por que estas raias

| Raia | Por quê |
|---|---|
| Visitante | Quem preenche os dados, digita o código, escolhe plano e forma de pagamento e paga. |
| Anjo Nexus | Front e back juntos. Separar os dois não ajudaria a entender a regra de negócio, e a validação final acontece sempre no back. |
| AbacatePay | Cria a cobrança e avisa o resultado. Fica numa raia própria porque é um sistema externo que pode falhar ou demorar. |

O servidor SMTP não ganhou raia porque só recebe a mensagem e não toma nenhuma decisão no fluxo.

### Por que cada decisão existe

| Decisão | Onde está no código |
|---|---|
| E-mail disponível? | `VerificacaoEmailCadastroService::validarEmailFiltro` e a verificação de e-mail já cadastrado antes de enviar o código. |
| Código incorreto e menos de 5 tentativas? / Código correto? | `verificarCodigo`: soma tentativas, bloqueia na quinta (`LIMITE_TENTATIVAS_EXCEDIDO`) e rejeita código vencido. Nesses casos é preciso pedir outro código, por isso há dois laços aninhados. |
| Cobrança criada? | `gerarCobranca` roda **dentro** da `DB::transaction` do `registrarComPlano`. Se o gateway falhar, a exceção desfaz a criação da agência e do usuário. |
| Segredo do webhook válido? | `hash_equals` com o segredo configurado; se não bater, responde 401. |
| Pagamento aprovado? | `AbacatePayAdapter::traduzirStatus` converte `PAID` em `ativo`; `EXPIRED`, `CANCELLED` ou `REFUNDED` não ativam. |

### Por que esta ordem de ações

- **Aceitar termos antes de pedir o código**: no front (`cadastro.js`), o aceite fica guardado na sessão do navegador e só é enviado no fim. O back revalida que as versões aceitas são as vigentes.
- **Token de verificação de uso único**: o código prova a posse do e-mail; o token prova, na hora do registro, que a verificação aconteceu. Ele é consumido dentro da transação, então não dá para reaproveitar.
- **Agência criada como `pendente`**: a conta existe antes do pagamento. Isso permite reaproveitar a cobrança, gerar outra ou desistir pelo login (UC07 a UC09).
- **Registrar o aceite depois da cobrança, dentro da transação**: se a cobrança falhar, não sobra aceite de uma conta que não existe.
- **A ativação depende do webhook, não do retorno do checkout**: o redirecionamento do navegador pode ser forjado ou não acontecer. Só a notificação autenticada do gateway muda a assinatura para `ativo`.

### Por que há cinco finais de fluxo

Cada `stop` é um resultado diferente para o visitante: e-mail recusado, falha na cobrança, webhook recusado, conta ativada ou conta pendente. Juntar tudo num único fim esconderia que três desses caminhos não ativam a conta.
