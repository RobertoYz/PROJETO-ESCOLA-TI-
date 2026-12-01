# Análise da precificação (ADR 020) e cálculo dos planos

Revisão da ADR 020 de Ademar e do `DOCUMENTO_DE_CUSTOS_PRECIFICACAO_E_BENCHMARK.md` contra o código atual (`PlanoSeeder`, `MinutaAiService`, ADR 047) e contra concorrentes diretos.

## Conclusão rápida

**Os preços (R$ 49,90 / R$ 99,90 / R$ 299,90) são viáveis e estão dentro do mercado.** As contas da ADR, porém, estão **otimistas demais**:

- deixam de fora custos relevantes, sendo o maior deles o **imposto**;
- usam o preço de um modelo de IA antigo;
- chamam de "lucro" o que é só margem bruta.

| | ADR 020 | Revisado (pior caso realista) |
|---|---|---|
| Margem bruta | 97,5% a 99,5% | **cerca de 75% a 91%** (com os novos limites de minutas) |
| Custo por minuta | R$ 0,007 | **~R$ 0,10** (14 vezes mais, ainda irrelevante) |
| Maior custo variável | gateway (R$ 0,80) | **imposto (6% a 15,5% da receita)** |

Uma margem bruta de 80% a 90% continua excelente para SaaS (o típico é de 70% a 85%), então a conclusão da ADR se mantém, mas com números defensáveis.

---

## 1. Erros e omissões encontrados

### 1.1 Preço da IA desatualizado
- **O documento** usa US$ 0,075 por milhão de tokens de entrada e US$ 0,30 por milhão de saída, que são preços do **Gemini 1.5 Flash**.
- **O código** chama `gemini-2.5-flash` (`MinutaAiService.php:260`), que custa **US$ 0,30 por milhão de entrada e US$ 2,50 por milhão de saída**: 4 vezes mais na entrada e 8 vezes mais na saída.
- **Raciocínio cobrado como saída:** o 2.5 Flash vem com "raciocínio" (*thinking*) ligado por padrão, e esses tokens são cobrados como saída. O código não desliga (`generationConfig` não define `thinkingBudget`).
- **Recálculo** (2.500 tokens de entrada, 3.500 de saída e ~3.000 de raciocínio, com o dólar a R$ 5,80):
  - entrada: 2.500 × US$ 0,30/M = US$ 0,00075
  - saída + raciocínio: 6.500 × US$ 2,50/M = US$ 0,01625
  - **total ≈ US$ 0,017 ≈ R$ 0,10 por minuta**, contra os R$ 0,007 da ADR.
- **Fallback:** quando o Gemini falha ou devolve um JSON inválido, a minuta é gerada de novo no DeepSeek ou no Groq, o que às vezes dobra o custo.
- **Divergência no texto:** o documento cita "Groq (Mixtral)", mas o código usa `llama-3.3-70b-versatile`.

### 1.2 Imposto não foi considerado (o maior item)
- Uma empresa de SaaS no Simples Nacional paga sobre o faturamento:
  - **6%** (Anexo III), se a folha de pagamento for pelo menos 28% da receita (Fator R);
  - **15,5%** (Anexo V), se não for.
- Para software, o anexo depende do CNAE e do Fator R. É preciso confirmar com um contador.
- **Peso na conta:** no plano Enterprise, isso significa R$ 18 a R$ 46 por mês, contra os R$ 1,59 de custo total que a ADR apresenta.

### 1.3 Pagamento com cartão não foi considerado
- O sistema aceita **PIX e cartão** (ADR 035), mas a ADR só conta o Pix (R$ 0,80).
- No cartão, a AbacatePay cobra cerca de **3,5% + R$ 0,60**. É um relato de terceiros, então confirme no painel da AbacatePay.
- **Exemplo:** no Enterprise, o cartão custa R$ 11,10, contra R$ 0,80 no Pix.

### 1.4 Armazenamento contradiz a ADR 047
- **O documento** diz "anexos até 10 MB, incluso na hospedagem até 100 GB".
- **Os planos de verdade** (`PlanoSeeder`) dão **1 GB, 5 GB e 25 GB por agência**.
- **A conta não fecha:** com 100 clientes Standard já seriam 100 GB, e os 470 clientes da projeção de 12 meses passariam de 1 TB. A hospedagem compartilhada não comporta isso.
- **Na escala da projeção:** é preciso armazenamento de objetos (Cloudflare R2 ou S3, cerca de US$ 0,015 por GB por mês; confirme o preço atual).

