# ADR 054: Cache de Configuração com `optimize`, Migração de `env()` para `config()` e Ordem da Rota de Deploy (`EDTAN-370`)

## Status
Implementado

## Data
Novembro de 2026

## Contexto e Problema (Jira EDTAN-370)
Na hospedagem compartilhada, sem acesso SSH, o deploy é feito por uma rota protegida (`/api/deploy/executar-migracoes`). Ela rodava as migrations e o `AdminGlobalSeeder`, mas não guardava a configuração em cache. Sem cache, o Laravel lê e interpreta os arquivos de `config/` e o `.env` a cada requisição.

Ligar `php artisan optimize` tem um efeito colateral conhecido: com a configuração em cache, `env()` chamado fora de `config/` devolve `null`. Vários pontos dependiam disso:
- as chaves de IA em `MinutaAiService` e `DeepSeekService`;
- o e-mail e a senha do admin global no seeder;
- os prazos de expurgo em `ProcessarCicloAssinaturas`.

Além disso, um banco recriado não tinha os Termos de Uso e a Política de Privacidade publicados, e o cadastro falhava com "Documentos vigentes indisponíveis".

### Alternativas Consideradas e Rejeitadas
- **Não usar `optimize`:** manteria a leitura de configuração a cada requisição.
- **Rodar `config:cache` sem revisar o código:** as chaves de IA e a senha do admin ficariam vazias em produção sem nenhum erro aparente até o uso.
- **Publicar os documentos legais manualmente no banco:** dependeria de lembrar um passo extra a cada recriação.

---

## Decisão Arquitetural
1. **Toda leitura do ambiente passa por `config()`:**
   - `config/services.php` ganhou o bloco `ia` (`gemini_keys`, `deepseek_keys`, `groq_keys`) e, depois, `abacatepay.timeout`/`connect_timeout` (ADR 055);
   - novos `config/admin.php` (credenciais do admin global) e `config/assinaturas.php` (`dias_expurgo_nunca_pago`, `dias_expurgo_suspensa`);
   - `getRandomKey(string $configKey)` lê `config("services.ia.{$configKey}")`.
2. **Ordem da rota de deploy:** `optimize:clear` → `migrate --force` → `db:seed DocumentoLegalSeeder` → `db:seed AdminGlobalSeeder` → `optimize`. A limpeza vem antes das migrations para elas lerem a configuração atual. O `optimize` vem por último para guardar o estado final.
3. **`DocumentoLegalSeeder` no deploy:** ele só publica a versão inicial quando não existe nenhuma (`somenteInicial`), então pode rodar em todo deploy sem duplicar documentos.
4. **`.env.production.example`:** `LOG_LEVEL=warning` e `CACHE_STORE=file`.
5. **Teste** `ConfigOptimizacaoTest`: confere a rotação de chaves via `config()` com `Http::fake` e a senha do seeder com `Hash::check`.

---

## Justificativa
O cache de configuração, rotas e eventos é a recomendação oficial do Laravel para produção e reduz trabalho fixo em toda requisição. Migrar `env()` para `config()` é pré-requisito para usá-lo com segurança. A rota de deploy passou a deixar o ambiente completo (esquema, documentos legais, admin e caches) em um único acesso, o que importa numa hospedagem sem terminal.

---

## Consequências

### Positivas
- Menos leitura de disco e de interpretação de arquivos por requisição.
- Um banco recriado em produção já sai com os documentos legais, e o cadastro funciona.

### Negativas / Trade-offs
- **Toda mudança no `.env` do servidor só vale depois de rodar a rota de deploy de novo**, porque a configuração fica em cache.
- Qualquer `env()` novo fora de `config/` volta a quebrar silenciosamente em produção. A regra foi registrada no documento de arquitetura.
- O token da rota de deploy continua fixo no código, uma pendência de segurança conhecida e adiada.

---

## Rastreabilidade
- **Demanda Jira** — `EDTAN-370`
- **ADRs relacionadas** — 045 de Roberto; 008 e 017 de Ademar
- **Artefatos vinculados** — `routes/api.php` (rota de deploy), `config/services.php`, `config/admin.php`, `config/assinaturas.php`, `MinutaAiService`, `DeepSeekService`, `AdminGlobalSeeder`, `DocumentoLegalSeeder`, `ProcessarCicloAssinaturas`, `.env.production.example` e `ConfigOptimizacaoTest`
