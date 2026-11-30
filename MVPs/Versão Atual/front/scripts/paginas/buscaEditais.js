import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261217';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261217';
import { inicializarTema } from '../componentes/tema.js?v=20261217';
import { obterStartupAtiva, exigirStartupAtiva, obterUsuarioLogado } from '../servicos/servicoAutenticacao.js?v=20261217';
import {
    buscarEditaisRadar,
    alternarFavoritoEdital,
    enviarEditalParaKanban,
    calcularDiasRestantes,
    resolverBadgePrazo
} from '../servicos/servicoEditais.js?v=20261217';

await exigirStartupAtiva({ permitirAdminGlobal: true });

// Editais já carregados (páginas 1..N) e metadados da última resposta paginada
let editaisCarregados = [];
let totalResultados = 0;
let totalCatalogo = 0;
let ultimaPagina = 1;
let paginaAtual = 0;
const contagens = { fontes: {}, favoritos: 0 };

const POR_PAGINA = 20;
const ATRASO_BUSCA_MS = 350;
const MAX_PAGINAS_RESTAURADAS = 10;

let controladorRequisicao = null;
let temporizadorBusca = null;
let paginasParaRestaurar = 1;

const CHAVE_ESTADO_RADAR = 'radar_editais_estado_retorno_v1';
const CHAVE_CACHE_EDITAL = 'radar_edital_aberto_cache_v1';

const AGENCIAS = ['FINEP', 'FAPESC', 'FAPESP', 'FAPEMIG', 'FAPERJ', 'FAPERGS', 'FAPEMAT', 'FAPEG', 'FAPDF'];

const NOMES_PERFIL = {
    empresa_sozinha: 'Empresa concorre sozinha',
    pesquisador_empresa: 'Pesquisador na empresa',
    apenas_pesquisador: 'Apenas pesquisador / ICT',
    consorcio: 'Parceria ou consórcio'
};

const NOMES_ABRANGENCIA = {
    nacional: 'Nacional',
    estadual: 'Estadual',
    mg: 'Minas Gerais (MG)',
    mt: 'Mato Grosso (MT)',
    go: 'Goiás (GO)',
    df: 'Distrito Federal (DF)',
    'centro-oeste': 'Centro-Oeste',
    regional: 'Regional'
};

const estadoFiltros = {
    termo: '',
    fontes: new Set(),
    apenasFavoritos: false,
    perfilBeneficiario: '',
    matchMinimo: 0,
    orcamentoMinimo: 0,
    abrangencia: '',
    ordenacao: 'match_desc'
};

/* ------------------------------------------------------------------ */
/* Utilitários de DOM                                                  */
/* ------------------------------------------------------------------ */

function criarElemento(tag, classe, texto) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto !== undefined && texto !== null) el.textContent = texto;
    return el;
}

function criarIcone(classe) {
    const i = document.createElement('i');
    i.className = classe;
    i.setAttribute('aria-hidden', 'true');
    return i;
}

