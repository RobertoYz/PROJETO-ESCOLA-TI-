# Técnicas de performance aplicadas no Anjo Nexus (EDTAN-370)

Este documento explica **o que** foi feito para deixar o Anjo Nexus mais rápido e **por que** cada técnica funciona. Ele foi escrito para apresentação e para quem for manter o sistema.

## Ponto de partida: medir antes de mexer

Antes de qualquer otimização, criamos um **teste de carga** com o k6 (`testes-carga/teste-carga.js`). Ele simula até 100 pessoas logadas, ao mesmo tempo, navegando pelo sistema como uma pessoa faria: abre o início, o Radar de Editais, o Kanban, as Minutas e a assinatura, e faz pausas de leitura entre as telas. O teste só faz leituras, então não cria dados, não gasta créditos de IA e não mexe em pagamento.

A primeira medição mostrou o problema com clareza:

- 95% das respostas levavam até **13,6 segundos** (p95);
- o sistema atendia só **6,4 requisições por segundo**;
- cada visita ao Radar baixava **~977 KB**, a lista inteira de editais.

Com isso, sabíamos onde estava o gargalo antes de mudar o código. Cada técnica abaixo ataca uma causa medida.

---

## 1. Paginação e filtros no servidor (o maior ganho)

**Problema.** O Radar de Editais pedia ao servidor **todos** os editais, com o texto completo de cada um. Depois, o navegador filtrava, buscava e ordenava tudo localmente. A cada visita, o servidor lia o catálogo inteiro do banco, montava cerca de 1 MB de resposta e enviava pela rede. Com várias pessoas ao mesmo tempo, as requisições faziam fila.

**Técnica.** O servidor passou a fazer o trabalho pesado e a devolver só o que a tela mostra:

- **Paginação:** cada resposta traz 20 editais, com no máximo 50. O botão "Carregar mais" busca a próxima página.
- **Filtros no banco:** agência, favoritos e orçamento mínimo viram `WHERE` em SQL, e o banco devolve só as linhas que interessam.
- **Ordenação no banco:** prazo, orçamento e título viram `ORDER BY ... LIMIT ... OFFSET`, sem carregar o resto.
- **Projeção de colunas:** a listagem lê só as colunas que o card usa. O texto completo do edital, que é a coluna mais pesada, não é lido na listagem; quando falta um objetivo, o banco recorta só o começo do texto (`SUBSTR`).
- **Endpoint de detalhe:** a tela de detalhe pede um único edital (`GET /api/editais/{id}`), em vez de baixar a lista inteira para achar um.
- **Busca com espera e cancelamento:** a busca por texto espera o usuário parar de digitar por 350 ms (*debounce*) e cancela a busca anterior (`AbortController`). Assim, digitar uma palavra não gera uma requisição por letra.

**Resultado.** A resposta do Radar caiu de **~950 KB para ~13 KB**, cerca de 70 vezes menor. O tempo de resposta (p95) do sistema inteiro caiu de **15,5 s para 0,38 s**.

**Compatibilidade.** Chamadas sem os parâmetros de paginação continuam recebendo o formato antigo. Por isso o aplicativo mobile, que ainda não foi atualizado, continua funcionando.

---

## 2. Índices no banco de dados

**Problema.** Sem índice, o banco precisa ler a tabela inteira para achar as linhas de um filtro ou para ordenar (*full table scan*).

**Técnica.** Criamos índices nas colunas usadas em filtros e ordenação:

- `editals`: `deadline` (ordenação por prazo), `status` e `fonte` (filtro por agência);
- `kanban_cards`: índice composto `(column_id, position)`, que é exatamente a forma como o Kanban busca e ordena os cards de cada coluna.

Um índice funciona como o índice de um livro: o banco vai direto às linhas certas, sem ler tudo. Os índices foram colocados nas próprias migrations de criação das tabelas, seguindo a regra do projeto de ter só migrations `create_*`.

---

## 3. Eliminação de consultas N+1

**Problema.** O padrão N+1 acontece quando o código busca uma lista (1 consulta) e depois, para cada item, faz mais uma consulta para buscar um dado relacionado (N consultas). Com 50 membros de equipe, por exemplo, seriam 51 consultas em vez de 2.

**Técnica.**

- **Carregamento antecipado** (*eager loading*), com `with('agencia')` e `loadMissing('agencia')` nos pontos que acessavam a agência do usuário: o middleware de pagamento, o perfil, a lista de startups, a verificação de titular e a lista da equipe.
- **Detector automático:** `Model::preventLazyLoading()` fica ligado fora de produção. Se alguém escrever um código N+1 no futuro, o problema aparece no log durante o desenvolvimento. Em produção o detector fica desligado, para nunca derrubar uma tela.
- Um teste do Radar verifica um **limite de consultas por requisição**, para o problema não voltar.

---

## 4. Cache no navegador e compressão (Apache)

**Problema.** A cada página, o navegador baixava de novo todos os CSS e JS, sem compressão.

**Técnica.** Configuramos o `.htaccess` do Apache:

