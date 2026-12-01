# Diagrama de classes — parte B: serviços, adaptadores e controle de acesso

Esta parte mostra as classes que contêm a regra de negócio (`app/Services`), as que traduzem APIs externas (`app/Adapters`) e as que controlam o acesso (`app/Policies`, `app/Http/Middleware`, `app/Exceptions`, `app/Rules`). Os models aparecem só com o nome, porque já estão detalhados na parte A.

## Código PlantUML

```plantuml
@startuml Classes_B_Servicos
skinparam monochrome true
skinparam shadowing false
skinparam classAttributeIconSize 0
skinparam defaultFontName Arial
skinparam packageStyle rectangle
hide circle
hide empty members
title Anjo Nexus - Diagrama de classes (parte B): serviços, adaptadores e controle de acesso

package "Models (detalhados na parte A)" {
  class Agencia
  class User
  class Plano
  class Startup
  class StartupPortalAcesso
  class Edital
  class Minuta
  class KanbanBoard
  class KanbanCard
  class KanbanAnexo
  class AlertaMatch
  class AlertaPrazo
  class DocumentoLegal
  class TermoAceite
  class EmailVerificacaoCadastro
  enum Permissao <<enumeration>>
}

package "Adapters" {
  class AbacatePayAdapter {
    + paraPayloadCriacao(agencia, usuario, plano, urlRetorno : string, forma : string) : array
    + deRespostaCriacao(resposta : array) : array
    + normalizarRetornoCobranca(cobranca : array) : array
    + deWebhookPayload(payload : array) : array
    + traduzirStatus(statusExterno : string, evento : string) : string
  }
  class BrasilApiCnpjAdapter {
    + deBrasilApi(bruto : array, digitos : string) : array
    + deReceitaWs(bruto : array, digitos : string) : array
    + paraRespostaApi(dados : array) : array
    + padronizarPorte(porte : string) : string
  }
}

package "Services - conta e assinatura" {
  class VerificacaoEmailCadastroService {
    + enviarCodigo(email : string, nome : string) : array
    + verificarCodigo(email : string, codigo : string) : array
    + validarEConsumirToken(email : string, token : string) : void
  }
  class TermoAceiteService {
    + vigentes() : Collection
    + validar(requisicao : Request) : Collection
    + registrar(usuario : User, documentos : Collection, requisicao : Request) : void
    + iniciarRetencao(usuarios : array) : void
    + publicarNovaVersao(tipo, versao, titulo, conteudo) : DocumentoLegal
  }
  class AbacatePayService {
    + gerarCobranca(agencia, usuario, plano, forma : string, trocaPlano : bool) : array
    + consultarStatusCobranca(idTransacao : string) : array
    + estaExpirado(agencia : Agencia) : bool
  }
  class PlanoQuotaService {
    + getUsageSummary(agencia : Agencia) : array
    + assertCanCreateStartup(agencia : Agencia) : void
    + obterResumoCotaEquipe(agencia : Agencia) : array
    + validarLimiteEquipe(agencia : Agencia, acao : string) : void
  }
  class TrocaPlanoService {
    + simular(usuario : User, destino : Plano) : array
    + trocar(usuario : User, destino : Plano, forma : string, tipoSimulado : string) : array
    + cancelarDowngradeAgendado(usuario : User) : void
    + aplicarDowngradeVencido(agencia : Agencia) : void
  }
  class EquipeService {
    + listarMembros(ator : User) : array
    + convidar(ator : User, dados : array) : array
    + reenviarConvite(ator : User, alvo : User) : array
    + aceitarConvite(dados : array) : User
    + atualizarPermissoes(ator : User, alvo : User, permissoes : array) : array
    + atualizarStatus(ator : User, alvo : User, status : string) : array
    + remover(ator : User, alvo : User) : void
    + revogarSessoesETokens(membro : User) : void
  }
  class AdminService {
    + obterMetricasDashboard() : array
    + listarAgencias(filtros : array) : LengthAwarePaginator
    + alterarStatusAgencia(id : int, status : string, motivo : string, adminId : int) : Agencia
    + ajustarPlanoAgencia(id : int, planoId : int, diasExtras : int) : Agencia
    + excluirAgencia(id : int) : void
    + obterStatusRadares(forcar : bool) : array
    + obterDetalhesRadar(fonte : string) : array
    + sincronizarRadar(alvo : string) : array
  }
}

package "Services - startups, editais e alertas" {
  class CnpjService {
    + consultar(cnpj : string, ignorarCache : bool) : array
  }
  class StartupPortalService {
    + autenticar(login : string, senha : string) : array
    + salvar(startup : Startup, dados : array, criar : bool) : array
    + acompanhamento(perfil : StartupPortalAcesso) : array
  }
  class RadarEditaisService {
    + lerParametros(entrada : array) : array
    + listarPaginado(params : array, usuario : User) : array
    + detalhe(id : int, usuario : User, startupId : int) : array
    + calcularScoreMatch(edital : Edital, startup : Startup) : int
  }
  class AlertaMatchService {
    + verificarEGerarAlertas(startup : Startup, usuario : User, limiteScore : int) : array
    + listarAlertas(usuario : User, startupId : int, naoLidos : bool) : Collection
    + contarNaoLidos(usuario : User, startupId : int) : int
    + marcarComoLido(id : int, usuario : User) : bool
    + marcarTodosComoLidos(usuario : User, startupId : int) : int
  }
  class AlertaPrazoService {
    + verificarEGerarAlertasPrazos(usuario : User, startupId : int) : array
    + enviarEmailAlertaPrazo(usuario : User, alerta : AlertaPrazo) : bool
    + listarAlertas(usuario : User, startupId : int) : Collection
    + marcarComoLido(id : int, usuario : User) : AlertaPrazo
  }
  class PdfExtractorService {
    + extrairTexto(caminhoOuUrl : string) : string
    + extrairDadosEstruturados(texto : string) : array
    + extrairDocumentosExigidos(texto : string) : array
  }
}

package "Services - Kanban e minutas" {
  class KanbanService {
    + getOrCreateBoard(agenciaId : int, startupNome : string, startupId : int) : KanbanBoard
    + createCard(dados : array) : KanbanCard
    + moveCard(cardId : int, colunaId : int, anterior : float, posterior : float) : KanbanCard
    + deleteCard(cardId : int) : bool
  }
  class CardMovementService {
    + move(card : KanbanCard, colunaId : int, anterior : float, posterior : float) : KanbanCard
    - calculateNewPosition(anterior : float, posterior : float) : float
  }
  class ArmazenamentoKanbanService {
    + consumo(agencia : Agencia) : array
    + arquivos(agenciaId : int, startupId : int) : array
    + atualizarCard(agenciaId : int, id : int, dados : array, arquivo : UploadedFile) : KanbanCard
    + baixar(agenciaId : int, id : int) : StreamedResponse
    + excluir(agenciaId : int, id : int) : array
    + agendarExclusao(arquivos : iterable) : void
    + limparPendencias() : void
  }
  class MinutaLimitService {
    + obterConsumoMinutas(usuario : User) : array
    + podeGerarMinuta(usuario : User, startup : Startup) : bool
  }
  class MinutaAiService {
    + gerarMinuta(startup : Startup, edital : Edital, ideia : string) : array
    + calcularMatchEditais(startup : Startup, editais : iterable) : array
    - callGemini(sistema : string, prompt : string) : string
    - callDeepSeek(sistema : string, prompt : string) : string
    - callGroq(sistema : string, prompt : string) : string
    - gerarMinutaFallback(startup, edital, ideia : string) : array
  }
  class DocumentExportService {
    + exportarDocx(minuta : Minuta) : string
    + gerarHtmlParaPdf(minuta : Minuta) : string
  }
}

package "Controle de acesso" {
  class StartupPolicy {
    + create(usuario : User) : bool
    + view(usuario : User, startup : Startup) : bool
    + update(usuario : User, startup : Startup) : bool
    + delete(usuario : User, startup : Startup) : bool
  }
  class EquipePolicy {
    + viewAny(usuario : User) : bool
    + create(usuario : User) : bool
    + manageMember(ator : User, alvo : User) : bool
    + assignPermissions(ator : User, permissoes : array, alvo : User) : bool
  }
  class CheckPagamentoAtivo <<middleware>> {
    + handle(requisicao : Request, proximo : Closure) : Response
  }
  class EnsureAdminGlobal <<middleware>> {
    + handle(requisicao : Request, proximo : Closure) : Response
  }
  class IsolarPortalStartup <<middleware>> {
    + handle(requisicao : Request, proximo : Closure) : Response
  }
  class PlanLimitExceededException <<exception>> {
    + getErrorCode() : string
    + getAtual() : int
    + getLimite() : int
    + getRestantes() : int
    + getPlanoAtual() : string
  }
  class CnpjValidationRule <<rule>> {
    + validate(atributo : string, valor, falha : Closure) : void
    + isValid(cnpj : string) : bool
  }
}

' ================= DEPENDÊNCIAS (<<use>>) E COMPOSIÇÃO POR INJEÇÃO =================
AbacatePayService o--> "1" AbacatePayAdapter
CnpjService o--> "1" BrasilApiCnpjAdapter
KanbanService o--> "1" CardMovementService
AlertaMatchService o--> "1" MinutaAiService
EquipeService o--> "1" EquipePolicy
EquipeService o--> "1" PlanoQuotaService
TrocaPlanoService o--> "1" PlanoQuotaService
TrocaPlanoService o--> "1" AbacatePayService

TrocaPlanoService o--> "1" AbacatePayAdapter

VerificacaoEmailCadastroService ..> EmailVerificacaoCadastro : <<use>>
TermoAceiteService ..> DocumentoLegal : <<use>>
TermoAceiteService ..> TermoAceite : <<create>>
AbacatePayService ..> Agencia : <<use>>
AbacatePayService ..> Plano : <<use>>
PlanoQuotaService ..> PlanLimitExceededException : <<throw>>
TrocaPlanoService ..> Agencia : <<use>>
EquipeService ..> User : <<use>>
AdminService ..> Agencia : <<use>>
AdminService ..> Edital : <<use>>

CnpjService ..> CnpjValidationRule : <<use>>
StartupPortalService ..> StartupPortalAcesso : <<use>>
StartupPortalService ..> KanbanCard : <<use>>
RadarEditaisService ..> Edital : <<use>>
RadarEditaisService ..> Startup : <<use>>
AlertaMatchService ..> AlertaMatch : <<create>>
AlertaPrazoService ..> AlertaPrazo : <<create>>
AlertaPrazoService ..> Edital : <<use>>
AlertaPrazoService ..> KanbanCard : <<use>>
ArmazenamentoKanbanService ..> KanbanAnexo : <<create>>

KanbanService ..> KanbanBoard : <<use>>
KanbanService ..> KanbanCard : <<create>>
ArmazenamentoKanbanService ..> KanbanCard : <<use>>
MinutaLimitService ..> Minuta : <<use>>
MinutaAiService ..> Startup : <<use>>
MinutaAiService ..> Edital : <<use>>
DocumentExportService ..> Minuta : <<use>>

StartupPolicy ..> Permissao : <<use>>
EquipePolicy ..> Permissao : <<use>>
CheckPagamentoAtivo ..> Agencia : <<use>>
EnsureAdminGlobal ..> User : <<use>>
IsolarPortalStartup ..> StartupPortalAcesso : <<use>>
@enduml
```

