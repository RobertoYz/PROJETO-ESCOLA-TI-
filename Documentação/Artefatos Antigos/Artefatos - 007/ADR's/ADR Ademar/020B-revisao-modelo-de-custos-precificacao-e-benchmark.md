# ADR 020B: Revisão do Modelo de Custos, Método de Precificação dos Planos e Benchmark com Concorrentes Diretos

## Status
Aceito, revisa a [ADR 020](./020-modelo-de-custos-precificacao-e-benchmark-competitivo.md). As cotas de minutas (5/25/70) foram implementadas, e o plano anual, o pacote avulso e o teste grátis continuam propostos.

---

## Contexto (Jira EDTAN-250 / EDTAN-209 / EDTAN-370 / Revisão de Viabilidade Econômica)

A ADR 020 apresentou margem bruta entre 97,5% e 99,5% e listou os preços dos planos sem explicar como foram definidos. A revisão comparou esses números com o código atual (`PlanoSeeder`, `MinutaAiService`, ADR 047 de Roberto) e com concorrentes diretos, e encontrou:

1. **Imposto não considerado:** o faturamento de um SaaS no Simples Nacional é tributado em 6% (Anexo III, com Fator R ≥ 28%) ou 15,5% (Anexo V). Esse é o maior custo variável por cliente.
2. **Preço de IA desatualizado:** o cálculo usou o preço do Gemini 1.5 Flash (US$ 0,075 / US$ 0,30 por milhão de tokens). O código chama o `gemini-2.5-flash` (US$ 0,30 / US$ 2,50), com raciocínio (*thinking*) ativo por padrão e cobrado como saída.
3. **Cartão não considerado:** a ADR 035 de Roberto habilitou cartão de crédito, com tarifa estimada de 3,5% + R$ 0,60 por transação. A ADR 020 contou só o Pix (R$ 0,80).
4. **Armazenamento divergente:** o documento de custos supõe anexos de até 10 MB dentro dos 100 GB da hospedagem. A ADR 047 de Roberto concede 512 MB por startup contratada (1 GB, 5 GB e 25 GB por agência), o que excede a hospedagem compartilhada a partir de cerca de 100 clientes.
5. **Margem bruta tratada como lucro:** a projeção de 12 meses ignorou os custos fixos (contador, renovação da hospedagem, e-mail transacional).
6. **Benchmark com o mercado errado:** o comparativo foi feito com plataformas de licitação (R$ 350 a R$ 1.500) e consultorias (R$ 3.000+). Os concorrentes diretos de editais de fomento custam de R$ 40 a R$ 200, e dois deles já redigem propostas com IA.
7. **Promessa não implementada:** a ADR 020 cita um "pacote avulso de minutas extras" que não existe no código.

---

## Decisão

### 1. Custo por minuta recalculado
Com 2.500 tokens de entrada, 3.500 de saída e ~3.000 de raciocínio, e o dólar a R$ 5,80:

```
Entrada:           2.500 × US$ 0,30 / 1.000.000 = US$ 0,00075
Saída + raciocínio: 6.500 × US$ 2,50 / 1.000.000 = US$ 0,01625
Total ≈ US$ 0,017 ≈ R$ 0,10 por minuta
```

Esse é cerca de 14 vezes o valor da ADR 020, mas o impacto continua controlado pelas cotas do `MinutaLimitService`.

### 2. Estrutura de custos separada em variável e fixa
- **Custo variável por cliente:** imposto + gateway + IA (cota cheia) + armazenamento (cota cheia, a ~US$ 0,015 por GB por mês em armazenamento de objetos).
- **Custo fixo do negócio:** hospedagem (~R$ 60 a R$ 80 por mês na renovação), domínio (R$ 3,33 por mês) e contador (~R$ 250 por mês), totalizando **~R$ 330 por mês**.

### 3. Método de precificação com três referências
1. **Piso pelo custo (*cost-plus*):**
   ```
   Preço mínimo = (custos em R$ + rateio fixo) ÷ (1 − imposto − taxa % do gateway − margem desejada)
   ```
2. **Âncora de mercado:** faixa dos concorrentes diretos.
3. **Teto de valor:** custo da alternativa humana (consultoria de R$ 3.000+ por mês e dias de trabalho por minuta).

O preço final fica acima do piso, dentro da faixa de mercado e muito abaixo do teto de valor. A métrica de valor (*value metric*) continua sendo o número de startups gerenciadas.

