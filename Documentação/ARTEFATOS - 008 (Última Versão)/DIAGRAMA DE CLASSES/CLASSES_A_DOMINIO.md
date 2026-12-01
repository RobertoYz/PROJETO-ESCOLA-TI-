# Diagrama de classes — parte A: modelo de domínio

Esta parte mostra os 17 models Eloquent de `back/app/Models`, o enum PHP `Permissao` e os domínios fechados de valores que o banco guarda como `ENUM`. Os serviços que operam sobre essas classes estão na parte B.

## Código PlantUML

```plantuml
@startuml Classes_A_Dominio
skinparam monochrome true
skinparam shadowing false
skinparam classAttributeIconSize 0
skinparam defaultFontName Arial
hide circle
hide empty members
title Anjo Nexus - Diagrama de classes (parte A): modelo de domínio (Eloquent)

' ================= CONTA, ASSINATURA E USUÁRIOS =================
class Plano {
  - id : bigint
  - nome : string
  - preco : decimal(8,2)
  - id_transacao : string [0..1]
  - limite_startups : int
  - limite_membros_equipe : int [0..1]
  - limite_minutas_ia : int
  - limite_armazenamento_mb : int
  - limite_arquivo_mb : int
  + agencias() : HasMany
}

class Agencia {
  - id : bigint
  - nome : string
  - owner_id : bigint [0..1]
  - plano_id : bigint [0..1]
  - plano_upgrade_pendente_id : bigint [0..1]
  - upgrade_transacao_id : string [0..1]
  - upgrade_dias_extras : int
  - upgrade_forma_pagamento : string [0..1]
  - plano_agendado_id : bigint [0..1]
  - forma_pagamento : FormaPagamento
  - id_transacao : string [0..1]
  - url_checkout : text [0..1]
  - status_pagamento : StatusPagamento
  - bloqueio_administrativo : bool
  - motivo_bloqueio : string [0..1]
  - bloqueado_em : datetime [0..1]
  - bloqueado_por_id : bigint [0..1]
  - pagamento_expira_em : datetime [0..1]
  - assinatura_expira_em : datetime [0..1]
  - alerta_vencimento_proximo_enviado_em : datetime [0..1]
  - alerta_falha_pagamento_enviado_em : datetime [0..1]
  + isSuspensaAdministrativamente() : bool
  + isPagamentoAtivo() : bool
  + nuncaPagou() : bool
  + emPeriodoCarencia() : bool
  + emJanelaVencimentoProximo() : bool
  + limparUpgradePendente() : void
  + owner() : BelongsTo
  + plano() : BelongsTo
  + planoAgendado() : BelongsTo
  + upgradePendente() : BelongsTo
  + usuarios() : HasMany
  + startups() : HasMany
  + kanbanBoards() : HasMany
  + termosAceites() : HasMany
}

class User {
  - id : bigint
  - agencia_id : bigint [0..1]
  - perfil_acesso : PerfilAcesso
  - permissoes : json [0..1]
  - status : StatusUsuario
  - name : string
  - email : string {unique}
  - email_verified_at : datetime [0..1]
  - password : string [0..1]
  - convite_token : string [0..1] {unique}
  - convite_codigo_criptografado : text [0..1]
  - convite_expira_em : datetime [0..1]
  - convite_tentativas : int
  - convidado_por_id : bigint [0..1]
  - remember_token : string [0..1]
  + agencia() : BelongsTo
  + convidadoPor() : BelongsTo
  + favoritos() : HasMany
  + isOwner() : bool
  + temPermissao(permissao : Permissao) : bool
  + permissoesEfetivas() : string[*]
  + createToken(nome : string, habilidades : string[*]) : NewAccessToken
}

enum Permissao <<enumeration>> {
  STARTUPS_CRIAR_EDITAR
  STARTUPS_EXCLUIR
  KANBAN_GERENCIAR
  MINUTAS_GERENCIAR
  EQUIPE_GERENCIAR
  ASSINATURA_GERENCIAR
  + label() : string
  + delegaveis(incluirEquipe : bool) : Permissao[*]
}

enum PerfilAcesso <<enumeration>> {
  admin_global
  consultor_admin
  consultor_padrao
  startup
}

enum StatusUsuario <<enumeration>> {
  pendente
  ativo
  inativo
}

enum StatusPagamento <<enumeration>> {
  pendente
  ativo
  suspenso
  cancelado
}

enum FormaPagamento <<enumeration>> {
  PIX
  CARD
}

class EmailVerificacaoCadastro {
  - id : bigint
  - email : string {unique}
  - codigo_hash : string [0..1]
  - codigo_expira_em : datetime [0..1]
  - tentativas : int
  - ultimo_envio_em : datetime [0..1]
  - verification_token_hash : string [0..1]
  - token_expira_em : datetime [0..1]
  - verificado_em : datetime [0..1]
  - consumido_em : datetime [0..1]
}

class DocumentoLegal {
  - id : bigint
  - tipo : string
  - versao : string
  - titulo : string
  - conteudo_json : longtext
  - hash_sha256 : string
  - vigente_tipo : string [0..1] {unique}
  - publicado_em : datetime [0..1]
  + {static} calcularHash(tipo, versao, titulo, conteudo) : string
}

class TermoAceite {
  - id : bigint
  - user_id : bigint [0..1]
  - agencia_id : bigint [0..1]
  - titular_email_hmac : string
  - hmac_chave_id : string
  - documento_termos_id : bigint
  - documento_privacidade_id : bigint
  - versao_termos : string
  - versao_privacidade : string
  - hash_termos : string
  - hash_privacidade : string
  - aceito_em : datetime [0..1]
  - retencao_ate : datetime [0..1]
  - preservacao_excepcional : bool
  - ip_address : string [0..1]
  - user_agent : text [0..1]
  + termosUso() : BelongsTo
  + politicaPrivacidade() : BelongsTo
}

' ================= CARTEIRA DE STARTUPS =================
class Startup {
  - id : bigint
  - agencia_id : bigint
  - cnpj : string
  - razao_social : string
  - nome_fantasia : string [0..1]
  - data_abertura : date [0..1]
  - email : string [0..1]
  - telefone : string [0..1]
  - cep : string [0..1]
  - logradouro : string [0..1]
  - numero : string [0..1]
  - bairro : string [0..1]
  - cidade : string [0..1]
  - estado : string(2) [0..1]
  - porte : string [0..1]
  - regime_tributario : string [0..1]
  - nicho_atuacao : string [0..1]
  - pitch : text [0..1]
  - deleted_at : datetime [0..1]
  + agencia() : BelongsTo
  + portalAcesso() : HasOne
}

class StartupPortalAcesso {
  - id : bigint
  - startup_id : bigint {unique}
  - agencia_id : bigint
  - login : string {unique}
  - password : string
  - ativo : bool
  - ultimo_acesso_em : datetime [0..1]
  + {static} normalizarLogin(login : string) : string
  + disponivel() : bool
  + startup() : BelongsTo
  + agencia() : BelongsTo
}

' ================= EDITAIS, FAVORITOS E ALERTAS =================
class Edital {
  - id : bigint
  - external_id : string [0..1] {unique}
  - title : string
  - source_url : text [0..1]
  - original_file_path : text [0..1]
  - min_budget : decimal(15,2) [0..1]
  - max_budget : decimal(15,2) [0..1]
  - deadline : datetime [0..1]
  - open_date : datetime [0..1]
  - result_date : datetime [0..1]
  - published_at : datetime [0..1]
  - status : StatusEdital
  - ai_analyzed : bool
  - ai_match : int [0..1]
  - ai_trl : string [0..1]
  - ai_faturamento : string [0..1]
  - ai_nicho : string [0..1]
  - ai_diagnosis : json [0..1]
  - objetivo : text [0..1]
  - conteudo_completo : longtext [0..1]
  - condicao_financiamento : string [0..1]
  - operacao : string [0..1]
  - publico : string [0..1]
  - fonte : string
  - documentos : json [0..1]
  - regiao : string [0..1]
  - nicho_tema : string [0..1]
  + {static} getCatalogCacheVersion() : string
  + {static} bumpCatalogCacheVersion() : void
  + favoritos() : HasMany
}

enum StatusEdital <<enumeration>> {
  active
  closed
}

class EditalFavorito {
  - id : bigint
  - user_id : bigint
  - edital_id : bigint
  - startup_id : bigint [0..1]
  + user() : BelongsTo
  + edital() : BelongsTo
  + startup() : BelongsTo
}

class AlertaMatch {
  - id : bigint
  - user_id : bigint
  - startup_id : bigint
  - edital_id : bigint
  - score_match : int
  - titulo : string
  - mensagem : text
  - criterios : json [0..1]
  - lido : bool
  + user() : BelongsTo
  + startup() : BelongsTo
  + edital() : BelongsTo
}

class AlertaPrazo {
  - id : bigint
  - user_id : bigint
  - startup_id : bigint [0..1]
  - edital_id : bigint
  - kanban_card_id : bigint [0..1]
  - tipo_prazo : string
  - data_limite : datetime
  - dias_restantes : int
  - nivel_urgencia : string
  - titulo : string
  - mensagem : text
  - lido : bool
  - email_enviado : bool
  - email_enviado_em : datetime [0..1]
  + user() : BelongsTo
  + startup() : BelongsTo
  + edital() : BelongsTo
  + kanbanCard() : BelongsTo
}

' ================= KANBAN =================
class KanbanBoard {
  - id : bigint
  - agencia_id : bigint [0..1]
  - title : string
  + agencia() : BelongsTo
  + columns() : HasMany
  + cards() : HasMany
}

class KanbanColumn {
  - id : bigint
  - board_id : bigint
  - title : string
  - position : double
  - slug : string [0..1]
  + board() : BelongsTo
  + cards() : HasMany
}

class KanbanCard {
  - id : bigint
  - board_id : bigint
  - column_id : bigint
  - edital_id : bigint [0..1]
  - startup_id : bigint [0..1]
  - title : string
  - description : text [0..1]
  - startup_name : string [0..1]
  - position : double
  - metadata : json [0..1]
  + anexos() : HasMany
  + board() : BelongsTo
  + column() : BelongsTo
  + edital() : BelongsTo
}

class KanbanAnexo {
  - id : bigint
  - card_id : bigint
  - nome_arquivo : text
  - disco : string
  - caminho : string
  - tamanho_bytes : bigint
  - mime_type : string [0..1]
}

' ================= MINUTAS =================
class Minuta {
  - id : bigint
  - startup_id : bigint
  - edital_id : bigint
  - user_id : bigint [0..1]
  - kanban_card_id : bigint [0..1]
  - versao : int
  - origem : OrigemMinuta
  - parent_minuta_id : bigint [0..1]
  - titulo_projeto : string [0..1]
  - ideia_projeto : text [0..1]
  - conteudo_gerado : longtext
  - secoes_estruturadas : json [0..1]
  - status : string
  - modelo_ia_usado : string [0..1]
  - autor_nome : string [0..1]
  - deleted_at : datetime [0..1]
  + startup() : BelongsTo
  + edital() : BelongsTo
  + user() : BelongsTo
  + kanbanCard() : BelongsTo
  + parentMinuta() : BelongsTo
  + versoesFilhas() : HasMany
}

enum OrigemMinuta <<enumeration>> {
  ia
  manual
}

' ================= RELACIONAMENTOS =================
' Linha sem seta = navegável nos dois sentidos (os dois models têm o método).
' Seta aberta = navegável só no sentido da seta.
Plano "0..1" -- "*" Agencia : plano / agencias
Agencia "*" --> "0..1" Plano : planoAgendado
Agencia "*" --> "0..1" Plano : upgradePendente

Agencia "0..1" *-- "*" User : agencia / usuarios
Agencia "*" --> "0..1" User : owner
User "*" --> "0..1" User : convidadoPor
User ..> Permissao : <<use>>
' Enumerações usadas como tipo de atributo (dependência, não associação)
Agencia ..> FormaPagamento
Agencia ..> StatusPagamento
User ..> PerfilAcesso
User ..> StatusUsuario
Edital ..> StatusEdital
Minuta ..> OrigemMinuta

Agencia "1" *-- "*" Startup : agencia / startups
Startup "1" *-- "0..1" StartupPortalAcesso : startup / portalAcesso
StartupPortalAcesso "*" --> "1" Agencia : agencia

TermoAceite "*" --> "1" DocumentoLegal : termosUso
TermoAceite "*" --> "1" DocumentoLegal : politicaPrivacidade
Agencia "0..1" --> "*" TermoAceite : termosAceites
User "0..1" -- "*" TermoAceite

Agencia "0..1" *-- "*" KanbanBoard : agencia / kanbanBoards
KanbanBoard "1" *-- "*" KanbanColumn : board / columns
KanbanColumn "1" *-- "*" KanbanCard : column / cards
KanbanBoard "1" -- "*" KanbanCard : board / cards
KanbanCard "*" --> "0..1" Edital : edital
KanbanCard "*" -- "0..1" Startup
KanbanCard "1" *--> "*" KanbanAnexo : anexos

Startup "1" *-- "*" Minuta : startup
Minuta "*" --> "1" Edital : edital
Minuta "*" --> "0..1" User : user
Minuta "*" --> "0..1" KanbanCard : kanbanCard
Minuta "0..1" -- "*" Minuta : parentMinuta / versoesFilhas

EditalFavorito "*" -- "1" User : user / favoritos
EditalFavorito "*" -- "1" Edital : edital / favoritos
EditalFavorito "*" --> "0..1" Startup : startup

AlertaMatch "*" --> "1" User : user
AlertaMatch "*" --> "1" Startup : startup
AlertaMatch "*" --> "1" Edital : edital

AlertaPrazo "*" --> "1" User : user
AlertaPrazo "*" --> "0..1" Startup : startup
AlertaPrazo "*" --> "1" Edital : edital
AlertaPrazo "*" --> "0..1" KanbanCard : kanbanCard
@enduml
```