### 1.5 Custos fixos ausentes e "margem bruta" tratada como lucro
A projeção conclui "Lucro Bruto Operacional de R$ 632 mil (98,6%)", mas ignora:
- **contador:** cerca de R$ 200 a R$ 400 por mês no Simples;
- **renovação da hospedagem:** o R$ 39,90 costuma ser promocional;
- **e-mail transacional**, quando passar do limite do Gmail;
- **conta Google Play:** US$ 25, pago uma vez;
- **suporte e pró-labore**, entre outros.

Margem bruta não é lucro. Na banca, vale separar:
- **custo variável por cliente** (imposto, gateway, IA, armazenamento);
- **custo fixo do negócio** (hospedagem, contador, domínio).

### 1.6 Benchmark comparou com o mercado errado
- **O que a ADR compara:** plataformas de licitação (R$ 350 a R$ 1.500) e consultorias (R$ 3.000+), o que faz o Anjo Nexus parecer muito barato.
- **O que existe de fato:** concorrentes diretos de editais e fomento, com IA, na faixa de **R$ 40 a R$ 200**.
- **Alegação que não se sustenta:** a afirmação de ser o único com fomento e minuta por IA. O Radar Editais IA e o AltEditais já escrevem propostas com IA (ver seção 4).

### 1.7 Detalhes menores
- O domínio citado é `anjonexus.intalenti.com.br`; o atual é `anjonexus.com.br`.
- A ADR **não explica como os preços foram definidos**. Ela só os lista. A seção 3 abaixo propõe o cálculo.

---

## 2. Custo real por cliente (mensal, cota 100% usada)

### Premissas
- **Imposto:** Simples Nacional, com 6% (Anexo III) e 15,5% (Anexo V).
- **Pix:** R$ 0,80 por pagamento.
- **Cartão:** 3,5% + R$ 0,60 (a confirmar).
- **IA:** R$ 0,10 por minuta; no pior caso, R$ 0,20 (a minuta é gerada de novo pelo fallback).
- **Armazenamento:** cota cheia, a US$ 0,015 por GB (R2), com o dólar a R$ 5,80.
- **Limites:** os novos, definidos na seção 4 (5, 25 e 70 minutas).

### Custo variável (Pix, Anexo III a 6%)

| Plano | Preço | Imposto | Pix | IA | Armazenamento | **Custo** | **Margem bruta** |
|---|---|---|---|---|---|---|---|
| Standard | 49,90 | 2,99 | 0,80 | 0,50 (5 minutas) | 0,09 (1 GB) | **4,38** | **91,2%** |
| Pro | 99,90 | 5,99 | 0,80 | 2,50 (25) | 0,44 (5 GB) | **9,73** | **90,3%** |
| Enterprise | 299,90 | 17,99 | 0,80 | 7,00 (70) | 2,18 (25 GB) | **27,97** | **90,7%** |

### Pior caso: cartão, Anexo V (15,5%) e IA em dobro

| Plano | Imposto | Cartão | IA | Armazenamento | **Custo** | **Margem bruta** |
|---|---|---|---|---|---|---|
| Standard | 7,73 | 2,35 | 1,00 | 0,09 | **11,17** | **77,6%** |
| Pro | 15,48 | 4,10 | 5,00 | 0,44 | **25,02** | **75,0%** |
| Enterprise | 46,48 | 11,10 | 14,00 | 2,18 | **73,76** | **75,4%** |

**Quando haveria prejuízo:** no pior caso, o Standard só daria prejuízo se cada minuta custasse mais de **R$ 7,94**, cerca de 80 vezes o custo atual.

### Custo fixo e ponto de equilíbrio
| Item | Valor estimado |
|---|---|
| Hospedagem | R$ 60 a R$ 80 por mês (valor de renovação estimado; confirme o seu plano) |
| Domínio | R$ 3,33 por mês |
| Contador | R$ 250 por mês |
| **Total** | **~R$ 330 por mês** |

- **Ponto de equilíbrio:** R$ 330 ÷ ~R$ 40 de contribuição por cliente Standard no pior caso ≈ **9 clientes Standard** para cobrir os custos fixos (ou 5 Pro, ou 2 Enterprise).

---

## 3. O cálculo para apresentar: como os preços foram definidos

Preço de SaaS não sai só do custo. Usamos **três referências**, e o preço final fica entre o piso e o teto.

### 3.1 Piso: preço mínimo pelo custo (*cost-plus*)

```
Preço mínimo = (custo fixo por unidade + custos variáveis em R$) ÷ (1 − imposto − taxa % do gateway − margem desejada)
```

**Exemplo** com Anexo V (15,5%), margem desejada de 70% e rateio fixo de R$ 3,30 por cliente (R$ 330 ÷ 100 clientes):

