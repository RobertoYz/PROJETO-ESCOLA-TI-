import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261202';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261202';
import { inicializarTema } from '../componentes/tema.js?v=20261202';
import { obterStartupAtiva, usuarioEstaAutenticado, obterUsuarioLogado } from '../servicos/servicoAutenticacao.js?v=20261202';
import {
    listarEditais,
    alternarFavoritoEdital,
    enviarEditalParaKanban,
    normalizarTextoBusca,
    extrairValorOrcamento,
    extrairTimestampPrazo,
    calcularDiasRestantes,
    editalCorrespondeATermo,
    resolverBadgePrazo
} from '../servicos/servicoEditais.js?v=20261202';

if (!usuarioEstaAutenticado()) {
    window.location.replace('login.html');
}

let catalogoEditais = [];
let resultadosFiltrados = [];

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
    carregarCatalogo();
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

    inputBusca?.addEventListener('input', () => {
        estadoFiltros.termo = inputBusca.value;
        atualizarBotaoLimparBusca();
        aplicarFiltrosERenderizar();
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

async function carregarCatalogo() {
    renderizarCarregamento();
    try {
        const startupAtiva = obterStartupAtiva();
        catalogoEditais = await listarEditais({
            startupId: startupAtiva?.id || null
        });

        atualizarContadoresFiltros();
        aplicarFiltrosERenderizar();
        restaurarPosicaoRolagemSeNecessario();

        const editalUrlId = new URLSearchParams(window.location.search).get('edital_id');
        if (editalUrlId) {
            abrirEdital(editalUrlId);
        }
    } catch (err) {
        console.error('Erro ao carregar catálogo de editais:', err);
        renderizarErro();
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

function atualizarContadoresFiltros() {
    const porFonte = Object.fromEntries(AGENCIAS.map((sigla) => [sigla, 0]));
    let totalFav = 0;

    catalogoEditais.forEach((ed) => {
        const org = String(ed.org || '').toUpperCase();
        // Mesma ordem de verificação da versão anterior (FAPESC antes de FAPESP etc.)
        const sigla = AGENCIAS.find((s) => org.includes(s));
        if (sigla) porFonte[sigla] += 1;
        if (ed.favorite) totalFav += 1;
    });

    AGENCIAS.forEach((sigla) => {
        const el = document.getElementById(`countFonte${sigla}`);
        if (el) el.textContent = String(porFonte[sigla]);
    });
    const elFav = document.getElementById('countFavoritosBusca');
    if (elFav) elFav.textContent = String(totalFav);
}

function aplicarFiltrosERenderizar() {
    const termoNorm = normalizarTextoBusca(estadoFiltros.termo);

    resultadosFiltrados = catalogoEditais.filter((edital) => {
        if (!editalCorrespondeATermo(edital, termoNorm)) return false;

        if (estadoFiltros.fontes.size > 0) {
            const orgUpper = String(edital.org || '').toUpperCase();
            const bateFonte = Array.from(estadoFiltros.fontes).some((f) => orgUpper.includes(f));
            if (!bateFonte) return false;
        }

        if (estadoFiltros.apenasFavoritos && !edital.favorite) return false;

        if (estadoFiltros.matchMinimo > 0 && Number(edital.match || 0) < estadoFiltros.matchMinimo) {
            return false;
        }

        if (estadoFiltros.orcamentoMinimo > 0 && extrairValorOrcamento(edital.budget) < estadoFiltros.orcamentoMinimo) {
            return false;
        }

        if (estadoFiltros.abrangencia) {
            const regiaoNorm = normalizarTextoBusca(edital.region || '');
            const orgUpper = String(edital.org || '').toUpperCase();
            if (estadoFiltros.abrangencia === 'mg') {
                const ehMg = regiaoNorm === 'mg' || regiaoNorm.includes('minas gerais') || orgUpper.includes('FAPEMIG');
                if (!ehMg) return false;
            } else if (estadoFiltros.abrangencia === 'mt') {
                const ehMt = regiaoNorm === 'mt' || regiaoNorm.includes('mato grosso') || orgUpper.includes('FAPEMAT');
                if (!ehMt) return false;
            } else if (estadoFiltros.abrangencia === 'go') {
                const ehGo = regiaoNorm === 'go' || regiaoNorm.includes('goias') || regiaoNorm.includes('goiás') || orgUpper.includes('FAPEG');
                if (!ehGo) return false;
            } else if (estadoFiltros.abrangencia === 'df') {
                const ehDf = regiaoNorm === 'df' || regiaoNorm.includes('distrito federal') || regiaoNorm.includes('brasilia') || regiaoNorm.includes('brasília') || orgUpper.includes('FAPDF');
                if (!ehDf) return false;
            } else if (estadoFiltros.abrangencia === 'centro-oeste') {
                const ehCentroOeste = ['go', 'df', 'mt', 'ms'].includes(regiaoNorm)
                    || regiaoNorm.includes('goias') || regiaoNorm.includes('goiás')
                    || regiaoNorm.includes('distrito federal') || regiaoNorm.includes('brasilia') || regiaoNorm.includes('brasília')
                    || regiaoNorm.includes('mato grosso') || regiaoNorm.includes('centro-oeste')
                    || orgUpper.includes('FAPEG') || orgUpper.includes('FAPDF') || orgUpper.includes('FAPEMAT');
                if (!ehCentroOeste) return false;
            } else if (estadoFiltros.abrangencia === 'estadual') {
                const ehEstadual = regiaoNorm.includes('estadual')
                    || ['mg', 'sp', 'sc', 'rj', 'rs', 'mt', 'go', 'df'].includes(regiaoNorm)
                    || orgUpper.includes('FAPEMIG')
                    || orgUpper.includes('FAPESC')
                    || orgUpper.includes('FAPESP')
                    || orgUpper.includes('FAPERJ')
                    || orgUpper.includes('FAPERGS')
                    || orgUpper.includes('FAPEMAT')
                    || orgUpper.includes('FAPEG')
                    || orgUpper.includes('FAPDF');
                if (!ehEstadual) return false;
            } else if (!regiaoNorm.includes(estadoFiltros.abrangencia)) {
                return false;
            }
        }

        if (estadoFiltros.perfilBeneficiario) {
            const ctx = `${edital.name || ''} ${edital.target || ''} ${edital.objetivo || ''}`.toLowerCase();
            const perfil = estadoFiltros.perfilBeneficiario;

            if (perfil === 'empresa_sozinha') {
                const exigeIctObrig = (ctx.includes('obrigatoriamente') || ctx.includes('apenas')) && (ctx.includes('ict') || ctx.includes('pesquisador'));
                const temEmpresa = ctx.includes('empresa') || ctx.includes('startup') || ctx.includes('sociedade') || ctx.includes('pdi');
                if (exigeIctObrig || !temEmpresa) return false;
            } else if (perfil === 'pesquisador_empresa') {
                const ehContratacaoPesquisador = ctx.includes('inova talentos') 
                    || ctx.includes('pesquisador na empresa') 
                    || ctx.includes('fixação de doutor')
                    || ctx.includes('rhae')
                    || (ctx.includes('bolsa') && ctx.includes('empresa'))
                    || ctx.includes('atracao') || ctx.includes('atração');
                if (!ehContratacaoPesquisador) return false;
            } else if (perfil === 'apenas_pesquisador') {
                const ehApenasPesquisador = ctx.includes('pesquisador visitante')
                    || ctx.includes('bolsa nota 10')
                    || ctx.includes('recém-doutor')
                    || ctx.includes('recém doutor')
                    || ctx.includes('apenas ict')
                    || ctx.includes('somente pesquisador')
                    || (ctx.includes('pesquisador') && !ctx.includes('empresa') && !ctx.includes('startup'));
                if (!ehApenasPesquisador) return false;
            } else if (perfil === 'consorcio') {
                const ehConsorcio = ctx.includes('consórcio') 
                    || ctx.includes('consorcio') 
                    || ctx.includes('cooperação internacional')
                    || ctx.includes('eureka')
                    || ctx.includes('chamada bilateral')
                    || ctx.includes('parceria obrigatória');
                if (!ehConsorcio) return false;
            }
        }

        return true;
    });

    resultadosFiltrados.sort((a, b) => {
        if (estadoFiltros.ordenacao === 'prazo_asc') {
            const ta = extrairTimestampPrazo(a.deadline) ?? Number.MAX_SAFE_INTEGER;
            const tb = extrairTimestampPrazo(b.deadline) ?? Number.MAX_SAFE_INTEGER;
            return ta - tb;
        }
        if (estadoFiltros.ordenacao === 'orcamento_desc') {
            return extrairValorOrcamento(b.budget) - extrairValorOrcamento(a.budget);
        }
        if (estadoFiltros.ordenacao === 'titulo_asc') {
            return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
        }
        return Number(b.match || 0) - Number(a.match || 0);
    });

    renderizarChipsAtivos();
    renderizarListaResultados();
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

    if (counterEl) {
        const total = catalogoEditais.length;
        const exibidos = resultadosFiltrados.length;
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
    const resumo = edital.objetivo || 'Consulte os detalhes completos do edital para verificar critérios e cronograma.';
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

    if (resultadosFiltrados.length === 0) {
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
        return;
    }

    const fragmento = document.createDocumentFragment();
    resultadosFiltrados.forEach((edital) => fragmento.appendChild(criarCardEdital(edital)));
    container.replaceChildren(fragmento);
}

/* ------------------------------------------------------------------ */
/* Ações                                                               */
/* ------------------------------------------------------------------ */

function prepararAberturaEdital(id) {
    const edital = catalogoEditais.find((e) => String(e.id) === String(id));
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

async function alternarFavoritoNaBusca(id) {
    const edital = catalogoEditais.find((e) => String(e.id) === String(id));
    if (!edital) return;

    const estadoAnterior = Boolean(edital.favorite);
    const rolagem = window.scrollY;
    edital.favorite = !estadoAnterior;
    atualizarContadoresFiltros();
    aplicarFiltrosERenderizar();
    window.scrollTo({ top: rolagem, behavior: 'instant' });

    try {
        const startupAtiva = obterStartupAtiva();
        const json = await alternarFavoritoEdital(id, startupAtiva?.id || null);
        if (Boolean(json.favorito) !== edital.favorite) {
            edital.favorite = Boolean(json.favorito);
            atualizarContadoresFiltros();
            aplicarFiltrosERenderizar();
        }
    } catch (err) {
        console.error('Erro ao atualizar favorito:', err);
        edital.favorite = estadoAnterior;
        atualizarContadoresFiltros();
        aplicarFiltrosERenderizar();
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
    const edital = catalogoEditais.find((e) => String(e.id) === String(editalId));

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
    const contador = document.getElementById('searchResultsCounter');
    if (contador) contador.textContent = 'Carregando catálogo…';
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
    botao.addEventListener('click', carregarCatalogo);
    const acoes = criarElemento('div', 'estado-acoes');
    acoes.append(botao);
    erro.append(
        icone,
        criarElemento('p', 'estado-titulo', 'Não foi possível consultar os editais'),
        criarElemento('p', 'estado-texto', 'Verifique sua conexão e tente novamente.'),
        acoes
    );
    container.replaceChildren(erro);
    const contador = document.getElementById('searchResultsCounter');
    if (contador) contador.textContent = 'Catálogo indisponível';
}
