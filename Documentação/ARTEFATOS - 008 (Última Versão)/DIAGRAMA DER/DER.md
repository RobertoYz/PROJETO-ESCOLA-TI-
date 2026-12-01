# Diagrama Entidade-Relacionamento (DER)

Modelo físico do banco MySQL 8, tirado das migrations de `back/database/migrations`. Mostra 20 tabelas: as 18 do domínio e as 2 de autenticação do Laravel que se ligam a elas (`personal_access_tokens` e `password_reset_tokens`).

## Código PlantUML

Notação de pé de galinha (Information Engineering). `*` antes da coluna = `NOT NULL`. O `ON DELETE` de cada FK está no rótulo da linha.

```plantuml
@startuml DER_Anjo_Nexus
skinparam monochrome true
skinparam shadowing false
skinparam defaultFontName Arial
skinparam linetype ortho
hide circle
title Anjo Nexus - Diagrama Entidade-Relacionamento (MySQL 8)

' Legenda: * = NOT NULL | PK = chave primária | FK = chave estrangeira | UK = único
' Pé de galinha (notação IE): || exatamente um | |o zero ou um | |{ um ou muitos | o{ zero ou muitos

' ================= CONTA, ASSINATURA E USUÁRIOS =================
entity planos {
  * id : BIGINT <<PK>>
  --
  * nome : VARCHAR(255)
  * preco : DECIMAL(8,2)
  id_transacao : VARCHAR(255)
  * limite_startups : INT = 1
  limite_membros_equipe : INT = 1
  * limite_minutas_ia : INT = 5
  * limite_armazenamento_mb : INT UNSIGNED = 1024
  * limite_arquivo_mb : INT UNSIGNED = 50
  created_at, updated_at : TIMESTAMP
}

entity agencias {
  * id : BIGINT <<PK>>
  --
  * nome : VARCHAR(255)
  owner_id : BIGINT <<IDX>>
  plano_id : BIGINT <<FK>>
  plano_upgrade_pendente_id : BIGINT <<FK>>
  upgrade_transacao_id : VARCHAR(255)
  * upgrade_dias_extras : INT UNSIGNED = 0
  upgrade_forma_pagamento : VARCHAR(20)
  plano_agendado_id : BIGINT <<FK>>
  * forma_pagamento : ENUM('PIX','CARD') = 'PIX'
  id_transacao : VARCHAR(255)
  url_checkout : TEXT
  * status_pagamento : ENUM('pendente','ativo','suspenso','cancelado') = 'pendente'
  * bloqueio_administrativo : BOOLEAN = false
  motivo_bloqueio : VARCHAR(255)
  bloqueado_em : TIMESTAMP
  bloqueado_por_id : BIGINT
  pagamento_expira_em : TIMESTAMP
  assinatura_expira_em : TIMESTAMP
  alerta_vencimento_proximo_enviado_em : TIMESTAMP
  alerta_falha_pagamento_enviado_em : TIMESTAMP
  created_at, updated_at : TIMESTAMP
}

entity users {
  * id : BIGINT <<PK>>
  --
  agencia_id : BIGINT <<FK>>
  * perfil_acesso : ENUM('admin_global','consultor_admin','consultor_padrao','startup')
  permissoes : JSON
  * status : ENUM('pendente','ativo','inativo') = 'ativo'
  * name : VARCHAR(255)
  * email : VARCHAR(255) <<UK>>
  email_verified_at : TIMESTAMP
  password : VARCHAR(255)
  convite_token : VARCHAR(64) <<UK>>
  convite_codigo_criptografado : TEXT
  convite_expira_em : TIMESTAMP
  * convite_tentativas : TINYINT UNSIGNED = 0
  convidado_por_id : BIGINT <<IDX>>
  remember_token : VARCHAR(100)
  created_at, updated_at : TIMESTAMP
}

entity personal_access_tokens {
  * id : BIGINT <<PK>>
  --
  * tokenable_type : VARCHAR(255)
  * tokenable_id : BIGINT
  * name : TEXT
  * token : VARCHAR(64) <<UK>>
  abilities : TEXT
  last_used_at : TIMESTAMP
  expires_at : TIMESTAMP <<IDX>>
  created_at, updated_at : TIMESTAMP
}

entity password_reset_tokens {
  * email : VARCHAR(255) <<PK>>
  --
  * token : VARCHAR(255)
  created_at : TIMESTAMP
}

entity email_verificacoes_cadastro {
  * id : BIGINT <<PK>>
  --
  * email : VARCHAR(255) <<UK>>
  codigo_hash : VARCHAR(255)
  codigo_expira_em : TIMESTAMP
  * tentativas : TINYINT UNSIGNED = 0
  ultimo_envio_em : TIMESTAMP
  verification_token_hash : VARCHAR(64) <<IDX>>
  token_expira_em : TIMESTAMP
  verificado_em : TIMESTAMP
  consumido_em : TIMESTAMP
  created_at, updated_at : TIMESTAMP
}

entity documentos_legais {
  * id : BIGINT <<PK>>
  --
  * tipo : VARCHAR(40)
  * versao : VARCHAR(20)
  * titulo : VARCHAR(180)
  * conteudo_json : LONGTEXT
  * hash_sha256 : VARCHAR(64)
  vigente_tipo : VARCHAR(40) <<UK>>
  publicado_em : TIMESTAMP
  created_at : TIMESTAMP
  ..
  UK (tipo, versao)
}

entity termos_aceites {
  * id : BIGINT <<PK>>
  --
  user_id : BIGINT <<FK>>
  agencia_id : BIGINT <<FK>>
  * titular_email_hmac : VARCHAR(64) <<IDX>>
  * hmac_chave_id : VARCHAR(32)
  * documento_termos_id : BIGINT <<FK>>
  * documento_privacidade_id : BIGINT <<FK>>
  * versao_termos : VARCHAR(20)
  * versao_privacidade : VARCHAR(20)
  * hash_termos : VARCHAR(64)
  * hash_privacidade : VARCHAR(64)
  aceito_em : TIMESTAMP
  retencao_ate : TIMESTAMP <<IDX>>
  * preservacao_excepcional : BOOLEAN = false
  ip_address : VARCHAR(45)
  user_agent : TEXT
  created_at : TIMESTAMP
}

' ================= CARTEIRA DE STARTUPS =================
entity startups {
  * id : BIGINT <<PK>>
  --
  * agencia_id : BIGINT <<FK>>
  * cnpj : VARCHAR(18)
  * razao_social : VARCHAR(255)
  nome_fantasia : VARCHAR(255)
  data_abertura : DATE
  email : VARCHAR(255)
  telefone : VARCHAR(255)
  cep : VARCHAR(255)
  logradouro : VARCHAR(255)
  numero : VARCHAR(255)
  bairro : VARCHAR(255)
  cidade : VARCHAR(255)
  estado : VARCHAR(2)
  porte : VARCHAR(255)
  regime_tributario : VARCHAR(255)
  nicho_atuacao : VARCHAR(255)
  pitch : TEXT
  created_at, updated_at : TIMESTAMP
  deleted_at : TIMESTAMP
  ..
  UK (agencia_id, cnpj)
}

entity startup_portal_acessos {
  * id : BIGINT <<PK>>
  --
  * startup_id : BIGINT <<FK>> <<UK>>
  * agencia_id : BIGINT <<FK>>
  * login : VARCHAR(60) <<UK>>
  * password : VARCHAR(255)
  * ativo : BOOLEAN = true
  ultimo_acesso_em : TIMESTAMP
  created_at, updated_at : TIMESTAMP
}

' ================= EDITAIS, FAVORITOS E ALERTAS =================
entity editals {
  * id : BIGINT <<PK>>
  --
  external_id : VARCHAR(255) <<UK>>
  * title : VARCHAR(255)
  source_url : TEXT
  original_file_path : TEXT
  min_budget : DECIMAL(15,2)
  max_budget : DECIMAL(15,2)
  deadline : DATETIME <<IDX>>
  open_date : DATETIME
  result_date : DATETIME
  published_at : DATETIME
  * status : ENUM('active','closed') = 'active'
  * ai_analyzed : BOOLEAN = false
  ai_match : INT
  ai_trl : VARCHAR(255)
  ai_faturamento : VARCHAR(255)
  ai_nicho : VARCHAR(255)
  ai_diagnosis : JSON
  objetivo : TEXT
  conteudo_completo : LONGTEXT
  condicao_financiamento : VARCHAR(255)
  operacao : VARCHAR(255)
  publico : VARCHAR(255)
  * fonte : VARCHAR(255) = 'FINEP' <<IDX>>
  documentos : JSON
  regiao : VARCHAR(255)
  nicho_tema : VARCHAR(255)
  created_at, updated_at : TIMESTAMP
  ..
  IDX (status), IDX (status, fonte)
}

entity edital_favoritos {
  * id : BIGINT <<PK>>
  --
  * user_id : BIGINT <<FK>>
  * edital_id : BIGINT <<FK>>
  startup_id : BIGINT <<FK>>
  created_at, updated_at : TIMESTAMP
  ..
  IDX (user_id, edital_id), IDX (user_id, startup_id)
}

entity alerta_matches {
  * id : BIGINT <<PK>>
  --
  * user_id : BIGINT <<FK>>
  * startup_id : BIGINT <<FK>>
  * edital_id : BIGINT <<FK>>
  * score_match : INT = 0
  * titulo : VARCHAR(255)
  * mensagem : TEXT
  criterios : JSON
  * lido : BOOLEAN = false
  created_at, updated_at : TIMESTAMP
  ..
  UK (user_id, startup_id, edital_id)
  IDX (user_id, lido), IDX (startup_id, lido)
}

entity alerta_prazos {
  * id : BIGINT <<PK>>
  --
  * user_id : BIGINT <<FK>>
  startup_id : BIGINT <<FK>>
  * edital_id : BIGINT <<FK>>
  kanban_card_id : BIGINT <<FK>>
  * tipo_prazo : VARCHAR(255) = 'submissao'
  * data_limite : DATETIME <<IDX>>
  * dias_restantes : INT
  * nivel_urgencia : VARCHAR(255) <<IDX>>
  * titulo : VARCHAR(255)
  * mensagem : TEXT
  * lido : BOOLEAN = false
  * email_enviado : BOOLEAN = false
  email_enviado_em : DATETIME
  created_at, updated_at : TIMESTAMP
  ..
  UK (user_id, edital_id, nivel_urgencia)
  IDX (user_id, lido), IDX (startup_id, lido)
}

' ================= KANBAN =================
entity kanban_boards {
  * id : BIGINT <<PK>>
  --
  agencia_id : BIGINT <<FK>>
  * title : VARCHAR(255) = 'Pipeline de Editais'
  created_at, updated_at : TIMESTAMP
}

entity kanban_columns {
  * id : BIGINT <<PK>>
  --
  * board_id : BIGINT <<FK>>
  * title : VARCHAR(255)
  * position : DOUBLE = 1.0
  slug : VARCHAR(255)
  created_at, updated_at : TIMESTAMP
}

entity kanban_cards {
  * id : BIGINT <<PK>>
  --
  * board_id : BIGINT <<FK>>
  * column_id : BIGINT <<FK>>
  edital_id : BIGINT <<FK>>
  startup_id : BIGINT <<FK>>
  * title : VARCHAR(255)
  description : TEXT
  startup_name : VARCHAR(255)
  * position : DOUBLE = 65536.0
  metadata : JSON
  created_at, updated_at : TIMESTAMP
  ..
  IDX (column_id, position)
}

entity kanban_anexos {
  * id : BIGINT <<PK>>
  --
  * card_id : BIGINT <<FK>>
  * nome_arquivo : TEXT
  * disco : VARCHAR(255)
  * caminho : VARCHAR(255)
  * tamanho_bytes : BIGINT UNSIGNED = 0
  mime_type : VARCHAR(255)
  created_at, updated_at : TIMESTAMP
}

entity kanban_exclusoes_pendentes {
  * id : BIGINT <<PK>>
  --
  * disco : VARCHAR(255)
  * caminho : VARCHAR(255)
}

' ================= MINUTAS =================
entity minutas {
  * id : BIGINT <<PK>>
  --
  * startup_id : BIGINT <<FK>>
  * edital_id : BIGINT <<FK>>
  user_id : BIGINT <<FK>>
  kanban_card_id : BIGINT <<FK>>
  * versao : INT UNSIGNED = 1
  * origem : ENUM('ia','manual') = 'ia'
  parent_minuta_id : BIGINT <<FK>>
  titulo_projeto : VARCHAR(255)
  ideia_projeto : TEXT
  * conteudo_gerado : LONGTEXT
  secoes_estruturadas : JSON
  * status : VARCHAR(255) = 'concluido'
  modelo_ia_usado : VARCHAR(255)
  autor_nome : VARCHAR(255)
  created_at, updated_at : TIMESTAMP
  deleted_at : TIMESTAMP
  ..
  UK (startup_id, edital_id, versao)
}

' ================= RELACIONAMENTOS (FK físicas) =================
' ON DELETE indicado no rótulo: CASCADE | SET NULL | RESTRICT
planos |o--o{ agencias : "plano_id\nSET NULL"
planos |o--o{ agencias : "plano_upgrade_pendente_id\nSET NULL"
planos |o--o{ agencias : "plano_agendado_id\nSET NULL"

agencias |o--o{ users : "agencia_id\nCASCADE"
agencias ||--o{ startups : "agencia_id\nCASCADE"
agencias ||--o{ startup_portal_acessos : "agencia_id\nCASCADE"
agencias |o--o{ kanban_boards : "agencia_id\nCASCADE"
agencias |o--o{ termos_aceites : "agencia_id\nSET NULL"

users |o--o{ termos_aceites : "user_id\nSET NULL"
documentos_legais ||--o{ termos_aceites : "documento_termos_id\nRESTRICT"
documentos_legais ||--o{ termos_aceites : "documento_privacidade_id\nRESTRICT"

startups ||--o| startup_portal_acessos : "startup_id (UK)\nCASCADE"

kanban_boards ||--o{ kanban_columns : "board_id\nCASCADE"
kanban_boards ||--o{ kanban_cards : "board_id\nCASCADE"
kanban_columns ||--o{ kanban_cards : "column_id\nCASCADE"
editals |o--o{ kanban_cards : "edital_id\nSET NULL"
startups |o--o{ kanban_cards : "startup_id\nSET NULL"
kanban_cards ||--o{ kanban_anexos : "card_id\nCASCADE"

startups ||--o{ minutas : "startup_id\nCASCADE"
editals ||--o{ minutas : "edital_id\nCASCADE"
users |o--o{ minutas : "user_id\nSET NULL"
kanban_cards |o--o{ minutas : "kanban_card_id\nSET NULL"
minutas |o--o{ minutas : "parent_minuta_id\nSET NULL"

users ||--o{ edital_favoritos : "user_id\nCASCADE"
editals ||--o{ edital_favoritos : "edital_id\nCASCADE"
startups |o--o{ edital_favoritos : "startup_id\nCASCADE"

users ||--o{ alerta_matches : "user_id\nCASCADE"
startups ||--o{ alerta_matches : "startup_id\nCASCADE"
editals ||--o{ alerta_matches : "edital_id\nCASCADE"

users ||--o{ alerta_prazos : "user_id\nCASCADE"
startups |o--o{ alerta_prazos : "startup_id\nSET NULL"
editals ||--o{ alerta_prazos : "edital_id\nCASCADE"
kanban_cards |o--o{ alerta_prazos : "kanban_card_id\nSET NULL"

' ================= LIGAÇÕES LÓGICAS (sem FK no banco) =================
users .. personal_access_tokens : "tokenable (polimórfica)"
startup_portal_acessos .. personal_access_tokens : "tokenable (polimórfica)"
users .. password_reset_tokens : "email"

note bottom of kanban_exclusoes_pendentes
  Fila de arquivos físicos a apagar.
  Sem FK de propósito: a linha precisa
  sobreviver à exclusão do card.
end note
@enduml
```