| Plano | Custos em R$ (Pix + IA + armazenamento + rateio) | Divisor (1 − 0,155 − 0,70) | **Preço mínimo** | Preço atual |
|---|---|---|---|---|
| Standard | 0,80 + 0,50 + 0,09 + 3,30 = 4,69 | 0,145 | **R$ 32,34** | R$ 49,90 ✓ |
| Pro | 0,80 + 2,50 + 0,44 + 3,30 = 7,04 | 0,145 | **R$ 48,55** | R$ 99,90 ✓ |
| Enterprise | 0,80 + 7,00 + 2,18 + 3,30 = 13,28 | 0,145 | **R$ 91,59** | R$ 299,90 ✓ |

Os três preços ficam bem acima do piso. O custo **não** é o que limita o preço; o que define o valor são o mercado e o valor entregue.

### 3.2 Âncora de mercado: concorrentes diretos

| Serviço | Preço por mês | Usuários / escopo | IA para escrever proposta |
|---|---|---|---|
| Radar Editais (Solutiva) | R$ 39,90 / 79,90 / 119,90 | 1 a 5 monitores; foco em alertas | Não |
| AltEditais Pro | R$ 49,90 (anual R$ 41,50) | 1 usuário | Sim (500 créditos) |
| Radar Editais IA (Profissional) | R$ 79 | 1 consultor | Sim (minuta + 100 perguntas) |
| Radar dos Editais VIP | R$ 197 (mensal) / R$ 147 (semestral) / R$ 97 (anual) | 1 usuário; licitação + fomento | Não |
| **Anjo Nexus** | **R$ 49,90 / 99,90 / 299,90** | **1 a 15 membros e 2 a 50 startups** | **Sim (5 / 25 / 70 minutas)** |

- **Standard (R$ 49,90):** no mesmo patamar do AltEditais e entre os planos de entrada do mercado (R$ 40 a R$ 80).
- **Pro (R$ 99,90):** entre o Radar Editais IA (R$ 79) e o Radar dos Editais VIP (R$ 147 a R$ 197), entregando equipe de 5 pessoas, 10 startups e Kanban, que os concorrentes não têm.
- **Enterprise (R$ 299,90):** acima de todos. A justificativa é que os concorrentes vendem **um usuário cuidando de uma empresa**, enquanto o Enterprise atende **uma consultoria com 15 pessoas e 50 startups**.

### 3.3 Teto de valor: o que o cliente economiza
- Uma consultoria tradicional cobra de **R$ 3.000 a R$ 10.000 por mês**, mais 10% a 25% do valor captado.
- Uma minuta feita à mão leva **dias de trabalho de um consultor**. A R$ 100 por hora, 8 horas já somam R$ 800 por minuta.
- O Pro inclui 25 minutas por R$ 99,90, ou **R$ 4,00 por minuta**, mesmo se a pessoa só usar as minutas.

### 3.4 Métrica de valor: preço por startup gerenciada
| Plano | Preço | Startups | **Custo por startup** |
|---|---|---|---|
| Standard | R$ 49,90 | 2 | R$ 24,95 |
| Pro | R$ 99,90 | 10 | R$ 9,99 |
| Enterprise | R$ 299,90 | 50 | R$ 6,00 |

É o mesmo produto para o cliente que cresce: quanto mais startups a consultoria acompanha, mais barato fica por startup. Isso incentiva o upgrade.

---

## 4. Recomendações

### Para a apresentação (sem mexer no código)
1. **Atualizar a ADR 020 e o documento de custos** com:
   - o preço correto do Gemini 2.5 Flash;
   - o imposto;
   - o cartão;
   - o armazenamento real;
   - a separação entre margem bruta e custos fixos;
   - os concorrentes diretos.
2. **Usar a margem revisada de 75% a 91%.** É defensável e ainda é excelente para SaaS. Uma margem de 99,5% chama a atenção da banca e fica difícil de defender.
3. **Corrigir o benchmark:** não alegar ser o único com IA. O diferencial real é **multiusuário + multiempresa + Kanban + minuta formal**, voltado para consultorias.

### Sugestão de preços e limites

**Preços mensais: manter R$ 49,90 / R$ 99,90 / R$ 299,90.** Os três estão bem acima do piso de custo e dentro da faixa dos concorrentes. Subir agora não tem respaldo: ainda não há clientes pagando para validar o valor. Baixar também não faz sentido, porque o Standard já empata com o mais barato que tem IA (AltEditais).

**Limites: aumentar só a cota de minutas.** Startups, membros e armazenamento continuam iguais.

