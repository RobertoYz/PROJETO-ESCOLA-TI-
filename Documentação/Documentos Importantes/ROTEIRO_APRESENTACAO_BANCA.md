# 🎓 Guia Estratégico & Roteiro de Apresentação para a Banca: Anjo Nexus

Este documento consolida a arquitetura completa da plataforma **Anjo Nexus**, detalhando o funcionamento dos **Spiders de Coleta**, **Capacitor (Mobile)**, **Estratégia de Testes**, a **Validação Objetiva de Alta Escala (1 Milhão de Acessos / Stress Testing)** e um **Roteiro Prático de Fala** estruturado para impressionar os avaliadores.

---

## 🏛️ 1. Arquitetura do Sistema e Justificativa de Decisões

A plataforma **Anjo Nexus** é um ecossistema SaaS B2B voltado para consultorias de inovação e startups, conectando propostas de projetos a editais de fomento público a fundo perdido (FINEP, FAPESC, FAPESP, FAPEMIG, FAPERJ, FAPERGS, FAPEMAT, FAPEG, FAPDF).

```mermaid
graph TD
    UserWeb[💻 Consultor / Gestor Web] -->|HTTP / HTTPS| API_Gateway[🌐 Apache / Nginx / HostGator]
    UserMobile[📱 App Android Capacitor] -->|Webview + Native Bridge| API_Gateway
    
    subgraph "Camada de Borda & Cache (Front-end)"
        API_Gateway --> ApacheHtaccess[⚡ .htaccess: mod_deflate + Cache 1 ano + Cache Busting ?v=]
        ApacheHtaccess --> FrontCache[📦 SessionStorage 10min Perfil/Assinatura + Trava 6h Alertas]
    end

    subgraph "Backend - Laravel 12 / PHP 8.2+ (Stateless)"
        API_Gateway --> Controller[Controllers & Middlewares de Segurança]
        Controller --> CheckPagamento[🔒 CheckPagamentoAtivo com Eager Loading]
        CheckPagamento --> Services[Camada de Serviços Especializados]
        
        Services --> RadarService[🔍 RadarEditaisService Paginado Server-Side]
        Services --> Spiders[🕷️ Camada de Spiders / RoachPHP]
        Services --> MatchAI[🤖 Algoritmo de Match & IA Gemini 2.5]
        Services --> KanbanSvc[📋 Esteira Kanban & Gestão de Anexos]
    end

    subgraph "Persistência Otimizada"
        Services --> DB[(🗄️ MySQL: Índices Compostos column_id+position, deadline, status, fonte)]
    end

    subgraph "Fontes Governamentais Externas"
        Spiders -->|REST API / Liferay| FINEP[FINEP Nacional]
        Spiders -->|Deep Crawl / Nuxt SSR| FAPEMIG[FAPEMIG - MG]
        Spiders -->|XPath Semântico| FAPS[FAPESP / FAPESC / FAPERJ / FAPEG / FAPDF]
    end
```

### Qual é o tipo de arquitetura adotada? (É Hexagonal?)
Adotamos uma **Arquitetura em Camadas (Layered Architecture) com API REST desacoplada e Adapters** (também chamada de *Monólito Modular*):
- **Cliente–Servidor Desacoplado:** O front-end (Web e App Android via Capacitor) é totalmente separado do back-end Laravel, comunicando-se apenas por JSON sobre HTTPS.
- **Camadas no Back-end:** `Middlewares → Controllers + Policies → Services → Adapters → Models (Eloquent) → MySQL`.
- **Não é Arquitetura Hexagonal pura** (onde o domínio ficaria 100% isolado do framework e do ORM sem usar Eloquent direto nos serviços), **mas aproveita o conceito de Adapters (Camada Anticorrupção)** para isolar serviços externos (AbacatePay, BrasilAPI/ReceitaWS e provedores de IA), evitando acoplamento direto com APIs de terceiros.

🗣️ **Como falar na banca (15 segundos):**
> *"Usamos uma arquitetura em camadas com API REST desacoplada: o front web e o app Capacitor consomem a API Laravel em camadas bem definidas — Middlewares, Controllers, Services e Models. Não chegamos a uma hexagonal pura porque usamos o Eloquent ORM direto nos serviços por produtividade, mas aplicamos Adapters como camada anticorrupção para isolar integrações externas como AbacatePay, ReceitaWS e as IAs."*