## Código Mermaid

O `erDiagram` do Mermaid não aceita parênteses no tipo, então o tamanho (`VARCHAR(60)`, `DECIMAL(15,2)`) e os valores dos ENUM foram para o comentário. Linha cheia = FK física; linha tracejada = ligação lógica, sem FK.

```mermaid
%%{init: {'theme': 'neutral'}}%%
erDiagram
    planos {
        bigint id PK
        varchar nome "NOT NULL"
        decimal preco "8,2 NOT NULL"
        varchar id_transacao "NULL"
        int limite_startups "default 1"
        int limite_membros_equipe "NULL = ilimitado, default 1"
        int limite_minutas_ia "default 5"
        int limite_armazenamento_mb "default 1024"
        int limite_arquivo_mb "default 50"
        timestamp created_at
        timestamp updated_at
    }

    agencias {
        bigint id PK
        varchar nome "NOT NULL"
        bigint owner_id "NULL, indice"
        bigint plano_id FK "NULL"
        bigint plano_upgrade_pendente_id FK "NULL"
        varchar upgrade_transacao_id "NULL"
        int upgrade_dias_extras "default 0"
        varchar upgrade_forma_pagamento "NULL"
        bigint plano_agendado_id FK "NULL"
        enum forma_pagamento "PIX, CARD"
        varchar id_transacao "NULL"
        text url_checkout "NULL"
        enum status_pagamento "pendente, ativo, suspenso, cancelado"
        boolean bloqueio_administrativo "default false"
        varchar motivo_bloqueio "NULL"
        timestamp bloqueado_em "NULL"
        bigint bloqueado_por_id "NULL"
        timestamp pagamento_expira_em "NULL"
        timestamp assinatura_expira_em "NULL"
        timestamp alerta_vencimento_proximo_enviado_em "NULL"
        timestamp alerta_falha_pagamento_enviado_em "NULL"
        timestamp created_at
        timestamp updated_at
    }

    users {
        bigint id PK
        bigint agencia_id FK "NULL"
        enum perfil_acesso "admin_global, consultor_admin, consultor_padrao, startup"
        json permissoes "NULL"
        enum status "pendente, ativo, inativo"
        varchar name "NOT NULL"
        varchar email UK
        timestamp email_verified_at "NULL"
        varchar password "NULL"
        varchar convite_token UK "NULL"
        text convite_codigo_criptografado "NULL"
        timestamp convite_expira_em "NULL"
        tinyint convite_tentativas "default 0"
        bigint convidado_por_id "NULL, indice"
        varchar remember_token "NULL"
        timestamp created_at
        timestamp updated_at
    }

    personal_access_tokens {
        bigint id PK
        varchar tokenable_type "polimorfica"
        bigint tokenable_id "polimorfica"
        text name
        varchar token UK
        text abilities "NULL"
        timestamp last_used_at "NULL"
        timestamp expires_at "NULL, indice"
        timestamp created_at
        timestamp updated_at
    }

    password_reset_tokens {
        varchar email PK
        varchar token
        timestamp created_at "NULL"
    }

    email_verificacoes_cadastro {
        bigint id PK
        varchar email UK
        varchar codigo_hash "NULL"
        timestamp codigo_expira_em "NULL"
        tinyint tentativas "default 0"
        timestamp ultimo_envio_em "NULL"
        varchar verification_token_hash "NULL, indice"
        timestamp token_expira_em "NULL"
        timestamp verificado_em "NULL"
        timestamp consumido_em "NULL"
        timestamp created_at
        timestamp updated_at
    }

    documentos_legais {
        bigint id PK
        varchar tipo "UK composta tipo + versao"
        varchar versao "UK composta tipo + versao"
        varchar titulo
        longtext conteudo_json
        varchar hash_sha256
        varchar vigente_tipo UK "NULL"
        timestamp publicado_em "NULL"
        timestamp created_at
    }

    termos_aceites {
        bigint id PK
        bigint user_id FK "NULL"
        bigint agencia_id FK "NULL"
        varchar titular_email_hmac "indice"
        varchar hmac_chave_id
        bigint documento_termos_id FK
        bigint documento_privacidade_id FK
        varchar versao_termos
        varchar versao_privacidade
        varchar hash_termos
        varchar hash_privacidade
        timestamp aceito_em "NULL"
        timestamp retencao_ate "NULL, indice"
        boolean preservacao_excepcional "default false"
        varchar ip_address "NULL"
        text user_agent "NULL"
        timestamp created_at
    }

    startups {
        bigint id PK
        bigint agencia_id FK "UK composta agencia_id + cnpj"
        varchar cnpj "UK composta agencia_id + cnpj"
        varchar razao_social
        varchar nome_fantasia "NULL"
        date data_abertura "NULL"
        varchar email "NULL"
        varchar telefone "NULL"
        varchar cep "NULL"
        varchar logradouro "NULL"
        varchar numero "NULL"
        varchar bairro "NULL"
        varchar cidade "NULL"
        varchar estado "NULL, 2 caracteres"
        varchar porte "NULL"
        varchar regime_tributario "NULL"
        varchar nicho_atuacao "NULL"
        text pitch "NULL"
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at "NULL, exclusao logica"
    }

    startup_portal_acessos {
        bigint id PK
        bigint startup_id FK, UK
        bigint agencia_id FK
        varchar login UK
        varchar password
        boolean ativo "default true"
        timestamp ultimo_acesso_em "NULL"
        timestamp created_at
        timestamp updated_at
    }

    editals {
        bigint id PK
        varchar external_id UK "NULL"
        varchar title
        text source_url "NULL"
        text original_file_path "NULL"
        decimal min_budget "NULL"
        decimal max_budget "NULL"
        datetime deadline "NULL, indice"
        datetime open_date "NULL"
        datetime result_date "NULL"
        datetime published_at "NULL"
        enum status "active, closed - indice"
        boolean ai_analyzed "default false"
        int ai_match "NULL"
        varchar ai_trl "NULL"
        varchar ai_faturamento "NULL"
        varchar ai_nicho "NULL"
        json ai_diagnosis "NULL"
        text objetivo "NULL"
        longtext conteudo_completo "NULL"
        varchar condicao_financiamento "NULL"
        varchar operacao "NULL"
        varchar publico "NULL"
        varchar fonte "default FINEP - indice; indice status + fonte"
        json documentos "NULL"
        varchar regiao "NULL"
        varchar nicho_tema "NULL"
        timestamp created_at
        timestamp updated_at
    }

    edital_favoritos {
        bigint id PK
        bigint user_id FK
        bigint edital_id FK
        bigint startup_id FK "NULL"
        timestamp created_at
        timestamp updated_at
    }

    alerta_matches {
        bigint id PK
        bigint user_id FK "UK composta user + startup + edital"
        bigint startup_id FK
        bigint edital_id FK
        int score_match "default 0"
        varchar titulo
        text mensagem
        json criterios "NULL"
        boolean lido "default false"
        timestamp created_at
        timestamp updated_at
    }

    alerta_prazos {
        bigint id PK
        bigint user_id FK "UK composta user + edital + nivel_urgencia"
        bigint startup_id FK "NULL"
        bigint edital_id FK
        bigint kanban_card_id FK "NULL"
        varchar tipo_prazo "default submissao"
        datetime data_limite "indice"
        int dias_restantes
        varchar nivel_urgencia "critico, urgente, atencao - indice"
        varchar titulo
        text mensagem
        boolean lido "default false"
        boolean email_enviado "default false"
        datetime email_enviado_em "NULL"
        timestamp created_at
        timestamp updated_at
    }

    kanban_boards {
        bigint id PK
        bigint agencia_id FK "NULL"
        varchar title "default Pipeline de Editais"
        timestamp created_at
        timestamp updated_at
    }

    kanban_columns {
        bigint id PK
        bigint board_id FK
        varchar title
        double position "default 1.0"
        varchar slug "NULL"
        timestamp created_at
        timestamp updated_at
    }

    kanban_cards {
        bigint id PK
        bigint board_id FK
        bigint column_id FK "indice column_id + position"
        bigint edital_id FK "NULL"
        bigint startup_id FK "NULL"
        varchar title
        text description "NULL"
        varchar startup_name "NULL"
        double position "default 65536.0"
        json metadata "NULL"
        timestamp created_at
        timestamp updated_at
    }

    kanban_anexos {
        bigint id PK
        bigint card_id FK
        text nome_arquivo
        varchar disco
        varchar caminho
        bigint tamanho_bytes "default 0"
        varchar mime_type "NULL"
        timestamp created_at
        timestamp updated_at
    }

    kanban_exclusoes_pendentes {
        bigint id PK
        varchar disco
        varchar caminho
    }

    minutas {
        bigint id PK
        bigint startup_id FK "UK composta startup + edital + versao"
        bigint edital_id FK
        bigint user_id FK "NULL"
        bigint kanban_card_id FK "NULL"
        int versao "default 1"
        enum origem "ia, manual"
        bigint parent_minuta_id FK "NULL"
        varchar titulo_projeto "NULL"
        text ideia_projeto "NULL"
        longtext conteudo_gerado
        json secoes_estruturadas "NULL"
        varchar status "default concluido"
        varchar modelo_ia_usado "NULL"
        varchar autor_nome "NULL"
        timestamp created_at
        timestamp updated_at
        timestamp deleted_at "NULL, exclusao logica"
    }

    %% FK físicas (linha cheia). ON DELETE no rótulo.
    planos |o--o{ agencias : "plano_id SET NULL"
    planos |o--o{ agencias : "plano_upgrade_pendente_id SET NULL"
    planos |o--o{ agencias : "plano_agendado_id SET NULL"

    agencias |o--o{ users : "agencia_id CASCADE"
    agencias ||--o{ startups : "agencia_id CASCADE"
    agencias ||--o{ startup_portal_acessos : "agencia_id CASCADE"
    agencias |o--o{ kanban_boards : "agencia_id CASCADE"
    agencias |o--o{ termos_aceites : "agencia_id SET NULL"

    users |o--o{ termos_aceites : "user_id SET NULL"
    documentos_legais ||--o{ termos_aceites : "documento_termos_id RESTRICT"
    documentos_legais ||--o{ termos_aceites : "documento_privacidade_id RESTRICT"

    startups ||--o| startup_portal_acessos : "startup_id UK CASCADE"

    kanban_boards ||--o{ kanban_columns : "board_id CASCADE"
    kanban_boards ||--o{ kanban_cards : "board_id CASCADE"
    kanban_columns ||--o{ kanban_cards : "column_id CASCADE"
    editals |o--o{ kanban_cards : "edital_id SET NULL"
    startups |o--o{ kanban_cards : "startup_id SET NULL"
    kanban_cards ||--o{ kanban_anexos : "card_id CASCADE"

    startups ||--o{ minutas : "startup_id CASCADE"
    editals ||--o{ minutas : "edital_id CASCADE"
    users |o--o{ minutas : "user_id SET NULL"
    kanban_cards |o--o{ minutas : "kanban_card_id SET NULL"
    minutas |o--o{ minutas : "parent_minuta_id SET NULL"

    users ||--o{ edital_favoritos : "user_id CASCADE"
    editals ||--o{ edital_favoritos : "edital_id CASCADE"
    startups |o--o{ edital_favoritos : "startup_id CASCADE"

    users ||--o{ alerta_matches : "user_id CASCADE"
    startups ||--o{ alerta_matches : "startup_id CASCADE"
    editals ||--o{ alerta_matches : "edital_id CASCADE"

    users ||--o{ alerta_prazos : "user_id CASCADE"
    startups |o--o{ alerta_prazos : "startup_id SET NULL"
    editals ||--o{ alerta_prazos : "edital_id CASCADE"
    kanban_cards |o--o{ alerta_prazos : "kanban_card_id SET NULL"

    %% Ligações lógicas, sem FK no banco (linha tracejada)
    users |o..o{ personal_access_tokens : "tokenable polimorfica"
    startup_portal_acessos |o..o{ personal_access_tokens : "tokenable polimorfica"
    users |o..o| password_reset_tokens : "pelo email"
```