## Código Mermaid

Diferenças da versão Mermaid: o Mermaid trata parênteses e chaves dentro de atributos como sintaxe de método. Por isso, nessa versão, `decimal(8,2)` virou `decimal`, `string(2)` virou `string` e `{unique}` virou a palavra `unique`. Métodos estáticos usam o sufixo `$`, que é a notação do Mermaid para sublinhado.

```mermaid
%%{init: {'theme': 'neutral'}}%%
classDiagram
    direction TB

    class Plano {
        -id : bigint
        -nome : string
        -preco : decimal
        -id_transacao : string [0..1]
        -limite_startups : int
        -limite_membros_equipe : int [0..1]
        -limite_minutas_ia : int
        -limite_armazenamento_mb : int
        -limite_arquivo_mb : int
        +agencias() HasMany
    }

    class Agencia {
        -id : bigint
        -nome : string
        -owner_id : bigint [0..1]
        -plano_id : bigint [0..1]
        -plano_upgrade_pendente_id : bigint [0..1]
        -upgrade_transacao_id : string [0..1]
        -upgrade_dias_extras : int
        -upgrade_forma_pagamento : string [0..1]
        -plano_agendado_id : bigint [0..1]
        -forma_pagamento : FormaPagamento
        -id_transacao : string [0..1]
        -url_checkout : text [0..1]
        -status_pagamento : StatusPagamento
        -bloqueio_administrativo : bool
        -motivo_bloqueio : string [0..1]
        -bloqueado_em : datetime [0..1]
        -bloqueado_por_id : bigint [0..1]
        -pagamento_expira_em : datetime [0..1]
        -assinatura_expira_em : datetime [0..1]
        -alerta_vencimento_proximo_enviado_em : datetime [0..1]
        -alerta_falha_pagamento_enviado_em : datetime [0..1]
        +isSuspensaAdministrativamente() bool
        +isPagamentoAtivo() bool
        +nuncaPagou() bool
        +emPeriodoCarencia() bool
        +emJanelaVencimentoProximo() bool
        +limparUpgradePendente() void
        +owner() BelongsTo
        +plano() BelongsTo
        +planoAgendado() BelongsTo
        +upgradePendente() BelongsTo
        +usuarios() HasMany
        +startups() HasMany
        +kanbanBoards() HasMany
        +termosAceites() HasMany
    }

    class User {
        -id : bigint
        -agencia_id : bigint [0..1]
        -perfil_acesso : PerfilAcesso
        -permissoes : json [0..1]
        -status : StatusUsuario
        -name : string
        -email : string unique
        -email_verified_at : datetime [0..1]
        -password : string [0..1]
        -convite_token : string [0..1] unique
        -convite_codigo_criptografado : text [0..1]
        -convite_expira_em : datetime [0..1]
        -convite_tentativas : int
        -convidado_por_id : bigint [0..1]
        -remember_token : string [0..1]
        +agencia() BelongsTo
        +convidadoPor() BelongsTo
        +favoritos() HasMany
        +isOwner() bool
        +temPermissao(Permissao permissao) bool
        +permissoesEfetivas() array
        +createToken(string nome, array habilidades) NewAccessToken
    }

    class Permissao {
        <<enumeration>>
        STARTUPS_CRIAR_EDITAR
        STARTUPS_EXCLUIR
        KANBAN_GERENCIAR
        MINUTAS_GERENCIAR
        EQUIPE_GERENCIAR
        ASSINATURA_GERENCIAR
        +label() string
        +delegaveis(bool incluirEquipe) array
    }
    class PerfilAcesso {
        <<enumeration>>
        admin_global
        consultor_admin
        consultor_padrao
        startup
    }
    class StatusUsuario {
        <<enumeration>>
        pendente
        ativo
        inativo
    }
    class StatusPagamento {
        <<enumeration>>
        pendente
        ativo
        suspenso
        cancelado
    }
    class FormaPagamento {
        <<enumeration>>
        PIX
        CARD
    }
    class StatusEdital {
        <<enumeration>>
        active
        closed
    }
    class OrigemMinuta {
        <<enumeration>>
        ia
        manual
    }

    class EmailVerificacaoCadastro {
        -id : bigint
        -email : string unique
        -codigo_hash : string [0..1]
        -codigo_expira_em : datetime [0..1]
        -tentativas : int
        -ultimo_envio_em : datetime [0..1]
        -verification_token_hash : string [0..1]
        -token_expira_em : datetime [0..1]
        -verificado_em : datetime [0..1]
        -consumido_em : datetime [0..1]
    }

    class DocumentoLegal {
        -id : bigint
        -tipo : string
        -versao : string
        -titulo : string
        -conteudo_json : longtext
        -hash_sha256 : string
        -vigente_tipo : string [0..1] unique
        -publicado_em : datetime [0..1]
        +calcularHash(tipo, versao, titulo, conteudo)$ string
    }

    class TermoAceite {
        -id : bigint
        -user_id : bigint [0..1]
        -agencia_id : bigint [0..1]
        -titular_email_hmac : string
        -hmac_chave_id : string
        -documento_termos_id : bigint
        -documento_privacidade_id : bigint
        -versao_termos : string
        -versao_privacidade : string
        -hash_termos : string
        -hash_privacidade : string
        -aceito_em : datetime [0..1]
        -retencao_ate : datetime [0..1]
        -preservacao_excepcional : bool
        -ip_address : string [0..1]
        -user_agent : text [0..1]
        +termosUso() BelongsTo
        +politicaPrivacidade() BelongsTo
    }

    class Startup {
        -id : bigint
        -agencia_id : bigint
        -cnpj : string
        -razao_social : string
        -nome_fantasia : string [0..1]
        -data_abertura : date [0..1]
        -email : string [0..1]
        -telefone : string [0..1]
        -cep : string [0..1]
        -logradouro : string [0..1]
        -numero : string [0..1]
        -bairro : string [0..1]
        -cidade : string [0..1]
        -estado : string [0..1]
        -porte : string [0..1]
        -regime_tributario : string [0..1]
        -nicho_atuacao : string [0..1]
        -pitch : text [0..1]
        -deleted_at : datetime [0..1]
        +agencia() BelongsTo
        +portalAcesso() HasOne
    }

    class StartupPortalAcesso {
        -id : bigint
        -startup_id : bigint unique
        -agencia_id : bigint
        -login : string unique
        -password : string
        -ativo : bool
        -ultimo_acesso_em : datetime [0..1]
        +normalizarLogin(string login)$ string
        +disponivel() bool
        +startup() BelongsTo
        +agencia() BelongsTo
    }

    class Edital {
        -id : bigint
        -external_id : string [0..1] unique
        -title : string
        -source_url : text [0..1]
        -original_file_path : text [0..1]
        -min_budget : decimal [0..1]
        -max_budget : decimal [0..1]
        -deadline : datetime [0..1]
        -open_date : datetime [0..1]
        -result_date : datetime [0..1]
        -published_at : datetime [0..1]
        -status : StatusEdital
        -ai_analyzed : bool
        -ai_match : int [0..1]
        -ai_trl : string [0..1]
        -ai_faturamento : string [0..1]
        -ai_nicho : string [0..1]
        -ai_diagnosis : json [0..1]
        -objetivo : text [0..1]
        -conteudo_completo : longtext [0..1]
        -condicao_financiamento : string [0..1]
        -operacao : string [0..1]
        -publico : string [0..1]
        -fonte : string
        -documentos : json [0..1]
        -regiao : string [0..1]
        -nicho_tema : string [0..1]
        +getCatalogCacheVersion()$ string
        +bumpCatalogCacheVersion()$ void
        +favoritos() HasMany
    }

    class EditalFavorito {
        -id : bigint
        -user_id : bigint
        -edital_id : bigint
        -startup_id : bigint [0..1]
        +user() BelongsTo
        +edital() BelongsTo
        +startup() BelongsTo
    }

    class AlertaMatch {
        -id : bigint
        -user_id : bigint
        -startup_id : bigint
        -edital_id : bigint
        -score_match : int
        -titulo : string
        -mensagem : text
        -criterios : json [0..1]
        -lido : bool
        +user() BelongsTo
        +startup() BelongsTo
        +edital() BelongsTo
    }

    class AlertaPrazo {
        -id : bigint
        -user_id : bigint
        -startup_id : bigint [0..1]
        -edital_id : bigint
        -kanban_card_id : bigint [0..1]
        -tipo_prazo : string
        -data_limite : datetime
        -dias_restantes : int
        -nivel_urgencia : string
        -titulo : string
        -mensagem : text
        -lido : bool
        -email_enviado : bool
        -email_enviado_em : datetime [0..1]
        +user() BelongsTo
        +startup() BelongsTo
        +edital() BelongsTo
        +kanbanCard() BelongsTo
    }

    class KanbanBoard {
        -id : bigint
        -agencia_id : bigint [0..1]
        -title : string
        +agencia() BelongsTo
        +columns() HasMany
        +cards() HasMany
    }

    class KanbanColumn {
        -id : bigint
        -board_id : bigint
        -title : string
        -position : double
        -slug : string [0..1]
        +board() BelongsTo
        +cards() HasMany
    }

    class KanbanCard {
        -id : bigint
        -board_id : bigint
        -column_id : bigint
        -edital_id : bigint [0..1]
        -startup_id : bigint [0..1]
        -title : string
        -description : text [0..1]
        -startup_name : string [0..1]
        -position : double
        -metadata : json [0..1]
        +anexos() HasMany
        +board() BelongsTo
        +column() BelongsTo
        +edital() BelongsTo
    }

    class KanbanAnexo {
        -id : bigint
        -card_id : bigint
        -nome_arquivo : text
        -disco : string
        -caminho : string
        -tamanho_bytes : bigint
        -mime_type : string [0..1]
    }

    class Minuta {
        -id : bigint
        -startup_id : bigint
        -edital_id : bigint
        -user_id : bigint [0..1]
        -kanban_card_id : bigint [0..1]
        -versao : int
        -origem : OrigemMinuta
        -parent_minuta_id : bigint [0..1]
        -titulo_projeto : string [0..1]
        -ideia_projeto : text [0..1]
        -conteudo_gerado : longtext
        -secoes_estruturadas : json [0..1]
        -status : string
        -modelo_ia_usado : string [0..1]
        -autor_nome : string [0..1]
        -deleted_at : datetime [0..1]
        +startup() BelongsTo
        +edital() BelongsTo
        +user() BelongsTo
        +kanbanCard() BelongsTo
        +parentMinuta() BelongsTo
        +versoesFilhas() HasMany
    }

    %% Linha sem seta = navegável nos dois sentidos; seta aberta = só no sentido da seta
    Plano "0..1" -- "*" Agencia : plano / agencias
    Agencia "*" --> "0..1" Plano : planoAgendado
    Agencia "*" --> "0..1" Plano : upgradePendente

    Agencia "0..1" *-- "*" User : agencia / usuarios
    Agencia "*" --> "0..1" User : owner
    User "*" --> "0..1" User : convidadoPor
    User ..> Permissao : «use»
    %% Enumerações usadas como tipo de atributo (dependência, não associação)
    Agencia ..> FormaPagamento
    Agencia ..> StatusPagamento
    User ..> PerfilAcesso
    User ..> StatusUsuario
    Edital ..> StatusEdital
    Minuta ..> OrigemMinuta

    Agencia "1" *-- "*" Startup : agencia / startups
    Startup "1" *-- "0..1" StartupPortalAcesso : startup / portalAcesso
    StartupPortalAcesso "*" --> "1" Agencia : agencia

    TermoAceite "*" --> "1" DocumentoLegal : termosUso
    TermoAceite "*" --> "1" DocumentoLegal : politicaPrivacidade
    Agencia "0..1" --> "*" TermoAceite : termosAceites
    User "0..1" -- "*" TermoAceite

    Agencia "0..1" *-- "*" KanbanBoard : agencia / kanbanBoards
    KanbanBoard "1" *-- "*" KanbanColumn : board / columns
    KanbanColumn "1" *-- "*" KanbanCard : column / cards
    KanbanBoard "1" -- "*" KanbanCard : board / cards
    KanbanCard "*" --> "0..1" Edital : edital
    KanbanCard "*" -- "0..1" Startup
    KanbanCard "1" *-- "*" KanbanAnexo : anexos

    Startup "1" *-- "*" Minuta : startup
    Minuta "*" --> "1" Edital : edital
    Minuta "*" --> "0..1" User : user
    Minuta "*" --> "0..1" KanbanCard : kanbanCard
    Minuta "0..1" -- "*" Minuta : parentMinuta / versoesFilhas

    EditalFavorito "*" -- "1" User : user / favoritos
    EditalFavorito "*" -- "1" Edital : edital / favoritos
    EditalFavorito "*" --> "0..1" Startup : startup

    AlertaMatch "*" --> "1" User : user
    AlertaMatch "*" --> "1" Startup : startup
    AlertaMatch "*" --> "1" Edital : edital

    AlertaPrazo "*" --> "1" User : user
    AlertaPrazo "*" --> "0..1" Startup : startup
    AlertaPrazo "*" --> "1" Edital : edital
    AlertaPrazo "*" --> "0..1" KanbanCard : kanbanCard
```