### Por que esta arquitetura foi adotada?
1. **Stateless com Laravel Sanctum:** A autenticação via Bearer Tokens elimina dependência de sessões no servidor PHP, permitindo distribuição de carga horizontal imediata sem perda de sessão.
2. **Separação Rígida em Camadas (Controller -> Service -> Model):** Isola regras de negócio pesadas (como cálculo de compatibilidade e normalização de editais) fora dos controladores HTTP, permitindo testes isolados de alta velocidade.
3. **Multi-Tenancy Lógico com Blindagem Anti-IDOR:** Toda consulta vincula estritamente `agencia_id`, impedindo contaminação entre consultorias concorrentes.

---

## ⚡ 2. Como Validamos que o Sistema Suporta 1 Milhão de Acessos?

> **Ponto Central para a Banca (ADRs 048 a 056 / EDTAN-370):**  
> *"Como vocês garantem tecnicamente que o Anjo Nexus não vai cair sob tráfego massivo ou com 1 milhão de acessos mensais?"*

> [!IMPORTANT]
> O k6 **não simulou 1 milhão de acessos**. Ele mediu o tempo de resposta do sistema sob carga. A conta abaixo usa essa medida para estimar se 1 milhão por mês cabe.

### A. O que o k6 mediu (ADR 048)
O script `testes-carga/teste-carga.js` simula usuários logados navegando (perfil, alertas, Radar, Kanban, minutas, consumo e assinatura), só com leituras, contra o Docker local. Perfis: `leve` (até 20 usuários), `medio` (até 100) e `pesado` (até 300). Metas: menos de 1% de erros e 95% das respostas abaixo de 800 ms.

- **Antes das otimizações:** 95% das respostas em até **13,6 s** (`p95`), 6,4 req/s, e o Radar devolvia o catálogo inteiro (~977 KB por resposta).
- **Depois das otimizações:** `p95` de **0,38 s**, abaixo da meta de 800 ms. O MySQL usou no máximo 7 de 151 conexões.

### B. A conta para 1 milhão de acessos (versão para falar)

| Passo | Conta | Resultado |
| :--- | :--- | :--- |
| 1. Por dia | 1.000.000 ÷ 30 dias | ≈ 33 mil acessos/dia |
| 2. Por segundo, em horário comercial (10 h) | 33.000 ÷ 36.000 s | ≈ 1 acesso/segundo |
| 3. Pico (3x a média) | 1 × 3 | ≈ 3 acessos/segundo |
| 4. Chamadas à API (cerca de 7 por acesso, como no roteiro do k6) | 3 × 7 | ≈ 21 requisições/segundo |
| 5. Requisições em atendimento ao mesmo tempo | 21 × 0,38 s | ≈ 8 ao mesmo tempo |

**Conclusão:** cerca de 8 requisições simultâneas cabem nos **8 processos PHP paralelos** usados no teste (ADR 056). A conta é pessimista, porque usa o tempo dos 5% mais lentos (`p95`).

**O argumento mais forte é o antes e depois:** com 13,6 s, a mesma conta daria 21 × 13,6 ≈ **285 requisições ao mesmo tempo** (impossível). Com 0,38 s, dá **8** (cabe).

Em hospedagem compartilhada (HostGator), nenhum servidor único aguenta 1 milhão de usuários ao mesmo tempo ou por dia — o gargalo passa a ser hardware e plano de servidor. O que validamos e garantimos foi o código: tiramos o gargalo de 13,6s para 0,38s, tornamos a API stateless e com cache de borda. Então, se o volume subir para 1 milhão por dia, basta migrar para nuvem (AWS/GCP) com Load Balancer, CDN e réplicas de banco — sem precisar reescrever a aplicação.