## Justificativa da modelagem

### Por que cada tabela existe

| Tabela | Por que existe |
|---|---|
| `planos` | Catálogo dos planos. Separado de `agencias` para que mudar preço ou cota valha para todas as consultorias do plano de uma vez. |
| `agencias` | O *tenant*. Todo dado de negócio chega até ela por FK, o que permite isolar cada consultoria (multi-tenant em banco único, com filtro por `agencia_id`). |
| `users` | Consultores e Administrador Global. `email` único na plataforma toda, porque o login é por e-mail. |
| `personal_access_tokens` | Tabela do Laravel Sanctum. Guarda o hash de cada token de API e as habilidades dele (`pagamento:gerenciar`, `portal-startup`). |
| `password_reset_tokens` | Tabela do Laravel para recuperação de senha. A PK é o e-mail: só existe um pedido válido por usuário. |
| `email_verificacoes_cadastro` | Verificação do e-mail **antes** do cadastro. Não tem FK para `users` porque o usuário ainda não existe. Guarda só hashes: nem o código nem o token aparecem em claro. |
| `documentos_legais` | Cada versão publicada dos Termos e da Política. `UK (tipo, versao)` impede publicar a mesma versão duas vezes; `vigente_tipo` único garante uma só vigente por tipo. |
| `termos_aceites` | Prova jurídica do aceite. Fica separada para poder sobreviver à exclusão da conta pelo prazo legal. |
| `startups` | Carteira de clientes de cada consultoria. `UK (agencia_id, cnpj)`: o mesmo CNPJ não se repete na mesma consultoria, mas duas consultorias podem atender a mesma empresa. |
| `startup_portal_acessos` | Credencial do portal da startup. Fica fora de `users` para não misturar cliente com membro da consultoria e para isolar os tokens. |
| `editals` | Editais capturados. É global, sem `agencia_id`: todas as consultorias veem o mesmo catálogo. |
| `edital_favoritos` | Tabela associativa N:N entre usuário e edital, com a startup como terceiro participante opcional. |
| `alerta_matches` | Alertas de compatibilidade já gerados. Persistir evita recalcular e permite marcar como lido. |
| `alerta_prazos` | Alertas de prazo já gerados, com controle de leitura e de envio de e-mail. |
| `kanban_boards`, `kanban_columns`, `kanban_cards` | Hierarquia quadro → coluna → card. Separadas para que as colunas possam variar e para ordenar cards dentro de cada coluna. |
| `kanban_anexos` | Um registro por arquivo enviado, com o tamanho em bytes para somar o espaço usado contra a cota do plano. |
| `kanban_exclusoes_pendentes` | Fila de arquivos físicos a apagar do disco. Separar a exclusão do arquivo da exclusão da linha evita perder o rastro se o disco falhar no meio de uma transação. |
| `minutas` | Cada versão de cada proposta, com a cadeia de versões. |