### 4. Preços mensais mantidos
**Standard R$ 49,90, Pro R$ 99,90 e Enterprise R$ 299,90.** Os três estão acima do piso e dentro da faixa de mercado (seções de custos e benchmark).

### 5. Ajustes de limites e ofertas comerciais

#### Tabela de Limites e Cotas (Implementada — EDTAN-370):

| Plano | Preço mensal | Startups | Membros | Minutas IA/mês | Armazenamento | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Standard** | R$ 49,90 | 2 | 1 | **5** (era 3) | 1 GB | Implementado (mais minutas na entrada) |
| **Pro** | R$ 99,90 | 10 | 5 | **25** (era 15) | 5 GB | Implementado (mais minutas) |
| **Enterprise** | R$ 299,90 | 50 | 15 | **70** (era 50) | 25 GB | Implementado (mais minutas) |

Só a cota de minutas mudou. Startups, membros e armazenamento (512 MB por startup, ADR 047 de Roberto) continuam iguais. Por startup, a cota passa a 2,5 no Standard, 2,5 no Pro e 1,4 no Enterprise. Ela é menor no Enterprise porque, numa carteira de 50 startups, nem todas disputam editais no mesmo mês.

#### Ofertas Comerciais (Propostas):
- **Plano anual com 2 meses grátis:** Standard R$ 499, Pro R$ 999 e Enterprise R$ 2.999 por ano.
- **Pacote avulso:** 5 minutas extras por R$ 19,90, cumprindo a promessa da ADR 020.
- **Teste gratuito de 7 dias:** com 1 minuta, liberado após a confirmação de e-mail (ADR 044 de Roberto).

---

## Estrutura de Custos Unitários Revisada (Unit Economics)

Calculada com os limites propostos na seção 5 (5, 25 e 70 minutas) e com a cota inteira usada.

### Cenário base: Pix, Anexo III (6%) e R$ 0,10 por minuta
| Plano | Preço | Imposto | Pix | IA (cota cheia) | Armazenamento | Custo Variável | Margem Bruta |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Standard** | R$ 49,90 | R$ 2,99 | R$ 0,80 | R$ 0,50 | R$ 0,09 | **R$ 4,38** | **91,2%** |
| **Pro** | R$ 99,90 | R$ 5,99 | R$ 0,80 | R$ 2,50 | R$ 0,44 | **R$ 9,73** | **90,3%** |
| **Enterprise** | R$ 299,90 | R$ 17,99 | R$ 0,80 | R$ 7,00 | R$ 2,18 | **R$ 27,97** | **90,7%** |

### Pior caso: cartão, Anexo V (15,5%) e IA em dobro (R$ 0,20 por minuta)
O dobro de IA cobre o caso em que o Gemini falha e a minuta é gerada de novo pelo fallback (DeepSeek ou Groq).

| Plano | Imposto | Cartão | IA | Armazenamento | Custo Variável | Margem Bruta |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Standard** | R$ 7,73 | R$ 2,35 | R$ 1,00 | R$ 0,09 | **R$ 11,17** | **77,6%** |
| **Pro** | R$ 15,48 | R$ 4,10 | R$ 5,00 | R$ 0,44 | **R$ 25,02** | **75,0%** |
| **Enterprise** | R$ 46,48 | R$ 11,10 | R$ 14,00 | R$ 2,18 | **R$ 73,76** | **75,4%** |

**Quando haveria prejuízo:** no pior caso, o Standard só passa a dar prejuízo se cada minuta custar mais de **R$ 7,94** (R$ 39,73 de margem ÷ 5 minutas), ou seja, cerca de 80 vezes o custo atual.

### Piso de preço (Anexo V, margem desejada de 70%, rateio fixo de R$ 3,30 por cliente com 100 clientes)
| Plano | Custos em R$ (Pix + IA + armazenamento + rateio) | Divisor | Preço Mínimo | Preço Praticado |
| :--- | :---: | :---: | :---: | :---: |
| **Standard** | R$ 4,69 | 0,145 | **R$ 32,34** | R$ 49,90 |
| **Pro** | R$ 7,04 | 0,145 | **R$ 48,55** | R$ 99,90 |
| **Enterprise** | R$ 13,28 | 0,145 | **R$ 91,59** | R$ 299,90 |

### Ponto de equilíbrio
Para cobrir o custo fixo de ~R$ 330 por mês, no pior caso, bastam **9 clientes Standard, 5 Pro ou 2 Enterprise**.