## Convenções usadas

- **Atributos com `-` (privado)**: no Eloquent, as colunas ficam no array protegido `$attributes` e só são lidas pelos métodos mágicos do model. Do ponto de vista do encapsulamento, são privadas.
- **Métodos com `+` (público)**: relações (`belongsTo`, `hasMany`, `hasOne`) e regras de negócio públicas do model.
- **`[0..1]` depois do tipo**: coluna `nullable` na migration. Sem marca, a coluna é obrigatória.
- **`{unique}`**: índice único na migration.
- **`created_at` e `updated_at` foram omitidos** de todas as classes. Todas as tabelas os têm (exceto `documentos_legais` e `termos_aceites`, que só têm `created_at`). Repetir em 17 classes só aumentaria o diagrama.
- **`deleted_at`** aparece em `Startup` e `Minuta` porque eles usam `SoftDeletes`, e isso muda o comportamento do domínio.
- **Navegabilidade**: linha sem seta quando os dois models têm o método da relação; seta aberta quando só um lado tem. O nome do papel é o nome do método.

## Por que cada classe existe

| Classe | Por que existe |
|---|---|
| **Plano** | Catálogo dos planos SaaS (Standard, Pro, Enterprise, criados pelo `PlanoSeeder`). Guarda preço e as **cinco cotas**: startups, membros, minutas por IA no mês, armazenamento total e tamanho por arquivo. `limite_membros_equipe` nulo significa ilimitado. |
| **Agencia** | É o *tenant*: a consultoria cliente. Concentra a situação da assinatura (`status_pagamento`, `assinatura_expira_em`, `forma_pagamento`), o upgrade pendente de pagamento, o downgrade agendado, o bloqueio administrativo e o controle de alertas já enviados. Os métodos `isPagamentoAtivo()`, `emPeriodoCarencia()` e `emJanelaVencimentoProximo()` concentram as regras de vigência, com 2 dias de carência e janela de 5 dias. |
| **User** | Toda pessoa que entra com e-mail e senha: consultores e o Administrador Global. Guarda o perfil, a lista de permissões delegadas, o status (pendente, ativo, inativo) e os dados do convite com PIN. `isOwner()` e `temPermissao()` são o núcleo do controle de acesso. |
| **Permissao** (enum PHP) | As 6 permissões atômicas. É um `enum` de verdade em `app/Enums`. Os métodos `label()` e `delegaveis()` dizem como exibir cada permissão e quais podem ser repassadas. |
| **PerfilAcesso, StatusUsuario, StatusPagamento, FormaPagamento, StatusEdital, OrigemMinuta** | Domínios fechados definidos como `ENUM` no MySQL. Não são classes PHP; aparecem como `<<enumeration>>` para mostrar, no tipo do atributo, quais valores são aceitos. Cada uma é ligada à classe que a usa por uma seta tracejada de dependência. O valor `startup` de `PerfilAcesso` existe na coluna, mas o portal da startup usa outra tabela. |
| **EmailVerificacaoCadastro** | Guarda o hash do código de 6 dígitos, a validade (15 minutos), as tentativas (até 5) e o token descartável que prova a verificação no registro. Existe separada de `User` porque a verificação acontece **antes** de o usuário existir. |
| **DocumentoLegal** | Versão publicada dos Termos de Uso ou da Política de Privacidade, com conteúdo, hash SHA-256 e a marca de vigente (`vigente_tipo` é único, então só há uma versão vigente por tipo). O model impede alteração depois de publicado. |
| **TermoAceite** | Prova do aceite: versões e hashes dos documentos aceitos, HMAC do e-mail (para provar sem guardar o e-mail em claro), IP, navegador e data de retenção. Também é imutável. |
| **Startup** | Empresa cliente da consultoria, com os dados da Receita Federal e o perfil usado nos cálculos de compatibilidade (porte, regime, nicho, pitch). Usa exclusão lógica. |
| **StartupPortalAcesso** | Credencial do portal da startup. É uma classe separada de `User` porque a startup não é membro da consultoria, não tem e-mail obrigatório e só lê dados. Por usar `HasApiTokens`, emite tokens Sanctum próprios. |
| **Edital** | Edital capturado pelos spiders. Agrupa datas, orçamento, fonte, região, a lista de documentos exigidos (`documentos`, em JSON) e os campos `ai_*`. Os campos `ai_*` são lidos pelo Radar e pelo cálculo de compatibilidade, mas hoje só o job `AnalyzeEditalWithIA` os preenche, e ele não está em nenhum fluxo ativo. |
| **EditalFavorito** | Liga usuário, edital e, opcionalmente, startup. É uma classe (não só uma tabela de ligação) porque tem identidade e um terceiro participante opcional. |
| **AlertaMatch** | Alerta de edital compatível com uma startup: score, mensagem, critérios (pontos fortes e de atenção) e se foi lido. |
| **AlertaPrazo** | Alerta de edital perto do fim do prazo: data limite, dias restantes, nível (crítico, urgente, atenção), se foi lido e se foi enviado por e-mail. |
| **KanbanBoard** | O quadro da consultoria. É criado na primeira vez em que alguém abre o Kanban, com 6 colunas padrão. |
| **KanbanColumn** | Etapa do processo. `position` é `double` para ordenar sem renumerar todas as colunas. |
| **KanbanCard** | Um processo de inscrição: edital, startup, título, descrição, prazo e outros dados em `metadata`. `position` também é fracionária. |
| **KanbanAnexo** | Arquivo enviado para um card: nome original, disco, caminho, tamanho e MIME. Existe para controlar o espaço usado contra a cota do plano. |
| **Minuta** | Uma versão do texto da proposta. Cada edição gera uma linha nova ligada à anterior. `origem` diz se a versão veio da IA (consome crédito) ou foi salva à mão (não consome). |

