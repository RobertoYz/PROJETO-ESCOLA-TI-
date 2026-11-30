# ADR 048: Teste de Carga com k6 como Critério Objetivo de Performance (`EDTAN-370`)

## Status
Implementado

## Data
Novembro de 2026

## Contexto e Problema (Jira EDTAN-370)
A banca questionou se o Anjo Nexus suportaria um grande volume de requisições. Não havia medição de capacidade, então qualquer otimização seria um palpite sobre onde estava o gargalo. O teste também precisava respeitar duas restrições do projeto: não consumir créditos das APIs de IA nem do gateway de pagamento, e não sobrecarregar a hospedagem compartilhada de produção.

### Alternativas Consideradas e Rejeitadas
- **Testar contra o site no ar** (`anjonexus.com.br`): pode derrubar a hospedagem compartilhada, afetar outros clientes do servidor e violar os termos da HostGator.
- **Apache JMeter:** exige interface gráfica e configuração em XML, o que dificulta versionar o cenário junto com o código.
- **Roteiro que inclui geração de minutas:** cada execução gastaria créditos das APIs de IA.

---

## Decisão Arquitetural
1. O script `testes-carga/teste-carga.js` (k6) roda via imagem Docker `grafana/k6`, sem instalação, contra o Docker local (`host.docker.internal:8000`).
2. O roteiro **só faz leituras**:
   - faz login uma vez, no `setup()`;
   - cada usuário virtual percorre perfil, contador de alertas, Radar (página 1), Kanban, consumo e lista de minutas e assinatura, com pausas de leitura aleatórias entre as telas.
3. Há três perfis de carga: `leve` (até 20 usuários), `medio` (até 100) e `pesado` (até 300).
4. As metas ficam declaradas no próprio script: menos de 1% de erros (`http_req_failed`) e 95% das respostas abaixo de 800 ms (`p(95)`).
5. O script recusa rodar sem uma conta de teste (`EMAIL`/`SENHA`) e documenta a proibição de uso contra produção.

---

## Justificativa
Uma medição reproduzível transformou "o sistema aguenta?" em números comparáveis entre versões. A primeira execução mostrou p95 de 13,6 s, 6,4 req/s e respostas de ~977 KB no Radar, e apontou a listagem de editais como gargalo principal. Isso orientou a priorização das ADRs 049 a 056. O k6 descreve o cenário em JavaScript, a mesma linguagem do front, e o script fica versionado no repositório.

---

## Consequências

### Positivas
- Cada otimização é validada com antes e depois. O p95 caiu de 13,6 s para 0,38 s ao fim da branch.
- O teste não gera custo de IA nem de pagamento e não toca em produção.

### Negativas / Trade-offs
- O k6 chama a API direto, sem navegador e sem Apache. Ganhos de cache do navegador, compressão e redução de chamadas do front (ADRs 050 e 053) não aparecem na medição.
- O ambiente local não reproduz a hospedagem compartilhada (limite de processos PHP e MySQL compartilhado). Os números indicam tendência, não a capacidade exata de produção.
- O servidor `php -S` do Docker limitava o próprio teste até receber workers (ADR 056).

---

## Rastreabilidade
- **Demanda Jira** — `EDTAN-370`
- **ADRs relacionadas** — 049 a 056 de Roberto
- **Artefatos vinculados** — `testes-carga/teste-carga.js`