| Plano | Preço | Startups | Membros | Minutas IA/mês | Armazenamento |
|---|---|---|---|---|---|
| Standard | R$ 49,90 | 2 | 1 | 3 → **5** | 1 GB |
| Pro | R$ 99,90 | 10 | 5 | 15 → **25** | 5 GB |
| Enterprise | R$ 299,90 | 50 | 15 | 50 → **70** | 25 GB |

- **Por que mais minutas:**
  - com poucas minutas, os planos ficavam atrás dos concorrentes que já escrevem com IA (AltEditais com 500 créditos, Radar Editais IA a R$ 79);
  - o aumento custa no máximo **R$ 0,20 (Standard), R$ 1,00 (Pro) e R$ 2,00 (Enterprise) por cliente por mês**, com a cota inteira usada;
  - a margem continua entre 75% e 91% (seção 2).
- **Minutas por startup:** 2,5 no Standard, 2,5 no Pro e 1,4 no Enterprise. É menor no Enterprise porque, numa carteira de 50 startups, nem todas disputam editais no mesmo mês.
- **O upgrade continua fazendo sentido:** o Pro dá 5 vezes as minutas e as startups do Standard, além de equipe de 5 pessoas.
- **Armazenamento:** segue a regra da ADR 047 (512 MB por startup contratada), então não muda.
- **Riscos que não são financeiros:**
  - cada minuta ainda prende uma requisição por 15 a 40 s, então cotas maiores reforçam a necessidade da **minuta em fila**;
  - as chaves do Gemini precisam ser do plano pago. O gratuito tem limite diário e pode usar os dados para treinar modelos, o que é um problema de LGPD.

### Ofertas novas (precisam de código)

| Oferta | Proposta | Motivo |
|---|---|---|
| **Plano anual** | Pague 10 meses e leve 12: Standard **R$ 499**, Pro **R$ 999**, Enterprise **R$ 2.999** | Todos os concorrentes têm. Reduz cancelamento e dá caixa adiantado. O Standard anual empata com o AltEditais (R$ 498). |
| **Pacote avulso de minutas** | **5 minutas por R$ 19,90** (R$ 3,98 cada) | A ADR 020 já promete isso, mas não existe no código. Custa R$ 0,50 e rende R$ 19,90, e evita que o cliente faça upgrade só por causa de minutas. |
| **Teste grátis** | **7 dias**, com o limite do Standard e só **1 minuta** | É o padrão do mercado (5 a 7 dias). Limitar a 1 minuta evita gasto com IA de quem só quer testar. A confirmação de e-mail que já existe reduz contas falsas. |

### Ajuste técnico de custo
- **Limitar o raciocínio do Gemini** (`thinkingBudget`) ou testar o `gemini-2.5-flash-lite`. Isso pode cortar o custo da minuta pela metade ou mais e deixar a geração mais rápida. Só vale se a qualidade da minuta continuar boa; compare algumas minutas antes de trocar.

### O que é só documento e o que precisa de código
- **Só documento (dá para a apresentação):** manter os preços e apresentar o cálculo, a margem revisada e o benchmark.
- **Mudança simples (`PlanoSeeder`):** os novos limites do Standard.
- **Mudança maior:** anual, pacote avulso e teste grátis mexem no fluxo de assinatura e pagamento. Deixe para depois da apresentação.

## Fontes e confiabilidade dos números
- **Gemini 2.5 Flash** (US$ 0,30 / US$ 2,50 por milhão de tokens): [OpenRouter](https://openrouter.ai/blog/gemini-25-flash-api-pricing-quickstart-provider-comparison) e [página de preços do Google](https://ai.google.dev/pricing).
- **AbacatePay:** Pix R$ 0,80 ([discussão no GitHub do Bacen](https://github.com/bacen/pix-api/discussions/266)) e cartão cerca de 3,5% + R$ 0,60 ([TabNews](https://www.tabnews.com.br/Oletros/0efa9c5e-5de5-4bf9-9595-7ed496ad2bbd)). São relatos de terceiros; confirme no painel.
- **Simples Nacional** (Anexo III 6%, Anexo V 15,5%, Fator R de 28%): [Agilize](https://agilize.com.br/artigos/simples-nacional-para-software) e [Conta Azul](https://contaazul.com/blog/anexo-3-simples-nacional/). Confirme o CNAE com um contador.
- **Cloudflare R2** (~US$ 0,015 por GB por mês), **renovação da HostGator** e **contador**: estimativas; confirme antes de publicar.
- **Concorrentes:** preços enviados pelo usuário a partir de radardoseditais.com, radareditais.solutivasistemas.com.br, radareditais.ia.br e alteditais.com.br.
