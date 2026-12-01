# ADR 049: Radar de Editais Paginado com Filtros, Busca e Ordenação no Servidor (`EDTAN-370`)

## Status
Implementado

## Data
Novembro de 2026

## Contexto e Problema (Jira EDTAN-370)
`GET /api/editais` executava `Edital::query()->get()` e devolvia **todos** os editais com todas as colunas, inclusive o texto integral (`conteudo_completo`). A resposta tinha ~950 KB. O Radar (`buscaEditais.js`) filtrava, buscava e ordenava tudo no navegador, e a tela de detalhe baixava a lista inteira só para achar um edital. No teste de carga (ADR 048), essa rota concentrava quase todo o tráfego (195 MB em 3 minutos) e mantinha o p95 acima de 13 s. O custo crescia com o catálogo, alimentado diariamente pelos spiders.

### Alternativas Consideradas e Rejeitadas
- **Só comprimir a resposta (gzip):** reduziria a transferência, mas o servidor continuaria lendo e serializando o catálogo inteiro a cada visita.
- **Cachear a lista completa no servidor:** a nota de compatibilidade e os favoritos variam por usuário e startup, então o cache precisaria de uma cópia por combinação.
- **Trocar o formato da rota sem compatibilidade:** quebraria o aplicativo mobile (`mobile/www`), que ainda consome o formato antigo.

---

## Decisão Arquitetural
1. **Camada de serviço `RadarEditaisService`** concentra a regra do Radar, que antes estava espalhada entre o controller e o front. O cálculo de compatibilidade foi movido para ela sem alteração da regra.
2. **Filtros e ordenação no banco quando possível:**
   - `fonte` (várias ao mesmo tempo), favoritos e orçamento mínimo viram `WHERE`;
   - prazo, orçamento e título viram `ORDER BY` com `LIMIT/OFFSET`.
3. **Regras textuais em PHP sobre colunas enxutas.** Busca sem acento, perfil do beneficiário, abrangência, compatibilidade mínima e ordenação por compatibilidade dependem da nota da startup e de sinônimos regionais. Elas rodam em PHP, mas sem ler `conteudo_completo`. Quando falta objetivo, o banco devolve só os primeiros 6.000 caracteres via `SUBSTR`.
4. **Paginação com limite:**
   - `per_page` padrão de 20 e máximo de 50;
   - a resposta traz `data` e `meta` (`total`, `last_page`, `ordenacao`);
   - na página 1, `meta` também traz os contadores por agência e de favoritos, calculados sobre o catálogo inteiro.
5. **Compatibilidade retroativa:** chamadas sem `page`/`per_page` recebem o formato antigo.
6. **Endpoint de detalhe** `GET /api/editais/{id}` com `whereNumber('id')`, para não capturar `/editais/favoritos`. Um id inexistente responde 404, e a tela mostra um aviso em vez de abrir outro edital.
7. **Front:**
   - cada filtro dispara nova busca no servidor;
   - a busca por texto usa *debounce* de 350 ms e cancela a requisição anterior com `AbortController`;
   - a paginação é por "Carregar mais", com status `role="status"` e foco no primeiro item novo.
8. **Testes:** `RadarEditaisPaginadoTest` (23 testes) cobre cada filtro, busca, as 4 ordenações, favoritos com e sem login, isolamento entre agências, formato antigo, detalhe e 404, e um limite de consultas por requisição.

---

## Justificativa
Transferir ao cliente só o que a tela exibe é o princípio da paginação no servidor. A resposta caiu de ~950 KB para ~13 KB por página, e o p95 do teste de carga caiu de 15,5 s para 0,38 s. As regras do front foram portadas sem mudança, então os resultados mostrados ao usuário são os mesmos. O formato antigo preservado permite evoluir o app mobile depois, sem uma troca simultânea.

---

## Consequências

### Positivas
- Menos banda, memória e serialização por requisição. A tela de detalhe passou de ~1 MB para ~2,7 KB.
- A regra do Radar fica testável no back-end, em um único lugar.

### Negativas / Trade-offs
- Na ordenação padrão (compatibilidade) e nos filtros textuais, o servidor ainda carrega as colunas enxutas de todos os editais filtrados e calcula a nota de cada um a cada página. Com 634 editais isso é rápido, mas cresce com o catálogo. O próximo passo planejado é um cache da nota por startup.
- A paginação por `OFFSET` pode repetir ou pular um item se o catálogo mudar entre duas páginas.
- No SQLite dos testes a ordenação por título diferencia acentos, ao contrário do MySQL (`utf8mb4_unicode_ci`).
- O app mobile continua recebendo o formato antigo, pesado, até ser atualizado.

---

## Rastreabilidade
- **Demanda Jira** — `EDTAN-370`
- **ADRs relacionadas** — 048, 051 e 052 de Roberto
- **Artefatos vinculados** — `RadarEditaisService`, `EditalController@index/show`, `routes/api.php`, `servicoEditais.js`, `buscaEditais.js`, `detalheEdital.js`, `radar.css` e `RadarEditaisPaginadoTest`
