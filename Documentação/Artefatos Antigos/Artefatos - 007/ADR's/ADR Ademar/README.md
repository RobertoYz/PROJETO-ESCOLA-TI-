# Matriz Consolidada de Registros de Decisões Arquiteturais (ADRs) - Versão 007

Este catálogo reúne as 24 Decisões Arquiteturais que norteiam o desenvolvimento e a infraestrutura do ecossistema **Anjo Nexus**, detalhando o contexto, alternativas descartadas e a justificativa acadêmica para a banca avaliadora.

| ADR | Decisão Arquitetural | Problema Resolvido | Justificativa para a Banca |
| :--- | :--- | :--- | :--- |
| **001** | Backend Laravel API + Frontend Vanilla JS Desacoplado | Monolito vs API REST | Desacoplamento estrito, separação de responsabilidades e independência de deploy. |
| **002** | Processamento Background (Queues) para PDFs | Timeout HTTP na ingestão de PDFs de 100 páginas | Não bloqueia threads do servidor web e garante resiliência na esteira assíncrona. |
| **003** | Estratégia Custo Zero de IA no Pipeline de Scraping | Custo inviável de LLM para ler 500 editais brutos | Viabilidade econômica: IA generativa só entra no funil final (match e elaboração). |
| **004** | Fallback de IA em Cascata (Gemini ➔ DeepSeek ➔ Groq ➔ Determinístico) | Indisponibilidade de APIs de terceiros | RNF-02: Tolerância a falhas. O sistema nunca exibe erro 500 para o usuário. |
| **005** | Laravel PHP Unificado para Web Scraping | Fragmentação tecnológica com Python/Scrapy | Redução de overhead operacional: toda a equipe opera na mesma stack backend. |
| **006** | Scraping por APIs Internas e Árvores XPath | Fragilidade de raspagem visual por Regex | Imune a mudanças cosméticas de layout CSS e cores nos portais públicos. |
| **007** | Extração de Metadados de PDF via Regex Pré-compilado | OCR pesado e lento por IA | Editais públicos são PDFs vetorizados pesquisáveis; regex entrega dados em 5ms. |
| **008** | Rotação Dinâmica de Chaves de API (`getRandomKey`) | Esgotamento de cota (*Rate Limits 429*) | Distribui carga uniformemente em pools de chaves gratuitas sem gargalo. |
| **009** | Ingestão Híbrida FINEP: API Liferay + Fallback Browsershot | Renderização assíncrona JavaScript no portal | Acesso direto ao endpoint JSON interno com fallback headless caso haja barreira. |
| **010** | XPath Hierárquico para FAPESP e FAPESC | Mudanças de estrutura em portais legados | Navegação semântica na árvore DOM sem quebrar por simples quebras de linha. |
| **011** | Vanilla JS Zero-Build no Frontend | Complexidade de empacotadores (Webpack, Vite) | Elimina pipeline frágil de build web e foca na validação rigorosa dos contratos REST. |
| **012** | Arquitetura de Scraping Híbrida e Idempotente | Duplicação de editais na base | Chave externa determinística (`md5(titulo + url)`) garante unicidade dos dados. |
| **013** | Gerador Nativo OpenXML (.docx) via ZipArchive e 11 Seções | Pacotes obsoletos e pesados (`phpword`) | Geração ultraveloz em <10ms sem dependências externas, no formato Anjo Inovador. |
| **014** | Gestão de Anexos até 10MB e Metadados no Card em JSON | Esquema relacional rígido para anexos | Flexibilidade schema-less na coluna `metadata` de `kanban_cards`. |
| **015** | Adoção do Capacitor 7 para Canal Híbrido Mobile | Reescrita custosa em React Native/Flutter | Reutilização de 100% da lógica e telas web com desempenho acelerado por hardware. |
| **016** | Módulo de Alertas de Prazos Críticos no Pipeline e Radar (EDTAN-171) | Prazos perdidos geram desclassificação de propostas de startups | Central de alertas proativa, contagem regressiva em tempo real e badge reativo no frontend. |
| **017** | Deploy Apache/cPanel Unificado + CI/CD GitHub Actions | Deploy manual propenso a erro humano | Build autônomo do APK nativo em nuvem e distribuição estável em produção. |
| **018** | Gestão Multi-tenant B2B e Seletor Global de Startups | Isolamento de carteira de clientes | Consultor gerencia N startups sem vazamento de dados, com eventos reativos na UI. |
| **019** | Resiliência Touch e Ergonomia Mobile no Kanban e Radar | Incompatibilidade de drag-and-drop em telas touch | Botões direcionais touch, modais em viewport estrito e eliminação de saltos de scroll. |
| **020** | Modelo de Custos, Precificação SaaS e Benchmark Competitivo | Risco de custos imprevisíveis com IA e falta de sustentabilidade de negócio | Garante viabilidade econômica com margem bruta >95%, cotas estritas de IA e vantagem contra consultorias tradicionais. |
| **020B** | Revisão do modelo de custos, método de precificação e benchmark com concorrentes diretos (`EDTAN-370`) | Margem superestimada (imposto, cartão e preço de IA ausentes) e benchmark com o mercado errado | Margem revisada de 75% a 91%, preço definido por piso de custo, âncora de mercado e teto de valor, e novas cotas de minutas (5/25/70). |
| **021** | Módulo Radar Mato Grosso (FAPEMAT) — Arquitetura de Raspagem e Ingestão Resiliente (EDTAN-364 / EDTAN-289) | Expansão de inteligência de fomento para a região Centro-Oeste e instabilidade de portais estaduais | Estratégia híbrida com spider ativo + catálogo estruturado de contingência local, idempotência e paridade web/mobile. |
| **022** | Módulo Radar Goiás (FAPEG) e Distrito Federal (FAPDF) — Expansão Regional de Fomento e Ingestão Resiliente (EDTAN-364 / EDTAN-295) | Expansão de fomento para Goiás e DF e contingência de portais estaduais | Spiders híbridos com raspagem ativa + catálogo estruturado local oficial, comandos artisan dedicados e paridade web/mobile. |
| **023** | Módulo Back-end do Painel do Administrador Global (ADM) — Gestão de Empresas, Métricas e Healthcheck de Radares (EDTAN-364 / EDTAN-302) | Necessidade de controle operacional centralizado, métricas de negócio, suspensão/ativação/exclusão de empresas e monitoramento da saúde dos robôs de extração | Middleware dedicado `EnsureAdminGlobal`, serviço centralizado `AdminService`, CRUD e controle de status de consultorias, probes HTTP ao vivo de radares e disparo manual de sincronizações. |

---

## Documentos Complementares e Estudos de Suporte
- **`DOCUMENTO_DE_CUSTOS_PRECIFICACAO_E_BENCHMARK.md`**: Estudo original de viabilidade financeira, unit economics, detalhamento de OPEX/COGS e benchmark comparativo (suporte à **ADR 020**; premissas e números revisados pela **ADR 020B**).
- **`ANALISE_REVISAO_PRECIFICACAO_ADR020B.md`**: Estudo aprofundado de revisão da viabilidade financeira, inclusão de tributação (Simples Nacional), tarifas de cartão, recálculo de tokens do Gemini 2.5 Flash, benchmark com concorrentes diretos e definição de novas cotas de minutas (suporte direto à **ADR 020B**).
- **`analise_comparativa_scraping.md`**: Análise técnica e comparativa das abordagens de coleta e scraping (suporte à **ADR 005** e **ADR 012**).
- **`analise_spiders.md`**: Mapeamento estrutural dos spiders desenvolvidos para FINEP, FAPESC e FAPESP.
- **`plano_spiders.md`**: Planejamento e esteira de automação dos robôs de raspagem.