## Código Mermaid

Os pacotes viraram `namespace` do Mermaid, que não aceita espaço nem hífen no nome. A agregação aparece como `o--`, sem seta de navegação, porque o Mermaid não combina os dois símbolos.

```mermaid
%%{init: {'theme': 'neutral'}}%%
classDiagram
    direction LR

    namespace Adapters {
        class AbacatePayAdapter {
            +paraPayloadCriacao(agencia, usuario, plano, urlRetorno, forma) array
            +deRespostaCriacao(array resposta) array
            +normalizarRetornoCobranca(array cobranca) array
            +deWebhookPayload(array payload) array
            +traduzirStatus(string statusExterno, string evento) string
        }
        class BrasilApiCnpjAdapter {
            +deBrasilApi(array bruto, string digitos) array
            +deReceitaWs(array bruto, string digitos) array
            +paraRespostaApi(array dados) array
            +padronizarPorte(string porte) string
        }
    }

    namespace ServicosContaAssinatura {
        class VerificacaoEmailCadastroService {
            +enviarCodigo(string email, string nome) array
            +verificarCodigo(string email, string codigo) array
            +validarEConsumirToken(string email, string token) void
        }
        class TermoAceiteService {
            +vigentes() Collection
            +validar(Request requisicao) Collection
            +registrar(User usuario, Collection documentos, Request requisicao) void
            +iniciarRetencao(array usuarios) void
            +publicarNovaVersao(tipo, versao, titulo, conteudo) DocumentoLegal
        }
        class AbacatePayService {
            +gerarCobranca(agencia, usuario, plano, string forma, bool trocaPlano) array
            +consultarStatusCobranca(string idTransacao) array
            +estaExpirado(Agencia agencia) bool
        }
        class PlanoQuotaService {
            +getUsageSummary(Agencia agencia) array
            +assertCanCreateStartup(Agencia agencia) void
            +obterResumoCotaEquipe(Agencia agencia) array
            +validarLimiteEquipe(Agencia agencia, string acao) void
        }
        class TrocaPlanoService {
            +simular(User usuario, Plano destino) array
            +trocar(User usuario, Plano destino, string forma, string tipoSimulado) array
            +cancelarDowngradeAgendado(User usuario) void
            +aplicarDowngradeVencido(Agencia agencia) void
        }
        class EquipeService {
            +listarMembros(User ator) array
            +convidar(User ator, array dados) array
            +reenviarConvite(User ator, User alvo) array
            +aceitarConvite(array dados) User
            +atualizarPermissoes(User ator, User alvo, array permissoes) array
            +atualizarStatus(User ator, User alvo, string status) array
            +remover(User ator, User alvo) void
            +revogarSessoesETokens(User membro) void
        }
        class AdminService {
            +obterMetricasDashboard() array
            +listarAgencias(array filtros) LengthAwarePaginator
            +alterarStatusAgencia(int id, string status, string motivo, int adminId) Agencia
            +ajustarPlanoAgencia(int id, int planoId, int diasExtras) Agencia
            +excluirAgencia(int id) void
            +obterStatusRadares(bool forcar) array
            +obterDetalhesRadar(string fonte) array
            +sincronizarRadar(string alvo) array
        }
    }

    namespace ServicosStartupsEditaisAlertas {
        class CnpjService {
            +consultar(string cnpj, bool ignorarCache) array
        }
        class StartupPortalService {
            +autenticar(string login, string senha) array
            +salvar(Startup startup, array dados, bool criar) array
            +acompanhamento(StartupPortalAcesso perfil) array
        }
        class RadarEditaisService {
            +lerParametros(array entrada) array
            +listarPaginado(array params, User usuario) array
            +detalhe(int id, User usuario, int startupId) array
            +calcularScoreMatch(Edital edital, Startup startup) int
        }
        class AlertaMatchService {
            +verificarEGerarAlertas(Startup startup, User usuario, int limiteScore) array
            +listarAlertas(User usuario, int startupId, bool naoLidos) Collection
            +contarNaoLidos(User usuario, int startupId) int
            +marcarComoLido(int id, User usuario) bool
            +marcarTodosComoLidos(User usuario, int startupId) int
        }
        class AlertaPrazoService {
            +verificarEGerarAlertasPrazos(User usuario, int startupId) array
            +enviarEmailAlertaPrazo(User usuario, AlertaPrazo alerta) bool
            +listarAlertas(User usuario, int startupId) Collection
            +marcarComoLido(int id, User usuario) AlertaPrazo
        }
        class PdfExtractorService {
            +extrairTexto(string caminhoOuUrl) string
            +extrairDadosEstruturados(string texto) array
            +extrairDocumentosExigidos(string texto) array
        }
    }

    namespace ServicosKanbanMinutas {
        class KanbanService {
            +getOrCreateBoard(int agenciaId, string startupNome, int startupId) KanbanBoard
            +createCard(array dados) KanbanCard
            +moveCard(int cardId, int colunaId, float anterior, float posterior) KanbanCard
            +deleteCard(int cardId) bool
        }
        class CardMovementService {
            +move(KanbanCard card, int colunaId, float anterior, float posterior) KanbanCard
            -calculateNewPosition(float anterior, float posterior) float
        }
        class ArmazenamentoKanbanService {
            +consumo(Agencia agencia) array
            +arquivos(int agenciaId, int startupId) array
            +atualizarCard(int agenciaId, int id, array dados, UploadedFile arquivo) KanbanCard
            +baixar(int agenciaId, int id) StreamedResponse
            +excluir(int agenciaId, int id) array
            +agendarExclusao(iterable arquivos) void
            +limparPendencias() void
        }
        class MinutaLimitService {
            +obterConsumoMinutas(User usuario) array
            +podeGerarMinuta(User usuario, Startup startup) bool
        }
        class MinutaAiService {
            +gerarMinuta(Startup startup, Edital edital, string ideia) array
            +calcularMatchEditais(Startup startup, iterable editais) array
            -callGemini(string sistema, string prompt) string
            -callDeepSeek(string sistema, string prompt) string
            -callGroq(string sistema, string prompt) string
            -gerarMinutaFallback(startup, edital, string ideia) array
        }
        class DocumentExportService {
            +exportarDocx(Minuta minuta) string
            +gerarHtmlParaPdf(Minuta minuta) string
        }
    }

    namespace ControleDeAcesso {
        class StartupPolicy {
            +create(User usuario) bool
            +view(User usuario, Startup startup) bool
            +update(User usuario, Startup startup) bool
            +delete(User usuario, Startup startup) bool
        }
        class EquipePolicy {
            +viewAny(User usuario) bool
            +create(User usuario) bool
            +manageMember(User ator, User alvo) bool
            +assignPermissions(User ator, array permissoes, User alvo) bool
        }
        class CheckPagamentoAtivo {
            <<middleware>>
            +handle(Request requisicao, Closure proximo) Response
        }
        class EnsureAdminGlobal {
            <<middleware>>
            +handle(Request requisicao, Closure proximo) Response
        }
        class IsolarPortalStartup {
            <<middleware>>
            +handle(Request requisicao, Closure proximo) Response
        }
        class PlanLimitExceededException {
            <<exception>>
            +getErrorCode() string
            +getAtual() int
            +getLimite() int
            +getRestantes() int
            +getPlanoAtual() string
        }
        class CnpjValidationRule {
            <<rule>>
            +validate(string atributo, valor, Closure falha) void
            +isValid(string cnpj) bool
        }
    }

    namespace Models {
        class Agencia
        class User
        class Plano
        class Startup
        class StartupPortalAcesso
        class Edital
        class Minuta
        class KanbanBoard
        class KanbanCard
        class KanbanAnexo
        class AlertaMatch
        class AlertaPrazo
        class DocumentoLegal
        class TermoAceite
        class EmailVerificacaoCadastro
        class Permissao {
            <<enumeration>>
        }
    }

    %% Agregação = objeto recebido por injeção no construtor
    AbacatePayService o-- "1" AbacatePayAdapter
    CnpjService o-- "1" BrasilApiCnpjAdapter
    KanbanService o-- "1" CardMovementService
    AlertaMatchService o-- "1" MinutaAiService
    EquipeService o-- "1" EquipePolicy
    EquipeService o-- "1" PlanoQuotaService
    TrocaPlanoService o-- "1" PlanoQuotaService
    TrocaPlanoService o-- "1" AbacatePayService
    TrocaPlanoService o-- "1" AbacatePayAdapter

    %% Dependências
    VerificacaoEmailCadastroService ..> EmailVerificacaoCadastro : «use»
    TermoAceiteService ..> DocumentoLegal : «use»
    TermoAceiteService ..> TermoAceite : «create»
    AbacatePayService ..> Agencia : «use»
    AbacatePayService ..> Plano : «use»
    PlanoQuotaService ..> PlanLimitExceededException : «throw»
    TrocaPlanoService ..> Agencia : «use»
    EquipeService ..> User : «use»
    AdminService ..> Agencia : «use»
    AdminService ..> Edital : «use»

    CnpjService ..> CnpjValidationRule : «use»
    StartupPortalService ..> StartupPortalAcesso : «use»
    StartupPortalService ..> KanbanCard : «use»
    RadarEditaisService ..> Edital : «use»
    RadarEditaisService ..> Startup : «use»
    AlertaMatchService ..> AlertaMatch : «create»
    AlertaPrazoService ..> AlertaPrazo : «create»
    AlertaPrazoService ..> Edital : «use»
    AlertaPrazoService ..> KanbanCard : «use»

    KanbanService ..> KanbanBoard : «use»
    KanbanService ..> KanbanCard : «create»
    ArmazenamentoKanbanService ..> KanbanCard : «use»
    ArmazenamentoKanbanService ..> KanbanAnexo : «create»
    MinutaLimitService ..> Minuta : «use»
    MinutaAiService ..> Startup : «use»
    MinutaAiService ..> Edital : «use»
    DocumentExportService ..> Minuta : «use»

    StartupPolicy ..> Permissao : «use»
    EquipePolicy ..> Permissao : «use»
    CheckPagamentoAtivo ..> Agencia : «use»
    EnsureAdminGlobal ..> User : «use»
    IsolarPortalStartup ..> StartupPortalAcesso : «use»
```

