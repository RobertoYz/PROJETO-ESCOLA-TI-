# ADR 056: Workers Paralelos no Servidor PHP do Docker Local (`PHP_CLI_SERVER_WORKERS`) (`EDTAN-370`)

## Status
Implementado

## Data
Novembro de 2026

## Contexto e Problema (Jira EDTAN-370)
O container `back` do ambiente Docker local serve a API com o servidor embutido do PHP (`php -S`), que por padrão atende **uma requisição por vez**. No teste de carga (ADR 048), as requisições de 100 usuários simultâneos faziam fila nesse único processo. O teste media o limite do servidor de desenvolvimento, não o do código, e limitava o sistema a cerca de 6 req/s independente das otimizações. Em produção, o Apache atende várias requisições em paralelo, então o ambiente local não refletia a produção.

### Alternativas Consideradas e Rejeitadas
- **Trocar `php -S` por Nginx + PHP-FPM no Docker:** mais fiel à produção, mas exige um container novo, configuração própria e mudança no fluxo de desenvolvimento da equipe.
- **`php artisan serve`:** usa o mesmo servidor embutido por baixo, com a mesma limitação.
- **Rodar o teste de carga só contra produção:** proibido pelas restrições do projeto (ADR 048).

---

## Decisão Arquitetural
1. A variável `PHP_CLI_SERVER_WORKERS`, padrão 8, é declarada no serviço `back` do `docker-compose.yml`, documentada no `.env.docker.example` e exportada pelo `entrypoint.sh` antes do `php -S`. Com ela, o servidor embutido cria processos filhos que atendem em paralelo (suportado em Linux).
2. O log de inicialização mostra a quantidade de workers.
3. O `entrypoint.sh` passa a executar a versão montada a partir da pasta do projeto, com proteção contra execução recursiva via `realpath`. Mudanças no script valem sem `--build`. O repositório força finais de linha LF (`.gitattributes`), evitando erro de CRLF no Windows.
4. Nenhuma mudança afeta produção (Apache/HostGator).

---

## Justificativa
É a menor mudança que torna o teste de carga útil: uma variável de ambiente, sem container novo. Com 8 workers, o mesmo teste passou a medir o comportamento da aplicação. Junto com o Radar paginado (ADR 049), o p95 caiu de 15,5 s para 0,38 s. O MySQL usou no máximo 7 de 151 conexões, bem abaixo do limite.

---

## Consequências

### Positivas
- O ambiente local fica mais próximo da concorrência de produção, e os testes de carga passam a medir a aplicação.
- O desenvolvimento com vários usuários ou abas simultâneas fica mais fluido.

### Negativas / Trade-offs
- Com todos os workers ocupados, o `php -S` recusa novas conexões em vez de enfileirar. No perfil `medio`, isso gerou 4,9% de falhas sem nenhum erro no Laravel. É um limite do servidor de desenvolvimento, não da aplicação, e precisa ser explicado ao interpretar os resultados.
- Como o Radar e os workers entraram entre as mesmas duas medições, o ganho de cada um não pode ser separado nos números.
- O `php -S` continua não sendo recomendado para produção. Um teste mais fiel exigiria PHP-FPM.

---

## Rastreabilidade
- **Demanda Jira** — `EDTAN-370`
- **ADRs relacionadas** — 048 e 049 de Roberto; 017 de Ademar
- **Artefatos vinculados** — `docker-compose.yml`, `back/docker/entrypoint.sh` e `.env.docker.example`