- **Compressão gzip/deflate** de HTML, CSS, JS, JSON e SVG. Texto costuma encolher de 70% a 80%.
- **Cache longo e imutável (1 ano)** para CSS, JS e fontes. Isso só é seguro porque esses arquivos são **versionados** (*cache busting*): todo link tem `?v=AAAAMMDD`. Quando um arquivo muda, a versão muda, e o navegador entende que é outro arquivo e baixa de novo. Sem mudança, ele nem pergunta ao servidor.
- **HTML sem cache:** é o HTML que aponta para as versões novas, então ele sempre é buscado de novo.
- **Imagens com 7 dias**, sem `immutable`, porque não são versionadas.
- **API nunca em cache:** respostas de `/api` e `/sanctum` levam `no-store`, para nunca mostrar dados de um usuário a outro nem dados antigos.
- **APK sem cache**, para o download do aplicativo ser sempre a versão mais recente.

**Cuidado aplicado.** Com cache de 1 ano, um único arquivo com a versão errada faz o mesmo módulo JavaScript carregar duas vezes, como se fossem dois arquivos diferentes. Em toda atualização conferimos que nenhum arquivo ficou com versão antiga.

---

## 5. Menos requisições do front-end

**Problema.** Cada página fazia chamadas repetidas: o perfil e a assinatura eram buscados de novo a cada navegação, e a verificação de alertas (pesada, porque cruza editais com a startup) rodava em toda página, às vezes duas vezes seguidas.

**Técnica.**

- **Cache de curta duração no navegador:** perfil e assinatura ficam 10 minutos no `sessionStorage`. O cache é apagado no login, no logout e na troca de token, para não mostrar dados de outra conta. A tela de perfil sempre busca a versão mais recente.
- **Leitura separada da verificação nos alertas:** o sino só *lê* os alertas (`GET`, que é leve). A *verificação* (`POST`, que é pesada) roda no máximo a cada 6 horas por startup.
- **Deduplicação de requisições:**
  - uma trava de 30 s impede duas verificações ao mesmo tempo, mesmo entre abas;
  - na mesma página, chamadas simultâneas reaproveitam a mesma requisição em andamento (*in-flight deduplication*);
  - se a verificação falhar, o horário não é registrado, e a próxima navegação tenta de novo.
- **Remoção de código morto** que chamava uma rota inexistente.

---

## 6. Configuração otimizada do Laravel em produção

**Técnica.**

- **`php artisan optimize`** no deploy: guarda em cache a configuração, as rotas e os eventos. Sem isso, o Laravel relê e interpreta vários arquivos de configuração a cada requisição.
- **Toda leitura do `.env` passa por `config()`:** com a configuração em cache, `env()` chamado fora da pasta `config/` devolve vazio. Movemos as chaves das IAs, a senha do admin e os prazos de expurgo para arquivos de `config/`. Assim o `optimize` pode ser usado sem quebrar nada.
- **Log só de avisos e erros** (`LOG_LEVEL=warning`): menos escrita em disco a cada requisição.
- **Cache em arquivo** (`CACHE_STORE=file`): na hospedagem compartilhada não há Redis, e o cache no banco aumentaria a carga do MySQL.

---

## 7. Proteção contra serviços externos lentos (*timeout*)

**Problema.** Na hospedagem compartilhada há um número limitado de processos PHP. A chamada à AbacatePay não tinha tempo limite próprio, então valia o padrão de 30 segundos. Se a AbacatePay ficasse lenta, cada pessoa pagando prenderia um processo por até 30 s, e com poucas dezenas de pagamentos simultâneos **o site inteiro** pararia.

**Técnica.**

- tempo limite de **10 s** na resposta e de **5 s** na conexão, configuráveis pelo `.env`;
- quando o tempo esgota, a pessoa vê uma mensagem amigável ("tente novamente em instantes") e o detalhe técnico vai para o log;
- **sem repetição automática**, porque repetir a criação de uma cobrança poderia cobrar duas vezes.

É uma aplicação do princípio de **falhar rápido** (*fail fast*): é melhor um pagamento falhar em 10 s do que o sistema todo parar esperando.

---

## 8. Ambiente de teste mais fiel à produção

O Docker local usava o servidor de desenvolvimento do PHP (`php -S`), que atende **uma requisição por vez**. Isso distorcia o teste de carga: o gargalo medido era o próprio servidor, não o código. Ligamos **8 workers** (`PHP_CLI_SERVER_WORKERS`), e o servidor local passou a atender em paralelo, como o Apache faz em produção.

---

## Resumo dos resultados

| Medição | Antes | Depois |
|---|---|---|
| Tempo de resposta p95 | 13,6 s | **0,38 s** |
| Tempo médio | 6,45 s | **0,19 s** |
| Requisições atendidas por segundo | 6,4 | **14,2** (*) |
| Dados trafegados em 3 min | 195 MB | **19 MB** |
| Resposta do Radar | ~950 KB | **~13 KB** |

Na coluna "Antes", o p95 e as requisições por segundo vêm da primeira medição; o tempo médio e os dados trafegados vêm da medição feita logo antes do Radar paginado (p95 de 15,5 s nessa rodada).

(*) O limite agora é a demanda do próprio teste, que faz pausas de leitura entre as telas, e não mais a capacidade do servidor.

## Próximos passos planejados

- **Cache da nota de compatibilidade:** na ordenação padrão, a nota de cada edital é calculada a cada pedido. Guardar o resultado por startup elimina esse cálculo repetido quando o catálogo crescer.
- **Geração de minutas em fila:** a geração com IA leva vários segundos e prende uma requisição. Com uma fila (*job* em segundo plano), o servidor responde na hora e a tela acompanha o progresso.
- **Atualizar o aplicativo mobile** para usar o Radar paginado.
