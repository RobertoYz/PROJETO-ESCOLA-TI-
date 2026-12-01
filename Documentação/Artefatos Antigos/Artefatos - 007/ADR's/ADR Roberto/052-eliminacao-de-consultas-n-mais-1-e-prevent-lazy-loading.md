# ADR 052: Eliminação de Consultas N+1 com Eager Loading e `preventLazyLoading` (`EDTAN-370`)

## Status
Implementado

## Data
Novembro de 2026

## Contexto e Problema (Jira EDTAN-370)
Vários pontos acessavam `$usuario->agencia` ou a agência de cada membro sem carregamento antecipado. No Eloquent, isso dispara uma consulta extra por acesso (*lazy loading*). O efeito é o padrão **N+1**: uma consulta para a lista e mais uma para cada item. O caso mais grave é o middleware `CheckPagamentoAtivo`, que roda em **todas** as rotas protegidas. A listagem da equipe fazia uma consulta por membro. Não havia nenhum mecanismo para detectar novos casos durante o desenvolvimento.

### Alternativas Consideradas e Rejeitadas
- **Corrigir só os casos conhecidos:** novos N+1 voltariam silenciosamente em mudanças futuras.
- **`preventLazyLoading()` também em produção:** lança exceção em qualquer acesso preguiçoso não previsto e poderia derrubar uma tela para o usuário final.
- **Cache da agência do usuário:** esconde o sintoma e cria risco de dados desatualizados (status de pagamento, plano) logo após um webhook.

---

## Decisão Arquitetural
1. **Eager loading nos pontos quentes:**
   - `loadMissing('agencia')` em `CheckPagamentoAtivo`, `AuthController::obterPerfil`, `StartupController::index` e `User::isOwner`;
   - `with('agencia')` em `EquipeService::listarMembros`.
   - `loadMissing` não refaz a consulta se a relação já foi carregada antes na mesma requisição.
2. **Detector em desenvolvimento:** `Model::preventLazyLoading(! app()->isProduction())` no `AppServiceProvider`, com `handleLazyLoadingViolationUsing` registrando no log o model e a relação, em vez de interromper a requisição.
3. **Teste de regressão:** o `RadarEditaisPaginadoTest` limita a quantidade de consultas por requisição.

---

## Justificativa
O número de consultas passa a ser constante por requisição, independente do tamanho das listas. Como o middleware de pagamento roda em toda rota protegida, economizar uma consulta nele reduz a carga do MySQL proporcionalmente ao tráfego total. O detector ligado só fora de produção dá visibilidade ao problema sem risco para o usuário.

---

## Consequências

### Positivas
- Menos idas ao banco por requisição, com menos tempo de conexão aberta no MySQL compartilhado.
- Novos casos de N+1 aparecem no log durante o desenvolvimento e nos testes.

### Negativas / Trade-offs
- O detector registra no log em vez de falhar, então depende de alguém ler o log.
- Em produção ele fica desligado, e um N+1 que escape dos testes não é sinalizado.

---

## Rastreabilidade
- **Demanda Jira** — `EDTAN-370`
- **ADRs relacionadas** — 018 e 042 de Roberto
- **Artefatos vinculados** — `AppServiceProvider`, `CheckPagamentoAtivo`, `AuthController`, `StartupController`, `User`, `EquipeService` e `RadarEditaisPaginadoTest`