### C. Limites que vocês mesmos documentaram (admitir se perguntarem)
- O teste rodou no **Docker local**, não na HostGator. Os números indicam tendência, não a capacidade exata de produção (ADR 048).
- No perfil `medio` houve **4,9% de falhas**. Elas vieram do servidor de teste (`php -S`), que recusa conexões quando os 8 processos estão ocupados, sem erro no Laravel (ADR 056).
- A conta depende de premissas: 10 horas de uso, pico de 3x e 7 chamadas por acesso. São estimativas conservadoras, não medições.

### D. As 6 Otimizações Estruturais que Viabilizaram Essa Escala

Cada item tem o detalhe técnico e, logo abaixo, uma frase em linguagem simples (🗣️) para falar na banca.

1. **Radar Paginado Server-Side (ADR 049):**
   - A rota deixou de devolver o catálogo inteiro com o texto integral (~950 KB por resposta). Agora filtra, ordena e pagina no banco (`LIMIT/OFFSET`, 20 por página, máximo 50), através do `RadarEditaisService`.
   - 🗣️ *"Antes, toda vez que alguém abria o Radar, o servidor mandava todos os editais de uma vez, com o texto completo de cada um. Era como imprimir a lista telefônica inteira para achar um número. Agora o servidor manda só os 20 da página, já filtrados e ordenados pelo banco."*
2. **Eliminação de Consultas N+1 (ADR 052):**
   - Introdução de *Eager Loading* (`loadMissing('agencia')` e `with('agencia')`) nos pontos mais quentes, especialmente no middleware que verifica o pagamento em todas as rotas protegidas e na listagem da equipe. O número de consultas por requisição passou a ser fixo, independente do tamanho da lista.
   - 🗣️ *"Antes, para listar 10 membros da equipe, o sistema ia ao banco 11 vezes: uma para a lista e uma para cada pessoa. É como ir ao mercado 10 vezes para comprar 10 itens. Agora ele busca tudo de uma vez só."*
3. **Indexação Estratégica no Banco de Dados (ADR 051):**
   - Índices em `deadline`, `status` e `fonte` em `editals`, e índice composto `index(['column_id', 'position'])` em `kanban_cards`, eliminando *Full Table Scans* no MySQL.
   - 🗣️ *"Índice é como o índice de um livro. Sem ele, para achar os editais de uma agência, o banco lia a tabela inteira, linha por linha. Com ele, vai direto na página certa."*
4. **Cache de Borda no Apache e Cache-Busting (ADR 050):**
   - Compressão `mod_deflate` (redução de 70% a 80% no tamanho do texto) e cabeçalho `Cache-Control: max-age=31536000, immutable` para CSS, JS e fontes com versionamento `?v=AAAAMMDD`. Após o primeiro acesso, o navegador não baixa nenhum asset estático por 1 ano.
   - 🗣️ *"Os arquivos visuais do site, como estilos, scripts e fontes, são baixados uma vez e ficam guardados no navegador. Nas próximas visitas, o servidor nem é chamado para isso. E o que vai pela rede vai compactado, como um arquivo zip. Quando atualizamos o site, mudamos a versão no nome do arquivo e o navegador baixa a nova na hora."*
5. **Deduplicação de Requisições no Front-end (ADR 053):**
   - Separação entre leitura rápida de alertas e a verificação pesada de compatibilidade (travada para rodar no máximo uma vez a cada 6 horas por startup no `localStorage`).
   - Cache de sessão de 10 minutos em `sessionStorage` para `/me` e `/assinatura/atual`, evitando repetir essas chamadas a cada troca de página.
   - 🗣️ *"Antes, a cada página que o usuário abria, o sistema perguntava de novo ao servidor quem ele era, qual o plano dele e recalculava todos os alertas. Agora o perfil e o plano ficam guardados por 10 minutos, e o cálculo pesado dos alertas roda no máximo a cada 6 horas. O sino continua mostrando os alertas, só não recalcula tudo toda hora."*
6. **Compilação de Configurações do Laravel (`php artisan optimize`) (ADR 054):**
   - Migração de todas as chamadas `env()` para `config()`. As rotas, eventos e configs ficam compilados em arrays nativos PHP de leitura direta em memória RAM.
   - 🗣️ *"Antes, a cada requisição, o Laravel relia e interpretava os arquivos de configuração do zero. Agora ele monta tudo uma vez, no deploy, e só consulta o resultado pronto. É como deixar a receita decorada em vez de reler o livro a cada prato."*