function exibirFeedback(mensagem, tipo = 'erro') {
    const el = document.getElementById('feedbackRadar');
    if (!el) return;
    el.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : (tipo === 'aviso' ? 'alerta-aviso' : 'alerta-sucesso')}`;
    el.replaceChildren(
        criarIcone(tipo === 'erro' ? 'ph-fill ph-warning-circle' : (tipo === 'aviso' ? 'ph-fill ph-warning' : 'ph-fill ph-check-circle')),
        criarElemento('span', null, mensagem)
    );
    el.hidden = false;
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/* ------------------------------------------------------------------ */
/* Estado para o botão "Voltar" da página de detalhes                  */
/* ------------------------------------------------------------------ */

function salvarEstadoRadarParaRetorno(editalId = null) {
    const estado = {
        termo: estadoFiltros.termo || '',
        fontes: Array.from(estadoFiltros.fontes),
        apenasFavoritos: Boolean(estadoFiltros.apenasFavoritos),
        perfilBeneficiario: estadoFiltros.perfilBeneficiario || '',
        matchMinimo: Number(estadoFiltros.matchMinimo || 0),
        orcamentoMinimo: Number(estadoFiltros.orcamentoMinimo || 0),
        abrangencia: estadoFiltros.abrangencia || '',
        ordenacao: estadoFiltros.ordenacao || 'match_desc',
        paginasCarregadas: Math.max(1, paginaAtual),
        scrollListaTop: 0,
        scrollMainTop: 0,
        scrollWindowY: window.scrollY || document.documentElement.scrollTop || 0,
        filtrosAbertos: document.getElementById('searchFilterRail')?.classList.contains('aberto') || false,
        editalId: editalId ? String(editalId) : null,
        restaurar: true,
        timestamp: Date.now()
    };
    try {
        sessionStorage.setItem(CHAVE_ESTADO_RADAR, JSON.stringify(estado));
    } catch (_) {}
}

function sincronizarControlesComEstadoFiltros() {
    const input = document.getElementById('searchKeywordInput');
    if (input) input.value = estadoFiltros.termo;
    atualizarBotaoLimparBusca();

    document.querySelectorAll('.filter-fonte-check').forEach((chk) => {
        chk.checked = estadoFiltros.fontes.has(chk.value);
    });

    const chkFav = document.getElementById('filterApenasFavoritos');
    if (chkFav) chkFav.checked = estadoFiltros.apenasFavoritos;

    const valores = {
        filterPerfilBeneficiario: estadoFiltros.perfilBeneficiario,
        filterMatchMinimo: String(estadoFiltros.matchMinimo),
        filterOrcamentoMinimo: String(estadoFiltros.orcamentoMinimo),
        filterAbrangencia: estadoFiltros.abrangencia,
        searchSortSelect: estadoFiltros.ordenacao
    };
    Object.entries(valores).forEach(([id, valor]) => {
        const sel = document.getElementById(id);
        if (sel) sel.value = valor;
    });
}

function atualizarBotaoLimparBusca() {
    const btn = document.getElementById('btnLimparBusca');
    if (btn) btn.hidden = estadoFiltros.termo.trim().length === 0;
}

/* ------------------------------------------------------------------ */
/* Inicialização                                                       */
/* ------------------------------------------------------------------ */

function inicializarBuscaEditais() {
    inicializarTema();
    lerParametrosIniciaisUrl();
    configurarEventos();
    inicializarSidebarGlobal('busca');
    inicializarSeletorGlobal('container-seletor-global', {
        onTrocarStartup: () => {
            carregarCatalogo();
        }
    });
    carregarCatalogoInicial();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarBuscaEditais);
} else {
    inicializarBuscaEditais();
}

function lerParametrosIniciaisUrl() {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    const fonte = params.get('fonte');
    const restaurarUrl = params.get('restaurar') === '1';

    let estadoSalvo = null;
    try {
        const bruto = sessionStorage.getItem(CHAVE_ESTADO_RADAR);
        if (bruto) estadoSalvo = JSON.parse(bruto);
    } catch (_) {}

    if (estadoSalvo && (restaurarUrl || estadoSalvo.restaurar)) {
        estadoFiltros.termo = estadoSalvo.termo || '';
        estadoFiltros.fontes = new Set(Array.isArray(estadoSalvo.fontes) ? estadoSalvo.fontes : []);
        estadoFiltros.apenasFavoritos = Boolean(estadoSalvo.apenasFavoritos);
        estadoFiltros.perfilBeneficiario = estadoSalvo.perfilBeneficiario || '';
        estadoFiltros.matchMinimo = Number(estadoSalvo.matchMinimo || 0);
        estadoFiltros.orcamentoMinimo = Number(estadoSalvo.orcamentoMinimo || 0);
        estadoFiltros.abrangencia = estadoSalvo.abrangencia || '';
        estadoFiltros.ordenacao = estadoSalvo.ordenacao || 'match_desc';
        paginasParaRestaurar = Math.min(MAX_PAGINAS_RESTAURADAS, Math.max(1, Number(estadoSalvo.paginasCarregadas || 1)));
        if (estadoSalvo.filtrosAbertos) alternarPainelFiltros(true);
        sincronizarControlesComEstadoFiltros();
        return;
    }

    if (q) {
        estadoFiltros.termo = q;
    }

    if (fonte) {
        estadoFiltros.fontes.add(fonte.toUpperCase());
    }
    sincronizarControlesComEstadoFiltros();
}

function alternarPainelFiltros(forcarAberto) {
    const painel = document.getElementById('searchFilterRail');
    const botao = document.getElementById('btnToggleFiltrosMobile');
    if (!painel || !botao) return;
    const aberto = painel.classList.toggle('aberto', forcarAberto);
    botao.setAttribute('aria-expanded', String(aberto));
}

function configurarEventos() {
    const inputBusca = document.getElementById('searchKeywordInput');

    // Busca por texto espera o usuário parar de digitar antes de consultar o servidor
    inputBusca?.addEventListener('input', () => {
        estadoFiltros.termo = inputBusca.value;
        atualizarBotaoLimparBusca();
        aplicarFiltrosERenderizar({ comAtraso: true });
    });

    document.getElementById('btnLimparBusca')?.addEventListener('click', () => {
        if (!inputBusca) return;
        inputBusca.value = '';
        estadoFiltros.termo = '';
        atualizarBotaoLimparBusca();
        aplicarFiltrosERenderizar();
        inputBusca.focus();
    });

    document.querySelectorAll('.filter-fonte-check').forEach((chk) => {
        chk.addEventListener('change', () => {
            if (chk.checked) {
                estadoFiltros.fontes.add(chk.value);
            } else {
                estadoFiltros.fontes.delete(chk.value);
            }
            aplicarFiltrosERenderizar();
        });
    });

    document.getElementById('filterPerfilBeneficiario')?.addEventListener('change', (e) => {
        estadoFiltros.perfilBeneficiario = e.target.value || '';
        aplicarFiltrosERenderizar();
    });

    document.getElementById('filterApenasFavoritos')?.addEventListener('change', (e) => {
        estadoFiltros.apenasFavoritos = e.target.checked;
        aplicarFiltrosERenderizar();
    });

    document.getElementById('filterMatchMinimo')?.addEventListener('change', (e) => {
        estadoFiltros.matchMinimo = Number(e.target.value || 0);
        aplicarFiltrosERenderizar();
    });

    document.getElementById('filterOrcamentoMinimo')?.addEventListener('change', (e) => {
        estadoFiltros.orcamentoMinimo = Number(e.target.value || 0);
        aplicarFiltrosERenderizar();
    });

    document.getElementById('filterAbrangencia')?.addEventListener('change', (e) => {
        estadoFiltros.abrangencia = e.target.value || '';
        aplicarFiltrosERenderizar();
    });

    document.getElementById('searchSortSelect')?.addEventListener('change', (e) => {
        estadoFiltros.ordenacao = e.target.value;
        aplicarFiltrosERenderizar();
    });

    document.getElementById('btnResetFilters')?.addEventListener('click', limparTodosOsFiltros);

    document.getElementById('btnToggleFiltrosMobile')?.addEventListener('click', () => alternarPainelFiltros());

    document.getElementById('btnCarregarMais')?.addEventListener('click', carregarMaisEditais);

    // Atalhos: "/" foca a busca; "Esc" limpa o campo de busca focado
    document.addEventListener('keydown', (e) => {
        const ativo = document.activeElement;
        if (e.key === '/' && ativo !== inputBusca && !['INPUT', 'TEXTAREA', 'SELECT'].includes(ativo?.tagName)) {
            e.preventDefault();
            inputBusca?.focus();
        } else if (e.key === 'Escape' && ativo === inputBusca && inputBusca.value) {
            inputBusca.value = '';
            estadoFiltros.termo = '';
            atualizarBotaoLimparBusca();
            aplicarFiltrosERenderizar();
        }
    });

    const dialogo = document.getElementById('dialogoRadarKanban');
    dialogo?.querySelectorAll('[data-fechar-dialogo]').forEach((btn) => {
        btn.addEventListener('click', () => dialogo.close());
    });
}

/* ------------------------------------------------------------------ */
/* Consulta paginada ao servidor                                       */
/* ------------------------------------------------------------------ */

function montarConsulta(pagina, signal) {
    const startupAtiva = obterStartupAtiva();
    return {
        pagina,
        porPagina: POR_PAGINA,
        busca: estadoFiltros.termo,
        fontes: Array.from(estadoFiltros.fontes),
        apenasFavoritos: estadoFiltros.apenasFavoritos,
        perfil: estadoFiltros.perfilBeneficiario,
        matchMinimo: estadoFiltros.matchMinimo,
        orcamentoMinimo: estadoFiltros.orcamentoMinimo,
        abrangencia: estadoFiltros.abrangencia,
        ordenacao: estadoFiltros.ordenacao,
        startupId: startupAtiva?.id || null,
        signal
    };
}

function guardarMeta(meta) {
    totalResultados = Number(meta.total || 0);
    ultimaPagina = Math.max(1, Number(meta.last_page || 1));
    paginaAtual = Number(meta.current_page || 1);
    if (meta.total_catalogo !== undefined) totalCatalogo = Number(meta.total_catalogo || 0);
    if (meta.contagens) {
        contagens.fontes = meta.contagens.fontes || {};
        contagens.favoritos = Number(meta.contagens.favoritos || 0);
    }
}

function ehCancelamento(err) {
    return err?.name === 'AbortError';
}

/**
 * Busca a primeira página com os filtros atuais (cancelando a consulta anterior).
 * Ao voltar do detalhe, recarrega as páginas que estavam abertas.
 */
async function carregarCatalogo({ paginas = 1 } = {}) {
    window.clearTimeout(temporizadorBusca);
    controladorRequisicao?.abort();
    const controlador = new AbortController();
    controladorRequisicao = controlador;

    renderizarCarregamento();
    try {
        const primeira = await buscarEditaisRadar(montarConsulta(1, controlador.signal));
        let itens = primeira.data;
        guardarMeta(primeira.meta);

        for (let pagina = 2; pagina <= Math.min(paginas, ultimaPagina); pagina += 1) {
            const proxima = await buscarEditaisRadar(montarConsulta(pagina, controlador.signal));
            itens = itens.concat(proxima.data);
            guardarMeta(proxima.meta);
        }

        if (controlador.signal.aborted) return false;
        controladorRequisicao = null;
        editaisCarregados = itens;
        atualizarContadoresFiltros();
        renderizarChipsAtivos();
        renderizarListaResultados();
        return true;
    } catch (err) {
        if (ehCancelamento(err)) return false;
        console.error('Erro ao carregar catálogo de editais:', err);
        renderizarErro();
        return false;
    } finally {
        if (controladorRequisicao === controlador) controladorRequisicao = null;
    }
}

async function carregarMaisEditais() {
    if (paginaAtual >= ultimaPagina || controladorRequisicao) return;

    const botao = document.getElementById('btnCarregarMais');
    const rotulo = botao?.querySelector('span');
    const textoOriginal = rotulo?.textContent || '';
    if (botao) {
        botao.disabled = true;
        botao.setAttribute('aria-busy', 'true');
        if (rotulo) rotulo.textContent = 'Carregando…';
    }

    const controlador = new AbortController();
    controladorRequisicao = controlador;
    let focarEm = null;
    try {
        const resposta = await buscarEditaisRadar(montarConsulta(paginaAtual + 1, controlador.signal));
        if (controlador.signal.aborted) return;
        controladorRequisicao = null;
        editaisCarregados = editaisCarregados.concat(resposta.data);
        guardarMeta(resposta.meta);
        renderizarChipsAtivos();
        renderizarListaResultados();
        focarEm = resposta.data[0] ? String(resposta.data[0].id) : null;
    } catch (err) {
        if (ehCancelamento(err)) return;
        console.error('Erro ao carregar mais editais:', err);
        exibirFeedback('Não foi possível carregar mais editais. Tente novamente.');
    } finally {
        if (controladorRequisicao === controlador) controladorRequisicao = null;
        if (botao) {
            botao.disabled = false;
            botao.removeAttribute('aria-busy');
            if (rotulo) rotulo.textContent = textoOriginal;
        }
    }

    // Leva o foco ao primeiro edital novo, para quem navega pelo teclado ou leitor de tela
    if (focarEm) {
        document.querySelector(`[data-edital-link="${CSS.escape(focarEm)}"]`)?.focus();
    }
}

async function carregarCatalogoInicial() {
    const restaurando = deveRestaurarEstado();
    const carregou = await carregarCatalogo({ paginas: paginasParaRestaurar });
    paginasParaRestaurar = 1;
    if (!carregou) return;

    if (restaurando) restaurarPosicaoRolagemSeNecessario();

    const editalUrlId = new URLSearchParams(window.location.search).get('edital_id');
    if (editalUrlId) {
        abrirEdital(editalUrlId);
    }
}

function deveRestaurarEstado() {
    try {
        const estado = JSON.parse(sessionStorage.getItem(CHAVE_ESTADO_RADAR) || 'null');
        return new URLSearchParams(window.location.search).get('restaurar') === '1' || Boolean(estado?.restaurar);
    } catch (_) {
        return false;
    }
}

function restaurarPosicaoRolagemSeNecessario() {
    let estadoSalvo = null;
    try {
        const bruto = sessionStorage.getItem(CHAVE_ESTADO_RADAR);
        if (bruto) estadoSalvo = JSON.parse(bruto);
    } catch (_) {}

    const params = new URLSearchParams(window.location.search);
    const deveRestaurar = (params.get('restaurar') === '1') || Boolean(estadoSalvo?.restaurar);
    if (!estadoSalvo || !deveRestaurar) return;

    estadoSalvo.restaurar = false;
    try {
        sessionStorage.setItem(CHAVE_ESTADO_RADAR, JSON.stringify(estadoSalvo));
    } catch (_) {}

    if (params.has('restaurar')) {
        params.delete('restaurar');
        const qs = params.toString();
        window.history.replaceState({}, document.title, `${window.location.pathname}${qs ? '?' + qs : ''}`);
    }

    requestAnimationFrame(() => {
        if (estadoSalvo.scrollWindowY > 0) {
            window.scrollTo({ top: estadoSalvo.scrollWindowY, behavior: 'instant' });
        }
        // Devolve o foco ao edital que foi aberto, para quem navega pelo teclado
        if (estadoSalvo.editalId) {
            const link = document.querySelector(`[data-edital-link="${CSS.escape(estadoSalvo.editalId)}"]`);
            link?.focus({ preventScroll: true });
        }
    });
}

/** Contadores dos chips: catálogo inteiro, vindos da página 1 da resposta paginada. */
function atualizarContadoresFiltros() {
    AGENCIAS.forEach((sigla) => {
        const el = document.getElementById(`countFonte${sigla}`);
        if (el) el.textContent = String(Number(contagens.fontes[sigla] || 0));
    });
    const elFav = document.getElementById('countFavoritosBusca');
    if (elFav) elFav.textContent = String(contagens.favoritos);
}

/**
 * Filtros e ordenação são aplicados no servidor: os chips mudam na hora e a
 * lista é buscada de novo a partir da página 1.
 */
function aplicarFiltrosERenderizar({ comAtraso = false } = {}) {
    renderizarChipsAtivos();
    window.clearTimeout(temporizadorBusca);
    if (comAtraso) {
        temporizadorBusca = window.setTimeout(() => carregarCatalogo(), ATRASO_BUSCA_MS);
        return;
    }
    carregarCatalogo();
}

/* ------------------------------------------------------------------ */
/* Resumo e filtros ativos                                             */
/* ------------------------------------------------------------------ */

function contarFiltrosAtivos() {
    return estadoFiltros.fontes.size
        + (estadoFiltros.apenasFavoritos ? 1 : 0)
        + (estadoFiltros.matchMinimo > 0 ? 1 : 0)
        + (estadoFiltros.orcamentoMinimo > 0 ? 1 : 0)
        + (estadoFiltros.abrangencia ? 1 : 0)
        + (estadoFiltros.perfilBeneficiario ? 1 : 0);
}

function renderizarChipsAtivos() {
    const counterEl = document.getElementById('searchResultsCounter');
    const chipsWrap = document.getElementById('activeFilterChips');

    // Totais da resposta paginada: resultado dos filtros e catálogo inteiro
    if (counterEl && !controladorRequisicao) {
        const total = totalCatalogo;
        const exibidos = totalResultados;
        counterEl.textContent = exibidos === total
            ? `${exibidos} ${exibidos === 1 ? 'edital disponível' : 'editais disponíveis'}`
            : `Mostrando ${exibidos} de ${total} editais`;
    }

    const contador = document.getElementById('contadorFiltrosAtivos');
    if (contador) {
        const qtd = contarFiltrosAtivos();
        contador.textContent = String(qtd);
        contador.hidden = qtd === 0;
    }

    if (!chipsWrap) return;
    chipsWrap.replaceChildren();

    const adicionarChip = (rotulo, onRemover) => {
        const botao = criarElemento('button', 'chip radar-chip-ativo');
        botao.type = 'button';
        botao.setAttribute('aria-label', `Remover filtro: ${rotulo}`);
        botao.append(criarElemento('span', null, rotulo), criarIcone('ph ph-x'));
        botao.addEventListener('click', () => {
            onRemover();
            aplicarFiltrosERenderizar();
            document.getElementById('searchKeywordInput')?.focus();
        });
        chipsWrap.appendChild(botao);
    };

    if (estadoFiltros.termo.trim()) {
        adicionarChip(`Busca: "${estadoFiltros.termo.trim()}"`, () => {
            estadoFiltros.termo = '';
            sincronizarControlesComEstadoFiltros();
        });
    }

    estadoFiltros.fontes.forEach((fonte) => {
        adicionarChip(fonte, () => {
            estadoFiltros.fontes.delete(fonte);
            sincronizarControlesComEstadoFiltros();
        });
    });

    if (estadoFiltros.apenasFavoritos) {
        adicionarChip('Somente favoritos', () => {
            estadoFiltros.apenasFavoritos = false;
            sincronizarControlesComEstadoFiltros();
        });
    }

    if (estadoFiltros.matchMinimo > 0) {
        adicionarChip(`Compatibilidade ${estadoFiltros.matchMinimo}%+`, () => {
            estadoFiltros.matchMinimo = 0;
            sincronizarControlesComEstadoFiltros();
        });
    }

    if (estadoFiltros.orcamentoMinimo > 0) {
        const valor = estadoFiltros.orcamentoMinimo >= 1000000
            ? `R$ ${(estadoFiltros.orcamentoMinimo / 1000000).toLocaleString('pt-BR')} milhão`
            : `R$ ${(estadoFiltros.orcamentoMinimo / 1000).toLocaleString('pt-BR')} mil`;
        adicionarChip(`Orçamento a partir de ${valor}`, () => {
            estadoFiltros.orcamentoMinimo = 0;
            sincronizarControlesComEstadoFiltros();
        });
    }

    if (estadoFiltros.abrangencia) {
        adicionarChip(NOMES_ABRANGENCIA[estadoFiltros.abrangencia] || estadoFiltros.abrangencia, () => {
            estadoFiltros.abrangencia = '';
            sincronizarControlesComEstadoFiltros();
        });
    }

    if (estadoFiltros.perfilBeneficiario) {
        adicionarChip(NOMES_PERFIL[estadoFiltros.perfilBeneficiario] || estadoFiltros.perfilBeneficiario, () => {
            estadoFiltros.perfilBeneficiario = '';
            sincronizarControlesComEstadoFiltros();
        });
    }
}

/* ------------------------------------------------------------------ */
/* Lista de resultados                                                 */
/* ------------------------------------------------------------------ */

function classeSeloPrazo(classeBadge) {
    if (classeBadge === 'badge-encerrado') return 'selo selo-erro';
    if (classeBadge === 'badge-urgente') return 'selo selo-aviso';
    return 'selo selo-sucesso';
}

function classeSeloMatch(valor) {
    if (valor >= 75) return 'selo selo-sucesso';
    if (valor >= 50) return 'selo selo-primario';
    return 'selo';
}

function criarDado(rotulo, valor) {
    const bloco = criarElemento('div', 'radar-card-dado');
    bloco.append(criarElemento('dt', null, rotulo), criarElemento('dd', null, valor));
    return bloco;
}

function criarCardEdital(edital) {
    const card = criarElemento('article', 'cartao radar-card');
    const id = String(edital.id);
    const org = edital.org || 'FINEP';
    const matchVal = Number(edital.match || 0);
    const dias = calcularDiasRestantes(edital.deadline);
    const prazo = resolverBadgePrazo(edital.status, edital.statusClass, dias);
    const resumo = edital.resumo || edital.objetivo || 'Consulte os detalhes completos do edital para verificar critérios e cronograma.';
    const href = `detalhe-edital.html?id=${encodeURIComponent(id)}`;

    // Topo: selos + favorito
    const topo = criarElemento('div', 'radar-card-topo');
    const selos = criarElemento('div', 'radar-card-selos');
    selos.append(
        criarElemento('span', 'selo selo-primario', org),
        criarElemento('span', classeSeloPrazo(prazo.classe), prazo.texto),
        criarElemento('span', classeSeloMatch(matchVal), `${matchVal}% compatível`)
    );

    const btnFav = criarElemento('button', 'btn btn-fantasma btn-icone radar-card-favorito');
    btnFav.type = 'button';
    btnFav.setAttribute('aria-pressed', String(Boolean(edital.favorite)));
    btnFav.setAttribute('aria-label', edital.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos');
    btnFav.title = btnFav.getAttribute('aria-label');
    btnFav.append(criarIcone(edital.favorite ? 'ph-fill ph-star' : 'ph ph-star'));
    btnFav.dataset.favoritoId = id;
    btnFav.addEventListener('click', () => alternarFavoritoNaBusca(id));
    topo.append(selos, btnFav);

    // Título (link de verdade: abre em nova aba com Ctrl/clique do meio)
    const titulo = criarElemento('h2', 'radar-card-titulo');
    const link = criarElemento('a', 'radar-card-link', edital.name || 'Edital sem título');
    link.href = href;
    link.dataset.editalLink = id;
    link.addEventListener('click', () => prepararAberturaEdital(id));
    titulo.appendChild(link);

    const paragrafo = criarElemento('p', 'radar-card-resumo', resumo);

    const dados = criarElemento('dl', 'radar-card-dados');
    dados.append(
        criarDado('Orçamento', edital.budget || 'A definir'),
        criarDado('Submissão', edital.deadline || 'Sem data'),
        criarDado('Público-alvo', edital.target || '—'),
        criarDado('Abrangência', edital.region || 'Nacional')
    );

    const acoes = criarElemento('div', 'radar-card-acoes');
    const btnDetalhes = criarElemento('a', 'btn btn-sm');
    btnDetalhes.href = href;
    btnDetalhes.append(criarIcone('ph ph-file-text'), criarElemento('span', null, 'Ver detalhes'));
    btnDetalhes.setAttribute('aria-label', `Ver detalhes de ${edital.name || 'edital'}`);
    btnDetalhes.addEventListener('click', () => prepararAberturaEdital(id));

    const btnKanban = criarElemento('button', 'btn btn-primario btn-sm');
    btnKanban.type = 'button';
    btnKanban.append(criarIcone('ph ph-kanban'), criarElemento('span', null, 'Enviar para o Kanban'));
    btnKanban.addEventListener('click', (e) => enviarParaKanbanComFeedback(id, e.currentTarget));

    acoes.append(btnDetalhes, btnKanban);
    card.append(topo, titulo, paragrafo, dados, acoes);
    return card;
}

function renderizarListaResultados() {
    const container = document.getElementById('searchResultsList');
    if (!container) return;
    container.removeAttribute('aria-busy');

    if (editaisCarregados.length === 0) {
        const vazio = criarElemento('div', 'estado');
        const icone = criarElemento('div', 'estado-icone');
        icone.append(criarIcone('ph ph-magnifying-glass'));
        const botao = criarElemento('button', 'btn');
        botao.type = 'button';
        botao.append(criarIcone('ph ph-arrow-counter-clockwise'), criarElemento('span', null, 'Limpar busca e filtros'));
        botao.addEventListener('click', limparTodosOsFiltros);
        const acoes = criarElemento('div', 'estado-acoes');
        acoes.append(botao);
        vazio.append(
            icone,
            criarElemento('p', 'estado-titulo', 'Nenhum edital corresponde a esses filtros'),
            criarElemento('p', 'estado-texto', 'Amplie a faixa de orçamento, reduza a compatibilidade mínima ou remova termos da busca.'),
            acoes
        );
        container.replaceChildren(vazio);
        atualizarPaginacao();
        return;
    }

    const fragmento = document.createDocumentFragment();
    editaisCarregados.forEach((edital) => fragmento.appendChild(criarCardEdital(edital)));
    container.replaceChildren(fragmento);
    atualizarPaginacao();
}

/** "Exibindo X de Y" e botão "Carregar mais" abaixo da lista. */
function atualizarPaginacao() {
    const bloco = document.getElementById('radarPaginacao');
    const status = document.getElementById('radarPaginacaoStatus');
    const botao = document.getElementById('btnCarregarMais');
    if (!bloco) return;

    const exibidos = editaisCarregados.length;
    bloco.hidden = exibidos === 0;
    if (status) {
        status.textContent = `Exibindo ${exibidos} de ${totalResultados} ${totalResultados === 1 ? 'edital' : 'editais'}`;
    }
    if (botao) botao.hidden = paginaAtual >= ultimaPagina;
}

/* ------------------------------------------------------------------ */
/* Ações                                                               */
/* ------------------------------------------------------------------ */

function prepararAberturaEdital(id) {
    // Resumo do card para o detalhe pintar o topo na hora; o restante vem de GET /editais/{id}
    const edital = editaisCarregados.find((e) => String(e.id) === String(id));
    if (edital) {
        try {
            sessionStorage.setItem(CHAVE_CACHE_EDITAL, JSON.stringify(edital));
        } catch (_) {}
    }
    salvarEstadoRadarParaRetorno(id);
}

function abrirEdital(id) {
    prepararAberturaEdital(id);
    window.location.href = `detalhe-edital.html?id=${encodeURIComponent(id)}`;
}

// Usado pela central de notificações para abrir um edital a partir do alerta
window.selectEdital = abrirEdital;

function definirFavoritoLocal(edital, favorito) {
    if (Boolean(edital.favorite) === favorito) return;
    edital.favorite = favorito;
    contagens.favoritos = Math.max(0, contagens.favoritos + (favorito ? 1 : -1));
}

function rerenderizarMantendoFoco(id) {
    const rolagem = window.scrollY;
    atualizarContadoresFiltros();
    renderizarListaResultados();
    window.scrollTo({ top: rolagem, behavior: 'instant' });
    document.querySelector(`[data-favorito-id="${CSS.escape(String(id))}"]`)?.focus({ preventScroll: true });
}

async function alternarFavoritoNaBusca(id) {
    const edital = editaisCarregados.find((e) => String(e.id) === String(id));
    if (!edital) return;

    const estadoAnterior = Boolean(edital.favorite);
    definirFavoritoLocal(edital, !estadoAnterior);
    rerenderizarMantendoFoco(id);

    try {
        const startupAtiva = obterStartupAtiva();
        const json = await alternarFavoritoEdital(id, startupAtiva?.id || null);
        definirFavoritoLocal(edital, Boolean(json.favorito));

        // Em "Somente favoritos", desfavoritar tira o edital do resultado: recarrega as páginas abertas
        if (estadoFiltros.apenasFavoritos && !edital.favorite) {
            const rolagem = window.scrollY;
            const carregou = await carregarCatalogo({ paginas: Math.max(1, paginaAtual) });
            if (carregou) window.scrollTo({ top: rolagem, behavior: 'instant' });
            return;
        }
        rerenderizarMantendoFoco(id);
    } catch (err) {
        console.error('Erro ao atualizar favorito:', err);
        definirFavoritoLocal(edital, estadoAnterior);
        rerenderizarMantendoFoco(id);
        exibirFeedback('Não foi possível salvar o favorito. Tente novamente.');
    }
}

async function enviarParaKanbanComFeedback(editalId, botao) {
    const usuarioLogado = obterUsuarioLogado();
    if (usuarioLogado?.perfil_acesso === 'admin_global') {
        exibirFeedback('Como Administrador Global, você pode consultar o catálogo, mas o envio para o Kanban é exclusivo das contas de consultoria.', 'aviso');
        return;
    }

    const rotulo = botao?.querySelector('span');
    const textoOriginal = rotulo ? rotulo.textContent : '';
    if (botao) {
        botao.disabled = true;
        botao.setAttribute('aria-busy', 'true');
        if (rotulo) rotulo.textContent = 'Enviando…';
    }

    const startupAtiva = obterStartupAtiva();
    const nomeStartup = startupAtiva ? startupAtiva.nome : 'Startup assessorada';
    const edital = editaisCarregados.find((e) => String(e.id) === String(editalId));

    try {
        await enviarEditalParaKanban(editalId, nomeStartup);
        const mensagem = document.getElementById('mensagemRadarKanban');
        if (mensagem) {
            mensagem.textContent = `O edital "${edital?.name || 'selecionado'}" foi vinculado à ${nomeStartup} e adicionado na coluna Backlog do Kanban.`;
        }
        document.getElementById('dialogoRadarKanban')?.showModal();
    } catch (err) {
        console.error(err);
        exibirFeedback(err.message || 'Falha ao enviar o edital para o Kanban.');
    } finally {
        if (botao) {
            botao.disabled = false;
            botao.removeAttribute('aria-busy');
            if (rotulo) rotulo.textContent = textoOriginal;
        }
    }
}

function limparTodosOsFiltros() {
    estadoFiltros.termo = '';
    estadoFiltros.fontes.clear();
    estadoFiltros.apenasFavoritos = false;
    estadoFiltros.perfilBeneficiario = '';
    estadoFiltros.matchMinimo = 0;
    estadoFiltros.orcamentoMinimo = 0;
    estadoFiltros.abrangencia = '';
    sincronizarControlesComEstadoFiltros();
    aplicarFiltrosERenderizar();
}

/* ------------------------------------------------------------------ */
/* Estados de carregamento e erro                                      */
/* ------------------------------------------------------------------ */

function renderizarCarregamento() {
    const container = document.getElementById('searchResultsList');
    if (!container) return;
    container.setAttribute('aria-busy', 'true');
    const itens = Array.from({ length: 3 }, () => {
        const card = criarElemento('div', 'cartao radar-card');
        card.setAttribute('aria-hidden', 'true');
        card.append(
            criarElemento('div', 'esqueleto esqueleto-linha radar-esqueleto-selos'),
            criarElemento('div', 'esqueleto esqueleto-titulo'),
            criarElemento('div', 'esqueleto esqueleto-linha'),
            criarElemento('div', 'esqueleto esqueleto-linha radar-esqueleto-curta')
        );
        return card;
    });
    container.replaceChildren(...itens);
    const paginacao = document.getElementById('radarPaginacao');
    if (paginacao) paginacao.hidden = true;
    const contador = document.getElementById('searchResultsCounter');
    if (contador) contador.textContent = 'Carregando editais…';
}

function renderizarErro() {
    const container = document.getElementById('searchResultsList');
    if (!container) return;
    container.removeAttribute('aria-busy');
    const erro = criarElemento('div', 'estado estado-erro');
    const icone = criarElemento('div', 'estado-icone');
    icone.append(criarIcone('ph ph-cloud-slash'));
    const botao = criarElemento('button', 'btn');
    botao.type = 'button';
    botao.append(criarIcone('ph ph-arrow-clockwise'), criarElemento('span', null, 'Tentar novamente'));
    botao.addEventListener('click', () => carregarCatalogo());
    const acoes = criarElemento('div', 'estado-acoes');
    acoes.append(botao);
    erro.append(
        icone,
        criarElemento('p', 'estado-titulo', 'Não foi possível consultar os editais'),
        criarElemento('p', 'estado-texto', 'Verifique sua conexão e tente novamente.'),
        acoes
    );
    container.replaceChildren(erro);
    const paginacao = document.getElementById('radarPaginacao');
    if (paginacao) paginacao.hidden = true;
    const contador = document.getElementById('searchResultsCounter');
    if (contador) contador.textContent = 'Catálogo indisponível';
}
