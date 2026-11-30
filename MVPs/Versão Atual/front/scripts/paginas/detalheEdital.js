import {
    exigirStartupAtiva,
    obterStartupAtiva,
    obterUsuarioLogado
} from '../servicos/servicoAutenticacao.js?v=20261216';
import {
    obterEdital,
    alternarFavoritoEdital,
    enviarEditalParaKanban,
    calcularDiasRestantes,
    resolverBadgePrazo,
    configurarBotaoUrlOficial
} from '../servicos/servicoEditais.js?v=20261216';
import { inicializarTema } from '../componentes/tema.js?v=20261216';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261216';
import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261216';

inicializarTema();

await exigirStartupAtiva({ permitirAdminGlobal: true });

const CHAVE_ESTADO_RADAR = 'radar_editais_estado_retorno_v1';
const CHAVE_CACHE_EDITAL = 'radar_edital_aberto_cache_v1';

inicializarSidebarGlobal('busca');
inicializarSeletorGlobal('container-seletor-global', {
    onTrocarStartup: () => {
        carregarEdital();
    }
});

const paramsUrl = new URLSearchParams(window.location.search);
const editalIdParam = paramsUrl.get('id') || paramsUrl.get('edital_id');

let editalAtual = null;

const EDITAL_FALLBACK_OFFLINE = {
    id: editalIdParam || '1',
    org: 'FINEP',
    name: 'Subvenção Econômica à Inovação — Tecnologias Digitais e Inteligência Artificial',
    status: 'Aberto',
    match: 92,
    budget: 'R$ 1.500.000,00',
    deadline: '30/12/2026',
    openDate: '01/11/2026',
    closeDate: '30/12/2026',
    resultDate: '15/02/2027',
    target: 'Startups, ME e EPP de base tecnológica',
    region: 'Nacional',
    nicho: 'Inteligência Artificial, SaaS B2B e Automação',
    faturamento: 'Até R$ 16 milhões/ano',
    trl: 'TRL 4 a TRL 7',
    favorite: false,
    url: 'https://www.finep.gov.br',
    objetivo: 'Apoiar projetos de pesquisa, desenvolvimento e inovação (PD&I) com foco em soluções de inteligência artificial aplicada, automação de processos e plataformas digitais escaláveis desenvolvidas por empresas brasileiras. Os recursos de subvenção econômica não reembolsável cobrem despesas de equipe técnica, serviços especializados, infraestrutura em nuvem e validação comercial do produto.',
    documentos: [
        { titulo: 'Contrato Social ou Estatuto atualizado e consolidado', link: '#' },
        { titulo: 'Certidões Negativas de Débitos Federais, Estaduais, Municipais e FGTS', link: '#' },
        { titulo: 'Plano de Trabalho Técnico e Cronograma Físico-Financeiro', link: '#' },
        { titulo: 'Demonstrações Contábeis do último exercício fiscal', link: '#' }
    ],
    diagnosis: [
        { type: 'ok', text: 'Porte empresarial e CNAE compatíveis com as exigências da chamada.' },
        { type: 'ok', text: 'Nível de maturidade tecnológica (TRL) dentro da faixa elegível.' },
        { type: 'info', text: 'Exige contrapartida financeira ou econômica mínima de 10% do valor solicitado.' }
    ]
};

const feedbackEl = document.getElementById('feedbackDetalheEdital');