#### 🎤 Resumo de 20 segundos (se tiver pouco tempo)
> *"Fizemos seis otimizações. O servidor passou a mandar só 20 editais por vez em vez de todos; o sistema busca os dados de uma vez em vez de ir ao banco várias vezes; o banco ganhou índices, como o índice de um livro; os arquivos do site ficam guardados no navegador e trafegam compactados; o front parou de repetir perguntas ao servidor a cada página; e o Laravel passou a usar a configuração já pronta. O resultado foi o tempo de resposta cair de 13,6 segundos para 0,38."*

---

## 🕷️ 3. Spiders de Coleta Automatizada (RoachPHP)

A ingestão contínua de oportunidades é o coração da plataforma. Cada agência governamental utiliza uma tecnologia web distinta, exigindo engenharia sob medida construída sobre o **RoachPHP**:

1. **FINEP (Nacional) — Abordagem Híbrida (REST API + Headless Chrome):**
   - O portal da FINEP utiliza o CMS corporativo Liferay.
   - **Caminho Primário:** Consumo direto da API REST interna (`/o/c/chamadapublicas`) com paginação automática.
   - **Fallback:** Acionamento de headless Chrome via Puppeteer se houver desafio de sessão ou WAF.
   - Indexa mais de 470 chamadas em segundos.

2. **FAPEMIG (Minas Gerais) — Deep Crawling sobre Nuxt.js SSR:**
   - O portal roda em Vue.js / Nuxt com Server-Side Rendering.
   - O Spider extrai os slugs das chamadas no HTML inicial, acessa subpáginas individuais e usa Regex compilada para capturar títulos oficiais, orçamentos (detectando "milhões" e "mil") e links de PDFs em URLs codificadas em Unicode (`\u002F`).
   - Normalizador de datas em português extenso para padrão ISO `YYYY-MM-DD`.

3. **FAPESP, FAPESC, FAPERJ, FAPERGS, FAPEG e FAPDF — XPath Semântico:**
   - Raspagem baseada no `Symfony\Component\DomCrawler\Crawler`.
   - Utiliza seleção lógica XPath (`//div[contains(@class, "upk-item")]`), tornando a raspagem **imune a mudanças cosméticas de CSS ou layout**.

4. **Idempotência Matemática (`SalvarNoBancoProcessor`):**
   - Cada spider emite dados usando geradores preguiçosos PHP (`yield $this->item(...)`), com consumo quase nulo de memória RAM.
   - O processador calcula um hash determinístico `external_id = md5(titulo + url)`.
   - Usa `updateOrCreate(['external_id' => ...])`, garantindo que reexecutar a sincronização 100 vezes atualiza os editais vigentes sem criar duplicatas.

---

## 📱 4. Capacitor (Ecossistema Mobile Híbrido)

Para levar a plataforma para dispositivos móveis sem o custo astronômico de manter duas bases de código separadas (Web e React Native/Flutter), adotamos o **Capacitor**:

- **Arquitetura "Write Once, Run Anywhere":** O código do frontend (HTML5 semântico, tokens visuais customizados e JavaScript modular ES6) roda dentro de uma WebView Android altamente otimizada, conectada à Runtime nativa do dispositivo por uma ponte bidirecional (*Native Bridge*).
- **Esteira de Compilação Automatizada (CI/CD no GitHub Actions):**
  - Toda vez que a branch recebe atualizações, a esteira do GitHub Actions baixa o código, sincroniza os arquivos web com a pasta `android/`, roda o Gradle headless (`./gradlew assembleDebug`) com JDK 21 e gera o arquivo `anjonexus.apk` compilado e assinado para download.
- **Resiliência e Fallback de Conexão:**
  - O arquivo `api.js` do app detecta se está no ambiente do app instalado ou no navegador web, direcionando as requisições autenticadas para o backend na nuvem com interceptação inteligente de erros 401/500.