## Por que cada relacionamento é desse tipo e tem essa multiplicidade

### Composição (losango cheio)

A composição foi usada quando a parte **só existe dentro de um todo** e é apagada junto com ele. No banco, isso é a FK com `cascadeOnDelete`. Na UML, uma parte pertence a um único composto por vez. Por isso, quando uma tabela tem cascata vinda de **várias** tabelas, só a relação de dono real virou composição.

| Relação | Multiplicidade | Por quê |
|---|---|---|
| Agencia ◆— User | `0..1` : `*` | `users.agencia_id` tem cascata: apagar a agência apaga os membros. É `0..1` do lado da agência porque o Administrador Global não tem agência. |
| Agencia ◆— Startup | `1` : `*` | `startups.agencia_id` é obrigatória e com cascata. A startup só existe dentro de uma consultoria. |
| Startup ◆— StartupPortalAcesso | `1` : `0..1` | `startup_id` é **único** e com cascata: cada startup tem no máximo uma credencial de portal. |
| Agencia ◆— KanbanBoard | `0..1` : `*` | Cascata a partir da agência. A coluna aceita nulo, por isso `0..1`. Na prática, o `KanbanService` cria um quadro por agência, mas o banco não impede vários; o diagrama segue o banco. |
| KanbanBoard ◆— KanbanColumn | `1` : `*` | Coluna obrigatória e com cascata. |
| KanbanColumn ◆— KanbanCard | `1` : `*` | O card fica em exatamente uma coluna e some com ela. |
| KanbanCard ◆→ KanbanAnexo | `1` : `*` | O anexo pertence a um card e é apagado com ele (os arquivos físicos vão para a fila de exclusão pela trait `ExcluiAnexosDoKanban`). Navegável só do card para o anexo: `KanbanAnexo` não tem método de volta. |
| Startup ◆— Minuta | `1` : `*` | A minuta é sempre de uma startup (`startup_id` obrigatório, cascata). A cascata também vem de `editals`, mas o dono lógico da proposta é a startup. |