function exibirFeedback(mensagem, tipo = 'sucesso') {
    if (!feedbackEl) return;
    feedbackEl.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : (tipo === 'aviso' ? 'alerta-aviso' : 'alerta-sucesso')}`;
    feedbackEl.replaceChildren();
    const icone = document.createElement('i');
    icone.className = tipo === 'erro'
        ? 'ph-fill ph-warning-circle'
        : (tipo === 'aviso' ? 'ph-fill ph-warning' : 'ph-fill ph-check-circle');
    icone.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.textContent = mensagem;
    feedbackEl.append(icone, span);
    feedbackEl.hidden = false;
}

function formatarParagrafosResumo(texto) {
    if (!texto) {
        return ['Sem descrição detalhada disponível para este edital.'];
    }

    let t = String(texto);
    t = t.replace(/^RESUMO EXTRA[ÍI]DO DO PDF OFICIAL:\s*/i, '');
    t = t.replace(/---\s*OBJETIVOS\s*---\s*/gi, '');
    t = t.replace(/ESPEC[ÍI]FICOS/gi, '');
    t = t.replace(/P[áa]g\.\s*\d+\s*de\s*\d+[^.]*?\./gi, '');
    t = t.replace(/Documento assinado digitalmente[^.]*?\./gi, '');
    t = t.replace(/Para confer[êe]ncia,?\s*acesse o site[^.]*?\./gi, '');
    t = t.replace(/https?:\/\/[^\s]+/gi, '');
    t = t.replace(/e informe o processo[^.]*?\./gi, '');
    t = t.replace(/portal\.sgpe\.sea\.sc\.gov\.br[^\s]*/gi, '');
    t = t.replace(/c[óo]digo\s+[A-Z0-9]{5,}/gi, '');
    t = t.replace(/\b\d{3}\s+2\.1\./gi, '2.1.');
    t = t.replace(/\s+/g, ' ').trim();

    const sentencas = t.split(/(?<=[.!?])\s+(?=[A-Z0-9])/);
    const paragrafos = [];
    let blocoAtual = '';

    sentencas.forEach((s) => {
        const limpa = s.trim();
        if (!limpa || limpa.length < 4) return;
        if (/^\d+\.?$/.test(limpa)) return;

        if (blocoAtual.length + limpa.length > 260) {
            paragrafos.push(blocoAtual.trim());
            blocoAtual = limpa;
        } else {
            blocoAtual += (blocoAtual ? ' ' : '') + limpa;
        }
    });

    if (blocoAtual) {
        paragrafos.push(blocoAtual.trim());
    }

    return paragrafos.length > 0 ? paragrafos : [t];
}

function atualizarBotaoFavorito(edital) {
    const btn = document.getElementById('btnFavoritarEdital');
    const txt = document.getElementById('textoBtnFavoritarEdital');
    const icone = btn?.querySelector('i');
    if (!btn || !edital) return;

    const fav = Boolean(edital.favorite);
    btn.setAttribute('aria-pressed', String(fav));
    btn.classList.toggle('btn-secundario', fav);
    if (txt) txt.textContent = fav ? 'Favoritado' : 'Favoritar';
    if (icone) icone.className = fav ? 'ph-fill ph-star' : 'ph ph-star';
}

function renderizarDocumentos(documentos) {
    const lista = document.getElementById('detEditalDocs');
    if (!lista) return;
    lista.replaceChildren();

    if (!Array.isArray(documentos) || documentos.length === 0) {
        const li = document.createElement('li');
        li.className = 'item-documento-edital texto-apoio';
        li.textContent = 'Nenhum documento específico listado no resumo.';
        lista.appendChild(li);
        return;
    }

    documentos.forEach((doc) => {
        const li = document.createElement('li');
        li.className = 'item-documento-edital';

        const tituloWrap = document.createElement('span');
        tituloWrap.className = 'item-documento-titulo';
        const icone = document.createElement('i');
        icone.className = 'ph-fill ph-check-circle';
        icone.setAttribute('aria-hidden', 'true');
        const texto = document.createElement('span');
        texto.textContent = doc.titulo || 'Documento exigido';
        tituloWrap.append(icone, texto);
        li.appendChild(tituloWrap);

        // Só links http(s): o dado vem da raspagem de sites externos (auditoria C1)
        if (/^https?:\/\//i.test(doc.link || '')) {
            const link = document.createElement('a');
            link.href = doc.link;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.className = 'btn btn-sm';
            link.innerHTML = '<span>Ver anexo</span><i class="ph ph-arrow-square-out" aria-hidden="true"></i>';
            li.appendChild(link);
        }

        lista.appendChild(li);
    });
}

function renderizarDiagnostico(diagnosisList) {
    const lista = document.getElementById('detEditalDiag');
    if (!lista) return;
    lista.replaceChildren();

    const itens = Array.isArray(diagnosisList) && diagnosisList.length > 0
        ? diagnosisList
        : [{ type: 'info', text: 'Análise detalhada disponível na página oficial da chamada.' }];

    itens.forEach((item) => {
        const tipo = item.type || 'info';
        const li = document.createElement('li');
        li.className = `item-diagnostico-edital ${tipo}`;

        const icone = document.createElement('i');
        if (tipo === 'ok' || tipo === 'success') icone.className = 'ph-fill ph-check-circle';
        else if (tipo === 'warn' || tipo === 'warning') icone.className = 'ph-fill ph-warning';
        else if (tipo === 'danger' || tipo === 'error') icone.className = 'ph-fill ph-x-circle';
        else icone.className = 'ph-fill ph-info';
        icone.setAttribute('aria-hidden', 'true');

        const span = document.createElement('span');
        span.textContent = item.text || '';
        li.append(icone, span);
        lista.appendChild(li);
    });
}

function renderizarEditalNaPagina(edital) {
    if (!edital) return;
    editalAtual = edital;

    document.title = `${edital.name || 'Detalhes do Edital'} — Anjo Nexus`;

    const setTexto = (id, valor) => {
        const el = document.getElementById(id);
        if (el) el.textContent = valor || '--';
    };

    setTexto('detEditalOrg', edital.org || 'FINEP');
    setTexto('detEditalNome', edital.name || 'Edital de Fomento');
    setTexto('detEditalOrcamento', edital.budget || 'A definir');
    setTexto('detEditalTarget', edital.target || '--');
    setTexto('detEditalRegion', edital.region || 'Nacional');
    setTexto('detEditalNicho', edital.nicho || '--');
    setTexto('detEditalFaturamento', edital.faturamento || '--');
    setTexto('detEditalTrl', edital.trl || '--');
    setTexto('detEditalOpen', edital.openDate || '--');

    const closeStr = String(edital.closeDate || edital.deadline || '').trim();
    if (closeStr.includes('1970') || closeStr.includes('0000') || !closeStr || closeStr === '--') {
        setTexto('detEditalClose', 'Fluxo contínuo');
    } else {
        setTexto('detEditalClose', closeStr);
    }
    setTexto('detEditalResult', edital.resultDate || '--');

    const dias = calcularDiasRestantes(edital.deadline);
    const prazoBadge = resolverBadgePrazo(edital.status, edital.statusClass, dias);
    const statusBadgeEl = document.getElementById('detEditalStatusBadge');
    if (statusBadgeEl) {
        statusBadgeEl.textContent = prazoBadge.texto;
        if (prazoBadge.classe === 'badge-encerrado') statusBadgeEl.className = 'selo selo-erro';
        else if (prazoBadge.classe === 'badge-urgente') statusBadgeEl.className = 'selo selo-aviso';
        else statusBadgeEl.className = 'selo selo-sucesso';
    }

    const matchVal = Number(edital.match || 0);
    const matchBadgeEl = document.getElementById('detEditalMatchBadge');
    if (matchBadgeEl) {
        matchBadgeEl.textContent = `${matchVal}% compatível`;
        matchBadgeEl.className = matchVal >= 75
            ? 'selo selo-sucesso'
            : (matchVal >= 50 ? 'selo selo-aviso' : 'selo selo-erro');
    }

    setTexto('detEditalMatchVal', `${matchVal}%`);
    const matchBar = document.getElementById('detEditalMatchBar');
    if (matchBar) {
        matchBar.style.width = `${matchVal}%`;
        matchBar.className = `edital-match-preenchimento ${matchVal >= 75 ? '' : (matchVal >= 50 ? 'medio' : 'baixo')}`.trim();
    }

    // O cache vindo do Radar só tem o resumo do card: o texto completo, documentos
    // e diagnóstico são pintados quando GET /editais/{id} responde
    const completo = Array.isArray(edital.documentos);

    // Parágrafos limpos, alinhados à esquerda (NUNCA text-align: justify)
    const objetivoContainer = document.getElementById('detEditalObjetivo');
    if (objetivoContainer && completo) {
        objetivoContainer.replaceChildren();
        const paragrafos = formatarParagrafosResumo(edital.objetivo);
        paragrafos.forEach((textoParagrafo) => {
            const p = document.createElement('p');
            p.textContent = textoParagrafo;
            objetivoContainer.appendChild(p);
        });
    }

    configurarBotaoUrlOficial(document.getElementById('btnAbrirUrlOficial'), edital.url);
    atualizarBotaoFavorito(edital);
    if (!completo) return;

    // Análise determinística de Elegibilidade e Parcerias
    const textoContexto = `${edital.name || ''} ${edital.target || ''} ${edital.objetivo || ''}`.toLowerCase();

    let exigeIct = 'Não obrigatório';
    if (textoContexto.includes('obrigatoriamente') && (textoContexto.includes('ict') || textoContexto.includes('instituição de pesquisa') || textoContexto.includes('universidade'))) {
        exigeIct = 'Sim, obrigatória';
    } else if (textoContexto.includes('com ict') || textoContexto.includes('parceria com ict') || textoContexto.includes('em conjunto com ict') || textoContexto.includes('cooperação com ict')) {
        exigeIct = 'Exigida na chamada';
    } else if (textoContexto.includes('apenas ict') || textoContexto.includes('somente ict')) {
        exigeIct = 'Sim (proponente ICT)';
    }

    let empresaSozinha = 'Sim (executora única)';
    if (exigeIct === 'Sim, obrigatória' || exigeIct === 'Sim (proponente ICT)' || textoContexto.includes('consórcio obrigatório') || textoContexto.includes('obrigatoriamente em parceria')) {
        empresaSozinha = 'Não (exige parceria)';
    } else if (textoContexto.includes('apenas empresas') || textoContexto.includes('startups') || textoContexto.includes('microempresa') || textoContexto.includes('subvenção individual')) {
        empresaSozinha = 'Sim (independente)';
    }

    let parceria = 'Opcional';
    if (textoContexto.includes('cooperação internacional') || textoContexto.includes('rede eureka') || textoContexto.includes('chamada bilateral') || textoContexto.includes('consórcio')) {
        parceria = 'Obrigatória / consórcio';
    } else if (textoContexto.includes('parceria recomendada') || textoContexto.includes('pontuação extra') || textoContexto.includes('cooperação')) {
        parceria = 'Opcional (bonifica)';
    }

    setTexto('detEditalExigeIct', exigeIct);
    setTexto('detEditalEmpresaSozinha', empresaSozinha);
    setTexto('detEditalParceria', parceria);

    renderizarDocumentos(edital.documentos);
    renderizarDiagnostico(edital.diagnosis);
}

function obterEditalEmCacheLocal(id) {
    try {
        const bruto = sessionStorage.getItem(CHAVE_CACHE_EDITAL);
        if (!bruto) return null;
        const parsed = JSON.parse(bruto);
        if (parsed && (!id || String(parsed.id) === String(id))) {
            return parsed;
        }
    } catch (_) {}
    return null;
}

async function carregarEdital() {
    const cacheImediato = obterEditalEmCacheLocal(editalIdParam);
    if (cacheImediato) {
        renderizarEditalNaPagina(cacheImediato);
    }

    if (!editalIdParam) {
        exibirFeedback('Nenhum edital foi informado. Volte ao Radar e escolha um edital.', 'erro');
        return;
    }

    try {
        const startupAtiva = obterStartupAtiva();
        const edital = await obterEdital(editalIdParam, startupAtiva?.id || null);
        try {
            sessionStorage.setItem(CHAVE_CACHE_EDITAL, JSON.stringify(edital));
        } catch (_) {}
        renderizarEditalNaPagina(edital);
    } catch (erro) {
        if (erro?.status === 404) {
            exibirFeedback('Este edital não foi encontrado. Ele pode ter sido removido do catálogo.', 'erro');
            return;
        }
        if (!cacheImediato) {
            renderizarEditalNaPagina(EDITAL_FALLBACK_OFFLINE);
        }
    }
}

document.getElementById('btnFavoritarEdital')?.addEventListener('click', async () => {
    if (!editalAtual) return;
    const anterior = Boolean(editalAtual.favorite);
    editalAtual.favorite = !anterior;
    atualizarBotaoFavorito(editalAtual);

    try {
        const startupAtiva = obterStartupAtiva();
        const resposta = await alternarFavoritoEdital(editalAtual.id, startupAtiva?.id || null);
        editalAtual.favorite = Boolean(resposta?.favorito);
        atualizarBotaoFavorito(editalAtual);
        sessionStorage.setItem(CHAVE_CACHE_EDITAL, JSON.stringify(editalAtual));
    } catch (_) {
        editalAtual.favorite = anterior;
        atualizarBotaoFavorito(editalAtual);
        exibirFeedback('Não foi possível atualizar o favorito no momento.', 'erro');
    }
});

const dialogoKanban = document.getElementById('dialogoConfirmacaoKanban');
const fecharModalKanban = () => {
    if (dialogoKanban?.open) dialogoKanban.close();
};
document.getElementById('btnFecharModalKanban')?.addEventListener('click', fecharModalKanban);
document.getElementById('btnContinuarNoEdital')?.addEventListener('click', fecharModalKanban);
dialogoKanban?.addEventListener('click', (e) => {
    if (e.target === dialogoKanban) fecharModalKanban();
});

document.getElementById('btnEnviarEditalKanban')?.addEventListener('click', async (e) => {
    if (!editalAtual) return;
    const botao = e.currentTarget;

    const usuarioLogado = obterUsuarioLogado();
    if (usuarioLogado?.perfil_acesso === 'admin_global') {
        exibirFeedback('Como Administrador Global, o envio para o Kanban é exclusivo para contas de usuários e startups.', 'aviso');
        return;
    }

    botao.disabled = true;
    botao.setAttribute('aria-busy', 'true');

    const startupAtiva = obterStartupAtiva();
    const nomeStartup = startupAtiva ? startupAtiva.nome : 'Startup Assessorada';

    try {
        await enviarEditalParaKanban(editalAtual.id, nomeStartup);
        const msgEl = document.getElementById('mensagemModalKanban');
        if (msgEl) {
            msgEl.textContent = `O edital "${editalAtual.name}" foi vinculado à startup ${nomeStartup} e adicionado na coluna Backlog do Kanban.`;
        }
        dialogoKanban?.showModal();
    } catch (erro) {
        exibirFeedback(erro.message || 'Falha ao enviar edital para o Kanban.', 'erro');
    } finally {
        botao.disabled = false;
        botao.removeAttribute('aria-busy');
    }
});

// Garantir que o botão Voltar retorne ao Radar preservando o estado salvo
document.getElementById('btnVoltarRadar')?.addEventListener('click', (e) => {
    const estadoBruto = sessionStorage.getItem(CHAVE_ESTADO_RADAR);
    if (estadoBruto) {
        try {
            const estado = JSON.parse(estadoBruto);
            estado.restaurar = true;
            sessionStorage.setItem(CHAVE_ESTADO_RADAR, JSON.stringify(estado));
        } catch (_) {}
    }
});

carregarEdital();