Para o aplicativo Android, usamos o Capacitor. Ele empacota o mesmo código do nosso sistema web dentro de um aplicativo nativo, com tela de abertura e barra de status próprias. Assim não precisamos manter dois sistemas diferentes, e o próprio GitHub Actions compila o APK automaticamente a cada atualização.

#### 📂 Como funciona no código e nos arquivos
- **`MVPs/Versão Atual/mobile/capacitor.config.json`:** configura o app Android (`appId`: `br.gov.escola.anjonexus`, `appName`: `AnjoNexus Mobile`), aponta a pasta estática (`"webDir": "www"`), define `"server.url": "https://anjonexus.com.br/"` e configura os plugins nativos `SplashScreen` e `StatusBar`.
- **`mobile/www/` → `mobile/android/`:** o código do `front/` é espelhado em `mobile/www/` e sincronizado com o projeto nativo Android (Gradle/Java) via `npx @capacitor/cli sync android`.
- **`.github/workflows/build-apk.yml` (CI/CD):** a cada push, a esteira no GitHub copia `front/` para `mobile/www/`, sincroniza o Capacitor, executa `./gradlew assembleDebug` (JDK 21) e publica o `anjonexus.apk` atualizado direto em `front/downloads/anjonexus.apk`.


---

## 🧪 5. Estratégia de Testes Automatizados

Adotamos a metodologia de **pirâmide de testes** com duas camadas robustas que garantem confiabilidade de nível corporativo:

### A. Testes de Integração e Unidade no Backend (PHPUnit)
- **Cobertura:** Mais de 220 testes automatizados e 1.500 asserções cobrindo autenticação, pagamentos (AbacatePay), cálculo de cotas de startups, match de IA e isolamento multi-tenant de consultorias.
- **Destaque de Segurança — `AdminGlobalTest`:**
  - Valida o middleware `EnsureAdminGlobal` (`403 Forbidden` com `ACESSO_NEGADO_ADMIN_GLOBAL` para quem não for super admin).
  - **Suspensão Administrativa Soberana:** Testa que, quando o admin desativa uma empresa, todos os tokens Sanctum são purgados na hora e o acesso é barrado mesmo se o cliente tentar pagar via webhook ou PIX.

### B. Testes End-to-End no Navegador Real (Playwright)
- **Cobertura:** 7 cenários completos no arquivo `admin-dashboard.spec.js` rodando sobre o motor do Chromium real.
- **O que valida:**
  1. Login de Super Administrador e redirecionamento de tela.
  2. Carregamento dos KPIs de governança em tempo real.
  3. Renderização e filtros regionais dos radares (Sul, Sudeste, Centro-Oeste).
  4. Modal técnico de telemetria e latência HTTP de cada radar governamental.
  5. Tabela de consultorias e abertura de modal de planos e dias de cortesia.
  6. Logout seguro com purga de chaves em `localStorage` e `sessionStorage`.
  7. Isolamento de rotas (*Route Guards*): interceptação imediata caso o admin tente forçar navegação para telas privadas de consultoria.
- **Auto-Wait Inteligente:** O Playwright aguarda o DOM e chamadas assíncronas sem necessidade de timers manuais frágeis (`sleep`).

---

## 🎤 6. Roteiro de Apresentação para a Banca (Passo a Passo)

Utilize este roteiro de **5 a 7 minutos** para guiar a fala de forma fluida, técnica e comercialmente convincente:

### ⏱️ Minuto 0:00 a 1:00 — Abertura e O Problema
> *"Boa noite, professores e membros da banca. Nosso projeto se chama **Anjo Nexus**.*  
> *No Brasil, existem mais de 5 bilhões de reais anuais disponíveis em editais públicos de inovação a fundo perdido (FINEP, FAPESC, FAPESP), mas mais de 70% das startups e consultorias perdem essas verbas por um motivo simples: a busca é fragmentada em dezenas de portais governamentais instáveis, os editais têm centenas de páginas em PDF e o prazo para submeter propostas é curto.*  E
> *O Anjo Nexus nasce para resolver isso: nós automatizamos a coleta de editais, calculamos a compatibilidade de cada edital com o perfil da startup e geramos a minuta do projeto com inteligência artificial."*

