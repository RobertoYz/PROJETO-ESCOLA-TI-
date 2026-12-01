# ADR 050: Cache HTTP, Compressão e Cache Busting no Apache (`.htaccess`) (`EDTAN-370`)

## Status
Implementado

## Data
Novembro de 2026

## Contexto e Problema (Jira EDTAN-370)
O front é servido como arquivos estáticos pelo Apache da HostGator. Sem política de cache, o navegador revalidava ou baixava de novo todos os CSS, JS, fontes e imagens a cada página, e o texto trafegava sem compressão. Numa apresentação com centenas de pessoas acessando ao mesmo tempo, esse tráfego repetido disputaria os mesmos processos do servidor que atendem a API. Ao mesmo tempo, respostas da API não podem ficar em cache, sob risco de mostrar dados de outra conta ou dados desatualizados.

### Alternativas Consideradas e Rejeitadas
- **CDN externa** (ex.: Cloudflare): exigiria mudar o DNS do domínio e configurar um serviço de terceiros, fora do escopo da entrega.
- **Cache curto para todos os arquivos:** cada página ainda geraria revalidações (`304`) para dezenas de arquivos.
- **Nomes de arquivo com hash gerados por bundler:** o front é HTML/CSS/JS puro, sem etapa de build. O versionamento por `?v=AAAAMMDD` já existia e cumpre o mesmo papel.

---

## Decisão Arquitetural
1. **Compressão** `mod_deflate` para HTML, CSS, JS, JSON, SVG e texto.
2. **CSS, JS e fontes:** `Cache-Control: max-age=31536000, public, immutable` (1 ano). Esses arquivos são referenciados com `?v=AAAAMMDD` (*cache busting*). Uma alteração muda a versão em todos os links, imports e nas constantes `VERSAO_ASSETS`, e o navegador trata o arquivo como novo.
3. **HTML:** `no-cache, no-store, must-revalidate`. É o HTML que aponta para as versões novas, então ele é sempre buscado de novo.
4. **Imagens:** 7 dias (`max-age=604800, public`), sem `immutable`, porque não são versionadas.
5. **APK:** `no-cache, must-revalidate`, para o download ser sempre a versão mais recente do aplicativo.
6. **API e autenticação:** `SetEnvIf Request_URI "^/(api|sanctum)" IS_API_ROUTE` aplica `no-store` a todas as respostas dessas rotas.
7. **Regra de manutenção:** a cada mudança de front, todos os arquivos passam a usar a mesma versão. Uma busca por `?v=` confirma que nenhum ficou com versão antiga.

---

## Justificativa
Depois da primeira visita, o navegador reutiliza CSS, JS e fontes sem nenhuma requisição ao servidor. O servidor passa a atender praticamente só o HTML e a API. A compressão reduz de 70% a 80% o tamanho do texto. O versionamento existente torna o cache longo seguro: um deploy novo é visto na hora, porque o HTML nunca fica em cache.

---

## Consequências

### Positivas
- Menos requisições e menos banda por visitante, sobretudo em navegação entre páginas e em acessos repetidos.
- Dados da API nunca ficam em cache intermediário nem no navegador.

### Negativas / Trade-offs
- Um único arquivo com versão divergente faz o mesmo módulo ES ser carregado duas vezes, como dois módulos independentes. Esse defeito ocorreu uma vez (`servicoAutenticacao.js` importando `api.js?v=20261213`) e foi corrigido. A verificação passou a ser obrigatória em cada atualização.
- Imagens trocadas sem mudar o nome podem levar até 7 dias para aparecer a quem já visitou o site.
- O efeito depende de `mod_deflate`, `mod_expires` e `mod_headers` estarem ativos no servidor. Os blocos usam `<IfModule>`, então o site funciona sem eles, só que sem o ganho.

---

## Rastreabilidade
- **Demanda Jira** — `EDTAN-370`
- **ADRs relacionadas** — 017 de Ademar (deploy em produção) e 053 de Roberto
- **Artefatos vinculados** — `front/.htaccess`, `seletorGlobalStartup.js`, `sidebarGlobal.js` (`VERSAO_ASSETS`) e todos os HTML/JS do front (`?v=`)