### Associação simples

| Relação | Multiplicidade | Por quê |
|---|---|---|
| Plano — Agencia (plano) | `0..1` : `*` | `plano_id` é anulável (`nullOnDelete`): apagar um plano não apaga as agências. Um plano atende muitas agências. Navegável nos dois sentidos (`plano()` e `agencias()`). |
| Agencia → Plano (planoAgendado, upgradePendente) | `*` : `0..1` | Duas FKs extras para `planos`, uma para o downgrade agendado e outra para o upgrade esperando pagamento. São **papéis diferentes** da mesma classe, por isso três associações e não uma. |
| Agencia → User (owner) | `*` : `0..1` | `owner_id` aponta o titular. Associação, não composição: o titular já é parte da agência pela composição acima; aqui é só um papel. |
| User → User (convidadoPor) | `*` : `0..1` | Autoassociação: quem convidou o membro. Anulável porque o titular não foi convidado. |
| StartupPortalAcesso → Agencia | `*` : `1` | FK obrigatória, usada para isolar o tenant sem precisar passar pela startup. |
| TermoAceite → DocumentoLegal (termosUso, politicaPrivacidade) | `*` : `1` | Duas FKs obrigatórias com `restrictOnDelete`: um documento já aceito **não pode** ser apagado. Por isso não é composição. |
| Agencia → TermoAceite | `0..1` : `*` | `nullOnDelete`: o aceite **sobrevive** à exclusão da agência, por exigência legal. Isso impede a composição. |
| User — TermoAceite | `0..1` : `*` | Mesma regra. Nenhum dos dois models tem método para essa relação, por isso é uma linha sem seta e sem papel. |
| KanbanBoard — KanbanCard | `1` : `*` | `board_id` no card é redundante com a coluna, mas existe para consultar o quadro inteiro rápido. Não é composição porque o card já pertence à coluna. |
| KanbanCard → Edital | `*` : `0..1` | Um card pode ou não estar ligado a um edital (`nullOnDelete`). |
| KanbanCard — Startup | `*` : `0..1` | `startup_id` anulável. Nenhum model tem o método, mas a FK existe e o quadro filtra por ela. |
| Minuta → Edital | `*` : `1` | Toda minuta é para um edital. |
| Minuta → User | `*` : `0..1` | Autor da versão; `set null` se o usuário for removido. O nome fica em `autor_nome` para não perder a autoria. |
| Minuta → KanbanCard | `*` : `0..1` | Processo do Kanban de onde a minuta saiu; opcional. |
| Minuta — Minuta (parentMinuta / versoesFilhas) | `0..1` : `*` | Autoassociação da cadeia de versões. A primeira versão não tem pai. Navegável nos dois sentidos. |
| EditalFavorito — User / Edital | `*` : `1` | As duas FKs são obrigatórias. Bidirecional porque `User` e `Edital` têm `favoritos()`. |
| EditalFavorito → Startup | `*` : `0..1` | O favorito pode ser salvo sem startup ativa. |
| AlertaMatch → User, Startup, Edital | `*` : `1` | As três FKs são obrigatórias: o alerta é sempre "este edital combina com esta startup, para este usuário". |
| AlertaPrazo → User, Edital | `*` : `1` | Obrigatórias. |
| AlertaPrazo → Startup, KanbanCard | `*` : `0..1` | Anuláveis: o prazo é do edital; startup e card são contexto opcional. |