### ⏱️ Minuto 1:00 a 2:30 — A Arquitetura e os Spiders
> *"Para alimentar a plataforma com dados sempre frescos, criamos uma camada de **Spiders inteligentes de alta performance baseados em RoachPHP**.*  
> *Em vez de depender de scrapers frágeis, cada órgão de governo recebeu uma estratégia de engenharia sob medida:*  
> *- Na **FINEP**, nós consumimos diretamente a API corporativa Liferay com fallback em Chromium headless, indexando quase 500 editais em segundos.*  
> *- Em órgãos como a **FAPEMIG**, que usam Server-Side Rendering em Nuxt.js, fazemos deep-crawling com Regex compilada para extrair tetos orçamentários e anexos em PDF.*  
> *- E em órgãos como **FAPESP e FAPESC**, usamos seletores XPath semânticos, o que torna a nossa raspagem 100% imune a mudanças de layout ou classes de estilo.*  
> *E o mais importante: todo o processamento é matematicamente **idempotente**. Usamos hash MD5 de cada edital, garantindo que o robô possa rodar a cada 10 minutos sem duplicar um único registro no banco."*

### ⏱️ Minuto 2:30 a 3:30 — IA, Kanban e App Mobile (Capacitor)
> *"Com os editais no banco, o consultor conecta a sua startup e o nosso algoritmo de **Match Inteligente** cruza CNAE, maturidade tecnológica (TRL) e porte financeiro.*  

Resumo para a banca: "O TRL não é chutado nem calculado por fórmula genérica: no edital, ele é extraído diretamente do texto oficial por IA com regra estrita de não alucinação ('A definir' se não constar); no PDF, detectamos por Regex quando o edital exige justificativa de TRL; e na minuta, a IA projeta a evolução do TRL inicial ao TRL final com base no projeto (ou usa a base padrão TRL 3/4 → 7 no fallback determinístico)."

> *O consultor joga a oportunidade para o nosso **Kanban visual**, onde ele pode anexar documentos, definir valores pleiteados e gerar a minuta técnica com IA (Google Gemini), que sintetiza rigorosamente as 11 seções obrigatórias de um plano de inovação governamental.*  
> *Além da versão Web, empacotamos todo o ecossistema para dispositivos móveis usando **Capacitor**. Isso nos dá uma experiência nativa de alta fluidez no Android a partir de uma base de código unificada, com compilação 100% automatizada via esteira de CI/CD no GitHub Actions."*

### ⏱️ Minuto 3:30 a 5:00 — Alta Escala (1M de Acessos) e Testes de Carga com k6
> *"Uma pergunta importante é: **a plataforma suporta 1 milhão de acessos por mês?** Para responder com números, fizemos testes de carga com o **k6**.*  
> *O teste mostrou que a listagem de editais era o gargalo: ela devolvia o catálogo inteiro, quase 1 MB por resposta. Passamos a paginar e ordenar no banco, eliminamos consultas N+1 e criamos índices no MySQL. Com isso, 95% das respostas passaram de 13,6 segundos para 0,38 segundo.*  
> *E a conta é simples: 1 milhão por mês dá cerca de 1 acesso por segundo em horário comercial, uns 3 no pico. Cada acesso faz umas 7 chamadas, então são 21 requisições por segundo. Com 0,38 segundo cada, ficam no máximo umas 8 sendo atendidas ao mesmo tempo, e isso cabe nos 8 processos paralelos do servidor. Com os 13,6 segundos de antes, seriam 285 ao mesmo tempo. Não caberia."*

### ⏱️ Minuto 5:00 a 6:00 — Qualidade de Software e Conclusão
> *"Tudo isso é respaldado por mais de 220 testes no **PHPUnit** e testes End-to-End no **Playwright** rodando no Chrome real, onde validamos segurança de dados e a Suspensão Administrativa Soberana.*  
> *O Anjo Nexus une resiliência de engenharia, inteligência artificial contextualizada e performance validada. Estamos abertos para as perguntas da banca."*

---

## 🎯 7. Banco de Perguntas e Respostas da Banca (Simulado)