### Por que cada relacionamento tem essa cardinalidade

A cardinalidade sai direto da FK:

- **Lado "um"**: `||` (exatamente um) quando a FK é `NOT NULL`; `|o` (zero ou um) quando a FK aceita nulo.
- **Lado "muitos"**: sempre `o{` (zero ou muitos), porque nenhuma tabela-pai exige ter filhos.

| Relacionamento | Cardinalidade | ON DELETE | Por quê |
|---|---|---|---|
| planos → agencias (3 FKs) | `|o--o{` | SET NULL | São três papéis: plano atual, upgrade aguardando pagamento e downgrade agendado. Apagar um plano não pode apagar consultorias. |
| agencias → users | `|o--o{` | CASCADE | O Administrador Global não tem agência (FK nula). Apagar a consultoria apaga os membros, conforme a exclusão exigida pela LGPD. |
| agencias → startups | `||--o{` | CASCADE | Startup sempre pertence a uma consultoria. |
| agencias → startup_portal_acessos | `||--o{` | CASCADE | FK redundante (dá para chegar pela startup), mantida para que o middleware do portal confira o tenant sem um JOIN a mais. |
| agencias → kanban_boards | `|o--o{` | CASCADE | Coluna anulável na migration; na prática o quadro é criado por agência. |
| agencias / users → termos_aceites | `|o--o{` | SET NULL | O aceite **não pode** sumir junto com a conta. O vínculo vira nulo e a prova continua pelo HMAC do e-mail até `retencao_ate`. |
| documentos_legais → termos_aceites (2 FKs) | `||--o{` | RESTRICT | Duas FKs para a mesma tabela (termos e privacidade). RESTRICT impede apagar um documento que alguém já aceitou. |
| startups → startup_portal_acessos | `||--o|` | CASCADE | `startup_id` é **único**: no máximo uma credencial por startup. Por isso o lado "muitos" vira `o|`. |
| kanban_boards → kanban_columns / kanban_cards | `||--o{` | CASCADE | Coluna e card não existem sem quadro. |
| kanban_columns → kanban_cards | `||--o{` | CASCADE | Todo card está numa coluna. |
| editals / startups → kanban_cards | `|o--o{` | SET NULL | O processo continua no quadro mesmo se o edital ou a startup sumirem. `startup_name` guarda o nome para não ficar em branco. |
| kanban_cards → kanban_anexos | `||--o{` | CASCADE | O arquivo é do card. A exclusão física no disco é feita pela fila `kanban_exclusoes_pendentes`. |
| startups / editals → minutas | `||--o{` | CASCADE | Minuta sempre tem startup e edital. Como `startups` usa exclusão lógica, a cascata só acontece na exclusão física (cron depois de 30 dias ou cancelamento da conta). |
| users → minutas | `|o--o{` | SET NULL | Remover um membro não apaga as propostas que ele escreveu; `autor_nome` preserva a autoria. |
| kanban_cards → minutas | `|o--o{` | SET NULL | A minuta não depende do card para existir. |
| minutas → minutas | `|o--o{` | SET NULL | Autorrelacionamento da cadeia de versões. A primeira versão não tem pai. |
| users / editals → edital_favoritos | `||--o{` | CASCADE | O favorito não faz sentido sem usuário ou edital. |
| startups → edital_favoritos | `|o--o{` | CASCADE | A startup é opcional, mas se for apagada, os favoritos ligados a ela somem. |
| users / startups / editals → alerta_matches | `||--o{` | CASCADE | Os três são obrigatórios: o alerta é a combinação dos três. |
| users / editals → alerta_prazos | `||--o{` | CASCADE | O prazo é sempre de um edital e para um usuário. |
| startups / kanban_cards → alerta_prazos | `|o--o{` | SET NULL | Contexto opcional; o alerta continua válido sem ele. |

