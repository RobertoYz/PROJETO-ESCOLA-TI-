# ADR 051: Índices de Banco em `editals` e `kanban_cards` nas Migrations de Criação (`EDTAN-370`)

## Status
Implementado

## Data
Novembro de 2026

## Contexto e Problema (Jira EDTAN-370)
As consultas mais frequentes filtram e ordenam por colunas sem índice:
- o Radar filtra editais por `fonte` e `status` e ordena por `deadline`;
- o Kanban busca os cards de cada coluna em ordem de `position`.

Sem índice, o MySQL percorre a tabela inteira (*full table scan*) e ordena em memória. O custo cresce com o volume: os spiders acrescentam editais todos os dias, e cada agência acumula cards. O projeto também tem uma convenção: o esquema fica só em migrations `create_*`, porque o banco é recriado com `migrate:fresh --seed` (ADR 031).

### Alternativas Consideradas e Rejeitadas
- **Migration incremental `add_indexes_*`:** violaria a convenção do esquema consolidado em migrations de criação.
- **Índice em todas as colunas filtráveis:** cada índice extra torna mais lentas as gravações dos spiders e ocupa disco sem ganho de leitura proporcional.
- **Índices separados `column_id` e `position` no Kanban:** o MySQL usaria só um deles por consulta. O índice composto atende o filtro e a ordenação de uma vez.

---

## Decisão Arquitetural
1. Na migration `create_editals_table`: `index('deadline')`, `index('status')` e `index('fonte')`.
2. Na migration `create_kanban_cards_table`: índice composto `index(['column_id', 'position'])`, na mesma ordem da consulta (`WHERE column_id = ? ORDER BY position`).
3. Os índices são criados junto com a tabela. Em produção, as tabelas já existentes recebem os índices quando o banco é recriado.

---

## Justificativa
Os índices atendem exatamente às colunas das consultas mais executadas. O índice composto do Kanban é o padrão para "filtrar por A e ordenar por B": o banco lê as linhas já na ordem final, sem etapa de ordenação. Com o Radar paginado (ADR 049), os filtros por `fonte` e as ordenações por prazo passaram a usar esses índices diretamente no `WHERE`/`ORDER BY`.

---

## Consequências

### Positivas
- Consultas do Radar e do Kanban deixam de crescer linearmente com o tamanho das tabelas.
- O esquema continua consolidado em migrations de criação, coerente com a ADR 031.

### Negativas / Trade-offs
- Cada `INSERT`/`UPDATE` dos spiders e de movimentação de cards atualiza também os índices, um custo pequeno nas gravações.
- Como não há migration incremental, um banco de produção já existente só recebe os índices quando for recriado ou com a criação manual dos índices.
- `status` tem poucos valores distintos (baixa seletividade), então o índice ajuda menos isolado do que combinado com os outros filtros.

---

## Rastreabilidade
- **Demanda Jira** — `EDTAN-370`
- **ADRs relacionadas** — 031 e 049 de Roberto; 001 e 002 de Pedro (Kanban)
- **Artefatos vinculados** — `2026_09_01_131306_create_editals_table.php` e `2026_10_11_000003_create_kanban_cards_table.php`
