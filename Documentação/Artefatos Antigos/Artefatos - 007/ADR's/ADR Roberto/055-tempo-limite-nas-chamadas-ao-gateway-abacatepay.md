# ADR 055: Tempo Limite nas Chamadas ao Gateway AbacatePay (*Fail Fast*) (`EDTAN-370`)

## Status
Implementado

## Data
Novembro de 2026

## Contexto e Problema (Jira EDTAN-370)
`AbacatePayService` chamava a AbacatePay (`/checkouts/create` e `/checkouts/get`) sem tempo limite próprio, então valia o padrão de cerca de 30 s do cliente HTTP. A chamada é síncrona: o processo PHP fica preso enquanto espera. A hospedagem compartilhada limita os processos PHP simultâneos, em geral algumas dezenas. Numa apresentação com até 300 pessoas, uma lentidão do gateway poderia prender todos os processos e **parar o site inteiro**, não só o pagamento.

Pela relação *processos presos ≈ chegadas por segundo × tempo de espera*, com cerca de 1 pagamento por segundo e o gateway travado, seriam cerca de 30 processos presos com 30 s contra cerca de 10 com 10 s.

Três chamadores fazem a cobrança dentro de `DB::transaction` com `lockForUpdate` na agência: renovação, atualização da forma de pagamento e troca de plano. A trava da agência durava o mesmo tempo que a espera.

### Alternativas Consideradas e Rejeitadas
- **Criar a cobrança em fila com consulta periódica pelo navegador:** tira a espera do processo web, mas o usuário precisa do link de checkout para continuar. O ganho não compensa a complexidade para a entrega.
- **Repetir automaticamente a chamada (*retry*):** uma resposta perdida após a criação geraria uma segunda cobrança para a mesma agência.
- **Tempo limite muito curto (2 a 3 s):** cobranças válidas falhariam em momentos de latência normal do gateway.

---

## Decisão Arquitetural
1. **Configuração:** `services.abacatepay.timeout` (padrão 10 s) e `services.abacatepay.connect_timeout` (padrão 5 s), via `ABACATEPAY_TIMEOUT` e `ABACATEPAY_CONNECT_TIMEOUT`, documentadas nos `.env.example`.
2. **Cliente único:** o método privado `criarClienteHttp()` aplica token, `connectTimeout` e `timeout` nas duas chamadas.
3. **Tratamento de `ConnectionException`:**
   - em `gerarCobranca()`: registra `Log::warning` com contexto técnico (sem chave de API nem dados pessoais) e lança uma exceção com a mensagem "O serviço de pagamento está demorando para responder. Tente novamente em instantes.";
   - em `consultarStatusCobranca()`: registra o aviso e devolve `null`, como já fazia em outras falhas.
4. **Sem retry automático.**
5. **Chamadores:**
   - `AssinaturaController@trocarPlano` passou a tratar a exceção, preservando `HttpResponseException` e `HttpException` (403/409/422);
   - `PagamentoController@recuperarLinkPagamento` deixou de devolver erro 500 genérico;
   - `PlanoController@selecionarPlano` expõe a mensagem amigável.
6. **Teste** `AbacatePayTimeoutTest` (8 testes): falha de conexão simulada com `Http::fake`, aplicação dos valores da configuração e respostas tratadas nos endpoints reais.

---

## Justificativa
Falhar rápido isola o impacto de um serviço externo lento: quem está pagando recebe uma mensagem clara e pode tentar de novo, e o resto do site continua atendendo. O tempo limite vale só entre o servidor e a AbacatePay. A conexão do usuário não conta, então uma internet lenta do cliente não causa falha. Ao reduzir a espera, a trava pessimista da agência também passa a durar no máximo 10 s.

---

## Consequências

### Positivas
- Uma lentidão do gateway deixa de esgotar os processos PHP do site.
- A mensagem ao usuário é amigável, e o detalhe técnico fica só no log.

### Negativas / Trade-offs
- Se a AbacatePay criar a cobrança mas a resposta passar de 10 s, o usuário vê erro e, ao tentar de novo, gera outra cobrança. A anterior expira sem pagamento, e o fluxo de pagamento pendente já reaproveita cobranças ativas.
- Os três fluxos com `lockForUpdate` ainda seguram a trava da própria agência durante a chamada externa (até 10 s). Tirar a chamada de dentro da transação fica como evolução futura.
- Os controllers concatenam `getMessage()` de exceções genéricas. Mensagens técnicas são filtradas pelo front (`api.js`), mas o ideal seria padronizar exceções de domínio.

---

## Rastreabilidade
- **Demanda Jira** — `EDTAN-370`
- **ADRs relacionadas** — 012, 014, 032, 034, 035 e 043 de Roberto
- **Artefatos vinculados** — `AbacatePayService`, `config/services.php`, `AssinaturaController`, `PagamentoController`, `PlanoController`, `.env.example`, `.env.docker.example`, `.env.production.example` e `AbacatePayTimeoutTest`