### Ligações lógicas (tracejadas, sem FK)

- **users / startup_portal_acessos → personal_access_tokens**: o Sanctum usa relação **polimórfica** (`tokenable_type` + `tokenable_id`). Um token pode ser de `User` ou de `StartupPortalAcesso`. O banco não consegue ter FK para duas tabelas, por isso a ligação é lógica. O `IsolarPortalStartup` usa o tipo do dono do token para separar as áreas.
- **users → password_reset_tokens**: a ligação é pelo e-mail, sem FK, como no Laravel padrão. Por isso o cancelamento de conta e a remoção de membro apagam esses registros explicitamente.

### Por que estas restrições de unicidade e estes índices

| Restrição | Objetivo |
|---|---|
| `users.email` UK | Login por e-mail. |
| `users.convite_token` UK | O token do link de convite identifica um único membro. |
| `startups (agencia_id, cnpj)` UK | Sem CNPJ duplicado na mesma consultoria. |
| `startup_portal_acessos.login` UK | Login do portal é global, porque a tela de login não pergunta a consultoria. |
| `editals.external_id` UK | Base da deduplicação dos spiders (`updateOrCreate`). |
| `alerta_matches (user, startup, edital)` UK | Impede o mesmo alerta duas vezes a cada verificação. |
| `alerta_prazos (user, edital, nivel_urgencia)` UK | Um alerta por nível: quando o prazo passa de "atenção" para "urgente", nasce outro alerta. |
| `minutas (startup, edital, versao)` UK | Números de versão únicos por proposta, contando também as versões excluídas logicamente. |
| Índices em `editals` (`deadline`, `status`, `fonte`, `status + fonte`) | Filtros e ordenação do Radar paginado no servidor. |
| `kanban_cards (column_id, position)` | Leitura dos cards já ordenados por coluna. |
| Índices `(…, lido)` nos alertas | Contadores de não lidos no menu. |

> Observação: `deadline` e `fonte` têm índice duas vezes, porque a migration de ajuste `add_performance_indexes_to_editals_table` repete índices que já estão em `create_editals_table`. Não muda o modelo, mas ocupa espaço à toa.

### Tabelas do framework que ficaram fora do diagrama

`cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs` e `sessions` existem (migrations `0001_01_01_*`), mas não se relacionam com o domínio. A `sessions.user_id` não tem FK, e a API usa tokens, não sessões.