## Convenções usadas

- **Só métodos públicos** de cada service, com o nome real do código. Os privados aparecem apenas quando explicam o desenho (a cascata de IA em `MinutaAiService` e o cálculo de posição em `CardMovementService`).
- **Parâmetros opcionais** foram simplificados: o tipo aparece sem o `?` do PHP.
- **Estereótipos** `<<middleware>>`, `<<exception>>` e `<<rule>>` dizem o papel da classe no Laravel. Policies não têm estereótipo porque o nome do pacote já diz o papel.
- **Controllers não aparecem**: eles só recebem a requisição, validam e chamam o service. Estão no diagrama de componentes, e as rotas estão na descrição dos casos de uso.

## Por que cada classe existe

### Adapters

| Classe | Por que existe |
|---|---|
| **AbacatePayAdapter** | Converte do modelo interno para o formato do gateway e de volta: monta o payload da cobrança, normaliza a resposta, lê o webhook e traduz os status do AbacatePay (`PAID`, `EXPIRED`...) para `ativo`, `pendente`, `suspenso` e `cancelado`. Assim, nenhum outro código conhece nomes do gateway. |
| **BrasilApiCnpjAdapter** | Converte as respostas da BrasilAPI e da ReceitaWS, que têm formatos diferentes, para um único formato interno, e padroniza o porte da empresa. |