### Dependência

- **User ⇢ Permissao `<<use>>`**: `temPermissao()` recebe e compara valores do enum. Não há atributo do tipo `Permissao` (a coluna é JSON de strings), por isso é dependência e não associação.
- **Agencia ⇢ FormaPagamento / StatusPagamento, User ⇢ PerfilAcesso / StatusUsuario, Edital ⇢ StatusEdital, Minuta ⇢ OrigemMinuta**: seta tracejada de dependência. A classe usa a enumeração como tipo de um atributo. Não é associação, porque a enumeração não é tabela nem tem chave estrangeira; é só a lista de valores aceitos pela coluna `ENUM`.

## Por que estes atributos

Os atributos são exatamente as colunas das migrations `create_*` em `back/database/migrations`, com o resultado das duas migrations de ajuste (`add_performance_indexes_to_editals_table`, que só cria índices, e `reconciliar_colunas_minutas_table`, que garante `origem` e `deleted_at` em `minutas`). Nenhum atributo foi inventado nem omitido, além dos timestamps.

## Classes que não aparecem

- **`kanban_exclusoes_pendentes`** é uma tabela sem model: é lida e escrita direto pelo `ArmazenamentoKanbanService`. Está no DER.
- **Tabelas do framework** (`cache`, `jobs`, `sessions`, `personal_access_tokens`, `password_reset_tokens`) não têm model próprio do projeto. As de autenticação estão no DER.
