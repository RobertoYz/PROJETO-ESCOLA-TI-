# ADR 053: Redução de Requisições do Front — Verificação de Alertas a cada 6 h, Deduplicação e Cache de Perfil e Assinatura (`EDTAN-370`)

## Status
Implementado

## Data
Novembro de 2026

## Contexto e Problema (Jira EDTAN-370)
O cabeçalho global (`seletorGlobalStartup.js`) é carregado em todas as páginas internas. A cada navegação ele:
- disparava `POST /api/alertas/verificar` e `POST /api/alertas/prazos-criticos/verificar`, que cruzam o catálogo de editais com a startup e gravam alertas;
- buscava de novo o perfil (`/me`) e a assinatura (`/assinatura/atual`);
- em caso de falha, baixava a lista inteira de editais como alternativa.

Depois de criar uma startup, as verificações chegavam a rodar duas vezes em 2 segundos. Isso acontecia porque o horário da última verificação só era gravado depois da resposta, a seleção de startup apagava esse horário, e chamadas simultâneas na mesma página não eram agrupadas. Havia ainda o componente `centralPrazos.js`, que chamava uma rota inexistente.

### Alternativas Consideradas e Rejeitadas
- **Verificar alertas só no back-end, por agendamento:** é o destino ideal, mas exige processar todas as startups de todas as agências no scheduler, uma mudança maior que a entrega.
- **`localStorage` para perfil e assinatura:** o cache sobreviveria ao fechamento do navegador e aumentaria o risco de exibir plano ou dados de outra conta em computador compartilhado.
- **Remover a verificação ao trocar de startup:** a startup nova ficaria sem alertas até o próximo ciclo.

---

## Decisão Arquitetural
1. **Leitura separada da verificação:**
   - o sino só lê os alertas (`GET`, leve);
   - a verificação (`POST`, pesada) roda no máximo a cada 6 h por startup (`localStorage: alertas_verificados_em_<id>`), ou para uma startup nunca verificada ou com prazo vencido.
2. **Deduplicação:**
   - uma trava de 30 s (`alertas_verificando_<id>`) impede verificações simultâneas entre páginas e abas;
   - um mapa em memória (`promessasVerificacaoEmAndamento`) reaproveita a promessa em andamento na mesma página.
3. **Falha não bloqueia:** o horário de 6 h só é gravado se as duas verificações tiverem sucesso. Em erro de rede ou da API, a próxima navegação tenta de novo.
4. **Cache de sessão de 10 min** para perfil (`perfil_atualizado_em`) e assinatura (`assinatura_atual_cache`, `assinatura_atualizada_em`) no `sessionStorage`:
   - a tela de perfil força a atualização (`obterPerfilUsuario(true)`);
   - login, logout e `salvarToken` apagam o cache;
   - todo acesso ao storage é protegido por `try/catch` (modo privado, armazenamento bloqueado).
5. **Remoção** do fallback que baixava a lista de editais e do componente morto `centralPrazos.js`.

---

## Justificativa
Uma pessoa navega por várias páginas por minuto, e cada página repetia as mesmas chamadas. A maior parte se refere a dados que mudam pouco, como plano e perfil, ou que só precisam de atualização periódica, como os alertas de compatibilidade. Separar a leitura barata da verificação cara mantém o sino atualizado com uma fração da carga. O cache em `sessionStorage` dura só enquanto a aba está aberta e é invalidado em toda troca de identidade.

---

## Consequências

### Positivas
- Menos requisições por página e eliminação das verificações duplicadas.
- Menos escrita no banco, porque a verificação grava alertas.

### Negativas / Trade-offs
- Um alerta de compatibilidade de um edital recém-capturado pode levar até 6 h para aparecer, se a startup já tiver sido verificada no período.
- Uma mudança de plano feita em outra aba ou por outro membro pode levar até 10 min para aparecer no cabeçalho.
- A trava de 30 s depende do relógio e do `localStorage` do navegador; se o storage estiver indisponível, a deduplicação vale só dentro da página.

---

## Rastreabilidade
- **Demanda Jira** — `EDTAN-370`
- **ADRs relacionadas** — 037 de Roberto; 016 e 018 de Ademar
- **Artefatos vinculados** — `seletorGlobalStartup.js`, `servicoAutenticacao.js`, `perfil.js` e `centralPrazos.js` (removido)