### Services — conta e assinatura

| Classe | Por que existe |
|---|---|
| **VerificacaoEmailCadastroService** | Envia o código de 6 dígitos, confere (15 minutos, 5 tentativas) e emite e consome o token de uso único exigido no registro. |
| **TermoAceiteService** | Publica versões dos documentos legais, informa as vigentes, valida e registra o aceite e controla a retenção depois que a conta é encerrada. |
| **AbacatePayService** | Única classe que faz HTTP com o AbacatePay: cria e consulta cobranças, com tempo limite e chave de idempotência. |
| **PlanoQuotaService** | Motor central das cotas de startups e membros. Lança `PlanLimitExceededException` quando a cota estoura. |
| **TrocaPlanoService** | Simula e executa upgrade e downgrade, calcula o crédito em dias extras, recusa downgrade incompatível com o uso e aplica o downgrade agendado no vencimento. |
| **EquipeService** | Convite em dois canais (link e PIN), ativação, permissões, status e remoção de membros, sempre passando pela `EquipePolicy`. |
| **AdminService** | Métricas da plataforma, gestão das consultorias e monitoramento e sincronização dos radares. |

### Services — startups, editais e alertas

| Classe | Por que existe |
|---|---|
| **CnpjService** | Valida o CNPJ, consulta a BrasilAPI, cai para a ReceitaWS se ela falhar e guarda o resultado em cache por 7 dias. |
| **StartupPortalService** | Autentica a startup no portal, cria e altera a credencial e monta o resumo de acompanhamento. |
| **RadarEditaisService** | Lê os filtros, monta a consulta paginada, calcula o score de compatibilidade do edital com a startup e formata a listagem e o detalhe. Tirou essa lógica do `EditalController`. |
| **AlertaMatchService** | Gera, lista e marca como lidos os alertas de compatibilidade. O score vem de `MinutaAiService::calcularMatchEditais`. |
| **AlertaPrazoService** | Gera os alertas de prazo (até 15 dias), classifica a urgência, lista, marca como lido e envia o e-mail quando pedido. |
| **PdfExtractorService** | Extrai texto de PDF e, por expressões regulares, documentos exigidos, prazo, orçamento e faturamento. Usado só pelo comando manual `editais:processar-pdfs`. |