---

## Benchmark com Concorrentes Diretos

| Serviço | Preço Mensal | Escopo | IA para Proposta | Multiusuário / Multiempresa |
| :--- | :---: | :--- | :---: | :---: |
| Radar Editais (Solutiva) | R$ 39,90 a R$ 119,90 | Alertas por palavra-chave | Não | Não |
| AltEditais Pro | R$ 49,90 (anual R$ 41,50) | Busca de editais e escrita de projetos | Sim (créditos) | Não |
| Radar Editais IA (Profissional) | R$ 79,00 | Base completa, minuta e chat com o edital | Sim | Não |
| Radar dos Editais VIP | R$ 97 a R$ 197 | Licitações e fomento, alertas | Não | Não |
| **Anjo Nexus** | **R$ 49,90 a R$ 299,90** | **Radar, compatibilidade, Kanban, minuta formal, portal da startup** | **Sim** | **Sim (até 15 membros e 50 startups)** |

O diferencial deixa de ser "único com IA" e passa a ser **o único voltado para consultorias**: equipe com permissões, várias startups por conta, Kanban por startup, portal de acompanhamento para o cliente final e minuta no formato dos editais de subvenção.

---

## Justificativa Acadêmica (TCC / Defesa de Banca)

1. **Números defensáveis:** uma margem bruta de 75% a 91% está dentro do padrão de SaaS (70% a 85%) e se sustenta diante de perguntas sobre imposto, meio de pagamento e infraestrutura. Uma margem de 99,5% não se sustenta.
2. **Preço com método explícito:** o piso pelo custo mostra que o negócio não opera no prejuízo. A âncora de mercado e o teto de valor mostram por que o preço não é maior nem menor.
3. **Posicionamento honesto:** reconhecer os concorrentes com IA e destacar o foco em consultorias fortalece a proposta de valor.

---

## Consequências

### Positivas:
- A viabilidade econômica continua demonstrada, agora com premissas verificáveis.
- O ponto de equilíbrio é baixo, de 2 a 9 clientes conforme o plano.
- As propostas da seção 5 aproximam o plano de entrada da oferta dos concorrentes, com custo adicional de IA de, no máximo, R$ 0,20 (Standard), R$ 1,00 (Pro) e R$ 2,00 (Enterprise) por cliente por mês, com a cota inteira usada.

### Mitigações / Trade-offs:
- Ainda há premissas a confirmar:
  - o anexo do Simples Nacional (CNAE e Fator R), com o contador;
  - a tarifa de cartão, no painel da AbacatePay;
  - o valor de renovação da hospedagem;
  - o preço do armazenamento de objetos.
- Na escala da projeção (centenas de agências), os anexos exigem armazenamento de objetos (Cloudflare R2 ou AWS S3), já previsto na ADR 047 de Roberto.
- As cotas de minutas do `PlanoSeeder` (5/25/70) foram implementadas; o ciclo anual no fluxo de assinatura (ADR 034 de Roberto), a compra de pacote avulso e o período de teste continuam propostos para implementação futura.
- O custo da IA depende do provedor. Limitar o raciocínio do Gemini (`thinkingBudget`) reduz custo e tempo de geração, mas precisa ser validado quanto à qualidade da minuta.

---

## Rastreabilidade
- **ADR revisada:** [ADR 020](./020-modelo-de-custos-precificacao-e-benchmark-competitivo.md) de Ademar e `DOCUMENTO_DE_CUSTOS_PRECIFICACAO_E_BENCHMARK.md`
- **ADRs relacionadas:** ADRs 004 e 008 de Ademar; ADRs 034, 035, 038, 044 e 047 de Roberto
- **Artefatos vinculados:** `PlanoSeeder`, `MinutaAiService`, `MinutaLimitService`, `AbacatePayService` e [ANALISE_REVISAO_PRECIFICACAO_ADR020B.md](./ANALISE_REVISAO_PRECIFICACAO_ADR020B.md)
- **Fontes de preço:**
  - [Gemini 2.5 Flash](https://ai.google.dev/pricing)
  - [Pix na AbacatePay](https://github.com/bacen/pix-api/discussions/266)
  - [cartão na AbacatePay](https://www.tabnews.com.br/Oletros/0efa9c5e-5de5-4bf9-9595-7ed496ad2bbd)
  - [Simples Nacional para software](https://agilize.com.br/artigos/simples-nacional-para-software)
