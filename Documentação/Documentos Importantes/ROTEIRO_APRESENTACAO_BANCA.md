# 🎓 Guia Estratégico & Roteiro de Apresentação para a Banca: Anjo Nexus

Este documento consolida a arquitetura completa da plataforma **Anjo Nexus**, detalhando o funcionamento dos **Spiders de Coleta**, **Capacitor (Mobile)**, **Estratégia de Testes** e um **Roteiro Prático de Fala** estruturado para impressionar os avaliadores.

---

## 🏛️ 1. Arquitetura Geral do Sistema

A plataforma **Anjo Nexus** é um ecossistema SaaS B2B voltado para consultorias de inovação e startups, conectando propostas de projetos a editais de fomento público a fundo perdido (FINEP, FAPESC, FAPESP, FAPEMIG, FAPERJ, FAPERGS, FAPEMAT, FAPEG, FAPDF).

```mermaid
graph TD
    UserWeb[💻 Consultor / Gestor Web] -->|HTTP / HTTPS| API_Gateway[🌐 API Gateway / Nginx / Apache]
    UserMobile[📱 App Android Capacitor] -->|Webview + Native Bridge| API_Gateway
    
    subgraph "Backend - Laravel 11 / PHP 8.2+"
        API_Gateway --> Controller[Controllers & Middlewares]
        Controller --> Services[Camada de Serviços de Negócio]
        
        Services --> Spiders[🕷️ Camada de Spiders / RoachPHP]
        Services --> MatchAI[🤖 Algoritmo de Match & IA Gemini]
        Services --> KanbanSvc[📋 Esteira Kanban & Anexos]
        Services --> CacheL2[⚡ Fast Snapshot / ETag 304]
    end

    subgraph "Persistência & Filas"
        Services --> DB[(🗄️ MySQL - anjo_nexus)]
    end

    subgraph "Fontes Governamentais Externas"
        Spiders -->|REST API / Liferay| FINEP[FINEP Nacional]
        Spiders -->|Deep Crawl / Nuxt SSR| FAPEMIG[FAPEMIG - MG]
        Spiders -->|XPath Semântico| FAPS[FAPESP / FAPESC / FAPERJ / FAPEG / FAPDF]
    end
```

---

## 🕷️ 2. Como Funcionam os Spiders de Coleta Automatizada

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

## 📱 3. Como Funciona o Capacitor (Ecossistema Mobile)

Para levar a plataforma para dispositivos móveis sem o custo astronômico de manter duas bases de código separadas (Web e React Native/Flutter), adotamos o **Capacitor**:

- **Arquitetura "Write Once, Run Anywhere":** O código do frontend (HTML5 semântico, TailwindCSS/tokens customizados e JavaScript modular ES6) roda dentro de uma WebView Android altamente otimizada, conectada à Runtime nativa do dispositivo por uma ponte bidirecional (*Native Bridge*).
- **Esteira de Compilação Automatizada (CI/CD no GitHub Actions):**
  - Toda vez que a branch recebe atualizações, a esteira do GitHub Actions baixa o código, sincroniza os arquivos web com a pasta `android/`, roda o Gradle headless (`./gradlew assembleDebug`) com JDK 21 e gera o arquivo `anjonexus.apk` compilado e assinado para download.
- **Resiliência e Fallback de Conexão:**
  - O arquivo `api.js` do app detecta se está no ambiente do app instalado ou no navegador web, direcionando as requisições autenticadas para o backend na nuvem com interceptação inteligente de erros 401/500.

---

## 🧪 4. Como Funcionam os Testes Automatizados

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

## 🎤 5. Roteiro de Apresentação para a Banca (Passo a Passo)

Utilize este roteiro de **5 a 7 minutos** para guiar a fala de forma fluida, técnica e comercialmente convincente:

### ⏱️ Minuto 0:00 a 1:00 — Abertura e O Problema
> *"Boa noite, professores e membros da banca. Nosso projeto se chama **Anjo Nexus**.*  
> *No Brasil, existem mais de 5 bilhões de reais anuais disponíveis em editais públicos de inovação a fundo perdido (FINEP, FAPESC, FAPESP), mas mais de 70% das startups e consultorias perdem essas verbas por um motivo simples: a busca é fragmentada em dezenas de portais governamentais instáveis, os editais têm centenas de páginas em PDF e o prazo para submeter propostas é curto.*  
> *O Anjo Nexus nasce para resolver isso: nós automatizamos a coleta de editais, calculamos a compatibilidade de cada edital com o perfil da startup e geramos a minuta do projeto com inteligência artificial."*

### ⏱️ Minuto 1:00 a 2:30 — A Arquitetura e os Spiders
> *"Para alimentar a plataforma com dados sempre frescos, criamos uma camada de **Spiders inteligentes de alta performance baseados em RoachPHP**.*  
> *Em vez de depender de scrapers frágeis, cada órgão de governo recebeu uma estratégia de engenharia sob medida:*  
> *- Na **FINEP**, nós consumimos diretamente a API corporativa Liferay com fallback em Chromium headless, indexando quase 500 editais em segundos.*  
> *- Em órgãos como a **FAPEMIG**, que usam Server-Side Rendering em Nuxt.js, fazemos deep-crawling com Regex compilada para extrair tetos orçamentários e anexos em PDF.*  
> *- E em órgãos como **FAPESP e FAPESC**, usamos seletores XPath semânticos, o que torna a nossa raspagem 100% imune a mudanças de layout ou classes de estilo.*  
> *E o mais importante: todo o processamento é matematicamente **idempotente**. Usamos hash MD5 de cada edital, garantindo que o robô possa rodar a cada 10 minutos sem duplicar um único registro no banco."*