### Services — Kanban e minutas

| Classe | Por que existe |
|---|---|
| **KanbanService** | Cria o quadro com as colunas padrão na primeira vez, cria, move e exclui cards. |
| **CardMovementService** | Calcula a nova posição fracionária do card entre os vizinhos (*fractional indexing*), para mover sem renumerar a coluna. |
| **ArmazenamentoKanbanService** | Controla os anexos contra as cotas do plano (total e por arquivo), lista, baixa, exclui e limpa os arquivos pendentes. |
| **MinutaLimitService** | Conta as minutas geradas por IA no mês, incluindo as excluídas, e diz se ainda há crédito. |
| **MinutaAiService** | Monta o contexto, chama Gemini, DeepSeek e Groq em cascata, com sorteio entre várias chaves, e cai para um texto determinístico se todos falharem. Também calcula a compatibilidade por regras. |
| **DocumentExportService** | Gera o DOCX (OpenXML num `ZipArchive`) e o HTML que o Dompdf converte em PDF. |

### Controle de acesso

| Classe | Por que existe |
|---|---|
| **StartupPolicy** | Diz quem pode criar, ver, editar e excluir startup: mesma agência e a permissão correspondente. |
| **EquipePolicy** | Regras da equipe, inclusive a anti-delegação transitiva. |
| **CheckPagamentoAtivo** | Bloqueia com 403 (`PAGAMENTO_PENDENTE` ou `CONSULTORIA_SUSPENSA`) as rotas de startups e minutas quando a assinatura não está vigente. |
| **EnsureAdminGlobal** | Libera `/admin/*` só para `perfil_acesso = admin_global`. |
| **IsolarPortalStartup** | Faz o token do portal só funcionar em `/api/portal/*` e impede o contrário. |
| **PlanLimitExceededException** | Leva os números da cota (atual, limite, restantes, plano) até o tratador global em `bootstrap/app.php`, que responde 403 num JSON padronizado. |
| **CnpjValidationRule** | Valida os dígitos verificadores do CNPJ antes de qualquer chamada externa. |