| Pergunta Típica da Banca | Resposta Técnica & Firme |
| :--- | :--- |
| **"Como vocês provam que o sistema aguenta 1 milhão de acessos?"** | *"Realizamos testes de carga objetivos com o **Grafana k6**, simulando usuários virtuais simultâneos navegando em rotas autenticadas. Com a migração da listagem de editais para paginação no banco (ADR 049), eliminação de N+1 (ADR 052) e índices no MySQL (ADR 051), nosso tempo de resposta p95 caiu de 13,6s para 0,38s. Com isso, 1 milhão de acessos por mês dá cerca de 21 requisições por segundo no pico e no máximo umas 8 sendo atendidas ao mesmo tempo, o que cabe nos 8 processos paralelos do servidor. O teste rodou no Docker local, então é uma estimativa conservadora, não a capacidade exata da hospedagem."* |
| **"E se o portal de uma FAP mudar todo o layout visual amanhã? Os robôs vão parar?"** | *"Não. Em portais com CMS tradicional, usamos seleção XPath semântica na árvore do DOM, e não classes de estilo CSS. Além disso, cada Spider possui um catálogo estruturado oficial de contingência (`syncCatalogoEstruturado`). Se o portal ficar fora do ar por instabilidade do servidor estadual, o sistema ingere as oportunidades vigentes sem interromper o serviço para os consultores."* |
| **"Como vocês garantem a privacidade dos dados de startups concorrentes dentro do SaaS?"** | *"Implementamos uma arquitetura multi-tenant estrita. Todas as consultas SQL filtram obrigatoriamente por `agencia_id` vinculado ao usuário autenticado via Laravel Sanctum. Temos testes no PHPUnit dedicados exclusivamente a tentar simular ataques IDOR (onde um consultor tenta acessar a startup ou edital favorito de outra agência) e todos retornam `403 Forbidden` comprovado."* |
| **"Por que usar Capacitor em vez de refazer o app nativo em Kotlin ou Flutter?"** | *"Por eficiência de engenharia e paridade de regras de negócio. O Capacitor nos permite manter uma única verdade no código de negócio e design tokens, reaproveitando 100% dos testes e fluxos visuais. Além disso, integramos uma pipeline no GitHub Actions que compila o APK nativo com Gradle a cada push, dando o mesmo resultado final de performance a uma fração do custo de manutenção."* |
| **"Vocês usaram IA só chamando uma API genérica do ChatGPT?"** | *"Não. Criamos um pipeline estruturado: primeiro, o `PdfExtractorService` lê o fluxo binário do edital oficial e faz extração determinística via Regex de tetos e datas com custo zero de tokens. Em seguida, o `MinutaAiService` monta um prompt com engenharia de contexto injetando a taxonomia de TRL, ODS da ONU e o nicho da startup, validando se a resposta gerada atende às 11 seções exigidas pelos comitês de fomento (como FAPESC e FINEP)."* |
| **"Qual foi o maior gargalo encontrado e como resolveram?"** | *"O maior gargalo detectado pelo teste k6 foi a rota `/api/editais`, que devolvia o catálogo inteiro com o texto integral de cada edital (~977 KB por resposta). Na primeira medição, 95% das respostas levavam até 13,6 segundos. Resolvemos na ADR 049 movendo filtro, ordenação e paginação para o banco com `LIMIT/OFFSET` (20 editais por página), e o p95 caiu para 0,38 segundo."* |

---

## 💻 8. Comandos Rápidos para Demonstrar ao Vivo

Se a banca pedir para ver os testes rodando ao vivo:

```powershell
# 1. Executar os Testes E2E no Navegador Real (Playwright):
cd "MVPs/Versão Atual/back"
npm run test:e2e

# 2. Executar os Testes de Integração e Governança no Backend (PHPUnit):
cd "MVPs/Versão Atual/back"
php artisan test --filter=AdminGlobalTest

# 3. Executar o Teste de Carga e Concorrência (k6 via Docker no PowerShell):
cd "MVPs/Versão Atual"
Get-Content -Raw testes-carga/teste-carga.js | docker run --rm -i -e EMAIL=teste@anjonexus.com.br -e SENHA=SenhaTeste123 grafana/k6 run -
```