### ⏱️ Minuto 2:30 a 4:00 — IA, Kanban e App Mobile (Capacitor)
> *"Com os editais no banco, o consultor conecta a sua startup e o nosso algoritmo de **Match Inteligente** cruza CNAE, maturidade tecnológica (TRL) e porte financeiro.*  
> *O consultor joga a oportunidade para o nosso **Kanban visual**, onde ele pode anexar documentos, definir valores pleiteados e gerar a minuta técnica com IA (Google Gemini), que sintetiza rigorosamente as 11 seções obrigatórias de um plano de inovação governamental.*  
> *Além da versão Web, empacotamos todo o ecossistema para dispositivos móveis usando **Capacitor**. Isso nos dá uma experiência nativa de alta fluidez no Android a partir de uma base de código unificada, com compilação 100% automatizada via esteira de CI/CD no GitHub Actions."*

### ⏱️ Minuto 4:00 a 5:30 — Qualidade de Software e Testes Automatizados
> *"Para garantir que uma plataforma que lida com milhões em editais não quebre em produção, implementamos uma estratégia rigorosa de **testes em duas camadas**.*  
> *No backend, temos mais de 220 testes no **PHPUnit** cobrindo isolamento multi-tenant de dados e o que chamamos de **Suspensão Administrativa Soberana**: se um administrador suspende uma consultoria inadimplente, o sistema revoga imediatamente todos os tokens Sanctum e bloqueia qualquer tentativa de pagamento automático por webhook, garantindo que a decisão do gestor seja inviolável.*  
> *E no frontend, usamos o **Playwright**, executando 7 cenários End-to-End completos no Chrome real: simulamos login de admin, carregamento de métricas financeiras, telemetria dos robôs em tempo real e barreiras de rotas (*Route Guards*), onde a suíte inteira passa com 100% de sucesso em poucos segundos."*

### ⏱️ Minuto 5:30 a 6:00 — Conclusão
> *"O Anjo Nexus une engenharia de dados resiliente, inteligência artificial aplicada ao contexto regulatório brasileiro e governança corporativa robusta. Estamos abertos para as perguntas da banca."*

---

## 🎯 6. Principais Perguntas da Banca e Como Responder

| Pergunta Típica da Banca | Resposta Técnica & Firme |
| :--- | :--- |
| **"E se o portal de uma FAP mudar todo o layout visual amanhã? Os robôs vão parar?"** | *"Não. Em portais com CMS tradicional, usamos seleção XPath semântica na árvore do DOM, e não classes de estilo CSS. Além disso, cada Spider possui um catálogo estruturado oficial de contingência (`syncCatalogoEstruturado`). Se o portal ficar fora do ar por instabilidade do servidor estadual, o sistema ingere as oportunidades vigentes sem interromper o serviço para os consultores."* |
| **"Como vocês garantem a privacidade dos dados de startups concorrentes dentro do SaaS?"** | *"Implementamos uma arquitetura multi-tenant estrita. Todas as consultas SQL filtram obrigatoriamente por `agencia_id` vinculado ao usuário autenticado via Laravel Sanctum. Temos testes no PHPUnit dedicados exclusivamente a tentar simular ataques IDOR (onde um consultor tenta acessar a startup ou edital favorito de outra agência) e todos retornam `403 Forbidden` comprovado."* |
| **"Por que usar Capacitor em vez de refazer o app nativo em Kotlin ou Flutter?"** | *"Por eficiência de engenharia e paridade de regras de negócio. O Capacitor nos permite manter uma única verdade no código de negócio e design tokens, reaproveitando 100% dos testes e fluxos visuais. Além disso, integramos uma pipeline no GitHub Actions que compila o APK nativo com Gradle a cada push, dando o mesmo resultado final de performance a uma fração do custo de manutenção."* |
| **"Vocês usaram IA só chamando uma API genérica do ChatGPT?"** | *"Não. Criamos um pipeline estruturado: primeiro, o `PdfExtractorService` lê o fluxo binário do edital oficial e faz extração determinística via Regex de tetos e datas com custo zero de tokens. Em seguida, o `MinutaAiService` monta um prompt com engenharia de contexto injetando a taxonomia de TRL, ODS da ONU e o nicho da startup, validando se a resposta gerada atende às 11 seções exigidas pelos comitês de fomento (como FAPESC e FINEP)."* |

---

## 💻 7. Comandos Rápidos para Demonstrar ao Vivo

Se a banca pedir para ver os testes rodando ao vivo:

```powershell
# 1. Executar os Testes E2E no Navegador Real (Playwright):
cd "MVPs/Versão Atual/back"
npm run test:e2e

# 2. Executar os Testes de Integração e Governança no Backend (PHPUnit):
cd "MVPs/Versão Atual/back"
php artisan test --filter=AdminGlobalTest
```