## Por que cada relacionamento é desse tipo

### Agregação (losango vazio) com multiplicidade `1`

Foi usada quando um service **recebe outro objeto no construtor e o guarda num atributo** durante toda a vida dele:

- `AbacatePayService` → `AbacatePayAdapter`; `CnpjService` → `BrasilApiCnpjAdapter`
- `KanbanService` → `CardMovementService`; `AlertaMatchService` → `MinutaAiService`
- `EquipeService` → `EquipePolicy` e `PlanoQuotaService`
- `TrocaPlanoService` → `PlanoQuotaService`, `AbacatePayService` e `AbacatePayAdapter`

É agregação e não composição porque o objeto injetado não pertence ao service: o container do Laravel cria e pode compartilhar a mesma instância. A multiplicidade é `1` porque o construtor exige exatamente uma.

### Dependência (seta tracejada)

Foi usada quando o service **só usa a classe dentro de um método**, sem guardar referência: consultas a models, criação de registros e lançamento de exceção. O estereótipo diz o tipo de uso:

- `<<create>>`: o método instancia ou grava a classe (por exemplo, `AlertaMatchService` cria `AlertaMatch`).
- `<<use>>`: lê ou altera instâncias existentes.
- `<<throw>>`: lança a exceção (`PlanoQuotaService` → `PlanLimitExceededException`).

### Por que não há herança entre services

Nenhum service estende outro. A reutilização no projeto é feita por injeção, traits (`LimpaTextoTrait`, `ExcluiAnexosDoKanban`) e adapters. O diagrama não mostra herança porque o código não tem.

## Classes que existem mas foram deixadas fora deste diagrama

| Classe | Motivo |
|---|---|
| `RegistroService` | Nenhuma classe o chama. O cadastro real (agência, titular, cobrança e aceite numa transação) está escrito direto em `AuthController::registrarComPlano`. |
| `DeepSeekService` | Usado só pelo comando de teste `TestJob`. |
| `Jobs/AnalyzeEditalWithIA`, `Jobs/ScrapeEditalCompletoJob` | Não são enfileirados por nenhum fluxo ativo (só o comando de teste e o comando manual de PDFs os instanciam). |
| `Events/CardMovedToProposal` | É disparado pelo `CardMovementService`, mas não tem listener. |
| `Mail/*` | São só modelos de mensagem. O envio aparece no diagrama de componentes. |
| `VerificarStartupAtiva` (middleware) | Está registrado com o apelido `startup.ativa`, mas nenhuma rota o usa. |
