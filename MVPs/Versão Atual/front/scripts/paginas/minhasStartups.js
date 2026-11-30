import { rodapePortal } from '../componentes/acessoPortal.js?v=20261214';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261214';
import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261214';
import { inicializarTema } from '../componentes/tema.js?v=20261214';
import {
    usuarioEstaAutenticado,
    obterStartupAtiva,
    salvarStartupAtiva,
    limparStartupAtiva,
    obterUsuarioLogado,
    usuarioTemPermissao
} from '../servicos/servicoAutenticacao.js?v=20261214';
import {
    listarStartupsDaConsultoria,
    obterStartupPorId,
    atualizarStartup,
    excluirStartupPorId,
    consultarDadosCnpj
} from '../servicos/servicoStartups.js?v=20261214';

inicializarTema();

if (!usuarioEstaAutenticado()) {
    window.location.href = 'login.html';
}

const usuarioLogado = obterUsuarioLogado();
if (usuarioLogado?.perfil_acesso === 'admin_global') {
    window.location.replace('admin-dashboard.html');
}

const el = (id) => document.getElementById(id);

const secaoLista = el('secaoListaStartups');
const secaoDetalhes = el('secaoDetalhesStartup');
const containerLista = el('containerListaStartups');
const campoBusca = el('campoBuscaMinhasStartups');
const alertaLista = el('alertaListaStartups');
const alertaEdicao = el('alertaFeedbackEdicao');

const formEdicao = el('formEditarStartupMesmaPagina');
const btnSalvar = el('btnSalvarEdicaoMesmaPagina');
const btnCancelar = el('btnCancelarEdicaoMesmaPagina');
const btnSyncReceita = el('btnSincronizarReceita');
const tituloStartupSelecionada = el('tituloStartupSelecionada');
const badgeStatusStartupAberta = el('badgeStatusStartupAberta');
const secaoZonaPerigoStartup = el('secaoZonaPerigoStartup');
const modalExcluir = el('modalExcluirStartup');
const btnConfirmarExclusao = el('btnConfirmarExclusaoStartup');
const feedbackModalExcluir = el('feedbackModalExcluirStartup');

const CAMPOS = {
    campoCnpj: 'cnpj',
    campoRazaoSocial: 'razao_social',
    campoNomeFantasia: 'nome_fantasia',
    campoDataAbertura: 'data_abertura',
    campoPorte: 'porte',
    campoRegimeTributario: 'regime_tributario',
    campoCep: 'cep',
    campoLogradouro: 'logradouro',
    campoNumero: 'numero',
    campoBairro: 'bairro',
    campoCidade: 'cidade',
    campoEstado: 'estado',
    campoEmail: 'email',
    campoTelefone: 'telefone',
    campoNichoAtuacao: 'nicho_atuacao',
    campoPitch: 'pitch'
};

let listaStartupsCache = [];
let startupAbertaId = null;
let dadosOriginaisStartupAberta = null;
let temporizadorBusca = null;

/* ------------------------------------------------------------------ */
/* Utilitários                                                         */
/* ------------------------------------------------------------------ */

function criarElemento(tag, classe, texto) {
    const no = document.createElement(tag);
    if (classe) no.className = classe;
    if (texto !== undefined && texto !== null) no.textContent = texto;
    return no;
}

function criarIcone(classe) {
    const i = document.createElement('i');
    i.className = classe;
    i.setAttribute('aria-hidden', 'true');
    return i;
}

function preencherAlerta(alvo, mensagem, tipo) {
    if (!alvo) return;
    alvo.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : (tipo === 'aviso' ? 'alerta-aviso' : 'alerta-sucesso')}`;
    alvo.replaceChildren(
        criarIcone(tipo === 'erro' ? 'ph-fill ph-warning-circle' : (tipo === 'aviso' ? 'ph-fill ph-warning' : 'ph-fill ph-check-circle')),
        criarElemento('span', null, mensagem)
    );
    alvo.hidden = false;
}

function exibirAlertaEdicao(msg, tipo = 'sucesso') {
    preencherAlerta(alertaEdicao, msg, tipo);
    alertaEdicao?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function ocultarAlertaEdicao() {
    if (alertaEdicao) alertaEdicao.hidden = true;
}

function usuarioPodeExcluirStartup(startup = null) {
    if (startup && typeof startup.pode_excluir_startup === 'boolean') {
        return startup.pode_excluir_startup;
    }
    return usuarioTemPermissao('startups.excluir');
}

function usuarioPodeEditarStartup(startup = null) {
    if (startup && typeof startup.pode_editar_startup === 'boolean') {
        return startup.pode_editar_startup;
    }
    return usuarioTemPermissao('startups.criar_editar');
}

function nomeDaStartup(startup) {
    return startup?.nome_fantasia || startup?.razao_social || 'Startup';
}

function siglaDaStartup(nome) {
    return String(nome || 'ST').replace(/[^A-Za-zÀ-ÿ0-9 ]/g, '').trim().slice(0, 2).toUpperCase() || 'ST';
}

function limparErrosCampos() {
    formEdicao?.querySelectorAll('[aria-invalid="true"]').forEach((campo) => campo.removeAttribute('aria-invalid'));
    formEdicao?.querySelectorAll('.campo-erro').forEach((erro) => { erro.hidden = true; });
}

function marcarErroCampo(idCampo, idErro, mensagem) {
    const campo = el(idCampo);
    const erro = el(idErro);
    campo?.setAttribute('aria-invalid', 'true');
    if (erro) {
        erro.textContent = mensagem;
        erro.hidden = false;
    }
}

/* ------------------------------------------------------------------ */
/* Detalhes / edição                                                   */
/* ------------------------------------------------------------------ */

function preencherFormularioStartup(startup) {
    if (!startup) return;
    limparErrosCampos();
    Object.entries(CAMPOS).forEach(([idCampo, chave]) => {
        const campo = el(idCampo);
        if (!campo) return;
        let valor = startup[chave] || '';
        if (chave === 'data_abertura' && valor) valor = String(valor).substring(0, 10);
        campo.value = valor;
    });

    const nomeExibicao = nomeDaStartup(startup);
    if (tituloStartupSelecionada) tituloStartupSelecionada.textContent = nomeExibicao;
    document.title = `${nomeExibicao} — Minhas Startups — Anjo Nexus`;

    const ativa = obterStartupAtiva();
    const ehAtiva = ativa && String(ativa.id) === String(startup.id);
    badgeStatusStartupAberta?.replaceChildren();
    if (ehAtiva) {
        const selo = criarElemento('span', 'selo selo-sucesso');
        selo.append(criarIcone('ph-fill ph-check-circle'), criarElemento('span', null, 'Startup em uso no momento'));
        badgeStatusStartupAberta?.append(selo);
    }
    if (startup.cnpj) badgeStatusStartupAberta?.append(criarElemento('span', 'selo numerico', `CNPJ ${startup.cnpj}`));

    if (secaoZonaPerigoStartup) secaoZonaPerigoStartup.hidden = !usuarioPodeExcluirStartup(startup);

    const podeEditar = usuarioPodeEditarStartup(startup);
    if (btnSalvar) btnSalvar.hidden = !podeEditar;
    if (btnCancelar) btnCancelar.hidden = !podeEditar;
    if (btnSyncReceita) btnSyncReceita.hidden = !podeEditar;
    formEdicao?.querySelectorAll('input:not(#campoCnpj), textarea').forEach((campo) => {
        campo.disabled = !podeEditar;
    });
    if (!podeEditar) {
        exibirAlertaEdicao('Você pode consultar estes dados, mas não tem permissão para editá-los.', 'aviso');
    }
}

async function abrirDetalhesStartup(id, { registrarHistorico = true } = {}) {
    startupAbertaId = id;
    ocultarAlertaEdicao();

    secaoLista.hidden = true;
    secaoDetalhes.hidden = false;
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (registrarHistorico) {
        history.pushState({ startupId: String(id) }, '', `minhas-startups.html?id=${encodeURIComponent(id)}`);
    }

    try {
        const startup = await obterStartupPorId(id);
        dadosOriginaisStartupAberta = { ...startup };
        preencherFormularioStartup(startup);
    } catch (erro) {
        const emCache = listaStartupsCache.find((s) => String(s.id) === String(id));
        if (emCache) {
            dadosOriginaisStartupAberta = { ...emCache };
            preencherFormularioStartup(emCache);
        } else {
            exibirAlertaEdicao(`Não foi possível carregar os dados da startup: ${erro.message}`, 'erro');
        }
    }
    el('btnVoltarListaStartups')?.focus({ preventScroll: true });
}

function voltarParaLista({ registrarHistorico = true } = {}) {
    const idAnterior = startupAbertaId;
    secaoDetalhes.hidden = true;
    secaoLista.hidden = false;
    startupAbertaId = null;
    document.title = 'Minhas Startups — Anjo Nexus';
    ocultarAlertaEdicao();
    if (registrarHistorico) history.pushState({}, '', 'minhas-startups.html');
    carregarListaStartups(campoBusca?.value.trim() || '').then(() => {
        if (idAnterior) document.querySelector(`[data-startup-id="${CSS.escape(String(idAnterior))}"] .startups-card-link`)?.focus();
    });
}

/* ------------------------------------------------------------------ */
/* Lista                                                               */
/* ------------------------------------------------------------------ */

function criarCardStartup(st, ativa) {
    const nomeExibicao = nomeDaStartup(st);
    const ehEmUso = ativa && String(st.id) === String(ativa.id);

    const card = criarElemento('article', `cartao startups-card${ehEmUso ? ' startups-card-em-uso' : ''}`);
    card.dataset.startupId = String(st.id);

    const principal = criarElemento('div', 'startups-card-principal');
    const avatar = criarElemento('span', 'avatar avatar-lg', siglaDaStartup(nomeExibicao));
    avatar.setAttribute('aria-hidden', 'true');

    const textos = criarElemento('div', 'startups-card-textos');
    const titulo = criarElemento('h2', 'startups-card-titulo');
    const link = criarElemento('a', 'startups-card-link', nomeExibicao);
    link.href = `minhas-startups.html?id=${encodeURIComponent(st.id)}`;
    link.addEventListener('click', (evento) => {
        if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.button === 1) return;
        evento.preventDefault();
        abrirDetalhesStartup(st.id);
    });
    titulo.append(link);

    const detalhes = criarElemento('p', 'startups-card-detalhes');
    const partes = [
        st.cnpj ? `CNPJ ${st.cnpj}` : 'CNPJ não informado',
        st.nicho_atuacao || null,
        (st.cidade || st.estado) ? [st.cidade, st.estado].filter(Boolean).join('/') : null
    ].filter(Boolean);
    partes.forEach((parte, indice) => {
        if (indice > 0) detalhes.append(criarElemento('span', 'startups-separador', '·'));
        detalhes.append(criarElemento('span', null, parte));
    });

    textos.append(titulo, detalhes);
    if (ehEmUso) {
        const selo = criarElemento('span', 'selo selo-sucesso startups-selo-uso');
        selo.append(criarIcone('ph-fill ph-check-circle'), criarElemento('span', null, 'Em uso agora'));
        textos.append(selo);
    }

    principal.append(avatar, textos);
    card.append(principal, rodapePortal(st, usuarioPodeEditarStartup(st), () => abrirDetalhesStartup(st.id)));
    return card;
}

function renderizarListaStartups(startups) {
    if (!containerLista) return;
    containerLista.removeAttribute('aria-busy');

    if (!Array.isArray(startups) || startups.length === 0) {
        const termo = campoBusca?.value.trim();
        const vazio = criarElemento('div', 'estado');
        const icone = criarElemento('div', 'estado-icone');
        icone.append(criarIcone(termo ? 'ph ph-magnifying-glass' : 'ph ph-buildings'));
        vazio.append(
            icone,
            criarElemento('p', 'estado-titulo', termo ? 'Nenhuma startup encontrada' : 'Nenhuma startup cadastrada'),
            criarElemento('p', 'estado-texto', termo ? `Nada corresponde a "${termo}". Confira a grafia ou busque pelo CNPJ.` : 'Cadastre a primeira startup da sua carteira para começar a buscar editais.')
        );
        containerLista.replaceChildren(vazio);
        return;
    }

    const ativa = obterStartupAtiva();
    const ordenadas = [...startups].sort((a, b) => {
        const aAtiva = ativa && String(a.id) === String(ativa.id) ? -1 : 0;
        const bAtiva = ativa && String(b.id) === String(ativa.id) ? -1 : 0;
        return aAtiva - bAtiva;
    });
    containerLista.replaceChildren(...ordenadas.map((st) => criarCardStartup(st, ativa)));
}

document.addEventListener('portal-atualizado', () => renderizarListaStartups(listaStartupsCache));

async function carregarListaStartups(termo = '') {
    if (alertaLista) alertaLista.hidden = true;
    if (containerLista && !containerLista.children.length) {
        containerLista.setAttribute('aria-busy', 'true');
        containerLista.replaceChildren(...Array.from({ length: 2 }, () => {
            const card = criarElemento('div', 'cartao startups-card');
            card.setAttribute('aria-hidden', 'true');
            card.append(criarElemento('div', 'esqueleto esqueleto-titulo'), criarElemento('div', 'esqueleto esqueleto-linha'));
            return card;
        }));
    }

    try {
        const startups = await listarStartupsDaConsultoria(termo);
        listaStartupsCache = Array.isArray(startups) ? startups : [];
        renderizarListaStartups(listaStartupsCache);
    } catch (erro) {
        containerLista?.replaceChildren();
        preencherAlerta(alertaLista, erro.message || 'Erro ao carregar a lista de startups.', 'erro');
    }
}

/* ------------------------------------------------------------------ */
/* Eventos                                                             */
/* ------------------------------------------------------------------ */

el('btnVoltarListaStartups')?.addEventListener('click', () => voltarParaLista());

window.addEventListener('popstate', () => {
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) abrirDetalhesStartup(id, { registrarHistorico: false });
    else voltarParaLista({ registrarHistorico: false });
});

campoBusca?.addEventListener('input', (e) => {
    clearTimeout(temporizadorBusca);
    const termo = e.target.value.trim();
    temporizadorBusca = setTimeout(() => carregarListaStartups(termo), 250);
});

btnSyncReceita?.addEventListener('click', async () => {
    const cnpj = el('campoCnpj').value;
    if (!cnpj) {
        exibirAlertaEdicao('Esta startup não tem CNPJ para consultar na Receita Federal.', 'erro');
        return;
    }

    const rotulo = btnSyncReceita.querySelector('span');
    const textoOriginal = rotulo.textContent;
    btnSyncReceita.disabled = true;
    btnSyncReceita.setAttribute('aria-busy', 'true');
    rotulo.textContent = 'Consultando a Receita…';

    try {
        const resposta = await consultarDadosCnpj(cnpj);
        const dados = resposta.dados || resposta;

        if (dados.razao_social) el('campoRazaoSocial').value = dados.razao_social;
        if (dados.nome_fantasia) el('campoNomeFantasia').value = dados.nome_fantasia;
        if (dados.data_abertura) el('campoDataAbertura').value = dados.data_abertura;
        if (dados.porte) el('campoPorte').value = dados.porte;
        if (dados.regime_tributario) el('campoRegimeTributario').value = dados.regime_tributario;

        const end = dados.endereco || {};
        if (end.cep) el('campoCep').value = end.cep;
        if (end.logradouro) el('campoLogradouro').value = end.logradouro;
        if (end.numero) el('campoNumero').value = end.numero;
        if (end.bairro) el('campoBairro').value = end.bairro;
        if (end.cidade) el('campoCidade').value = end.cidade;
        if (end.estado) el('campoEstado').value = end.estado;

        exibirAlertaEdicao('Dados atualizados com a Receita Federal. Confira e clique em Salvar alterações.', 'sucesso');
    } catch (err) {
        exibirAlertaEdicao(`Falha ao consultar a Receita Federal: ${err.message}`, 'erro');
    } finally {
        btnSyncReceita.disabled = false;
        btnSyncReceita.removeAttribute('aria-busy');
        rotulo.textContent = textoOriginal;
    }
});

btnCancelar?.addEventListener('click', () => {
    if (dadosOriginaisStartupAberta) preencherFormularioStartup(dadosOriginaisStartupAberta);
    exibirAlertaEdicao('Alterações descartadas. Os dados salvos foram restaurados.', 'aviso');
});

formEdicao?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!startupAbertaId) return;
    limparErrosCampos();
    ocultarAlertaEdicao();

    const razaoSocial = el('campoRazaoSocial').value.trim();
    const email = el('campoEmail').value.trim();
    let primeiroErro = null;
    if (!razaoSocial) {
        marcarErroCampo('campoRazaoSocial', 'erroRazaoSocial', 'Informe a razão social.');
        primeiroErro = primeiroErro || el('campoRazaoSocial');
    }
    if (email && !el('campoEmail').checkValidity()) {
        marcarErroCampo('campoEmail', 'erroEmail', 'Informe um e-mail válido, como contato@empresa.com.br.');
        primeiroErro = primeiroErro || el('campoEmail');
    }
    if (primeiroErro) {
        primeiroErro.focus();
        return;
    }

    const valor = (id) => el(id).value.trim() || null;
    const payload = {
        razao_social: razaoSocial,
        nome_fantasia: valor('campoNomeFantasia'),
        data_abertura: el('campoDataAbertura').value || null,
        porte: valor('campoPorte'),
        regime_tributario: valor('campoRegimeTributario'),
        cep: valor('campoCep'),
        logradouro: valor('campoLogradouro'),
        numero: valor('campoNumero'),
        bairro: valor('campoBairro'),
        cidade: valor('campoCidade'),
        estado: el('campoEstado').value.trim().toUpperCase() || null,
        email: email || null,
        telefone: valor('campoTelefone'),
        nicho_atuacao: valor('campoNichoAtuacao'),
        pitch: valor('campoPitch')
    };

    const rotulo = btnSalvar.querySelector('span');
    btnSalvar.disabled = true;
    btnSalvar.setAttribute('aria-busy', 'true');
    rotulo.textContent = 'Salvando…';

    try {
        await atualizarStartup(startupAbertaId, payload);
        dadosOriginaisStartupAberta = { ...(dadosOriginaisStartupAberta || {}), ...payload, id: startupAbertaId };

        const novoNome = payload.nome_fantasia || payload.razao_social;
        if (tituloStartupSelecionada && novoNome) tituloStartupSelecionada.textContent = novoNome;

        // Se for a startup ativa, atualiza também o cabeçalho e a sessão local
        const ativa = obterStartupAtiva();
        if (ativa && String(ativa.id) === String(startupAbertaId)) {
            salvarStartupAtiva(startupAbertaId, novoNome);
            const triggerNome = el('startupTriggerNome');
            const avatarSigla = el('avatar-startup-sigla');
            if (triggerNome) triggerNome.textContent = novoNome;
            if (avatarSigla) avatarSigla.textContent = siglaDaStartup(novoNome);
        }

        exibirAlertaEdicao('Dados da startup salvos.', 'sucesso');
    } catch (err) {
        exibirAlertaEdicao(`Não foi possível salvar: ${err.message}`, 'erro');
    } finally {
        btnSalvar.disabled = false;
        btnSalvar.removeAttribute('aria-busy');
        rotulo.textContent = 'Salvar alterações';
    }
});

/* ------------------------------------------------------------------ */
/* Exclusão                                                            */
/* ------------------------------------------------------------------ */

function fecharModalExcluirStartup() {
    modalExcluir?.close();
    if (feedbackModalExcluir) feedbackModalExcluir.hidden = true;
}

el('btnAbrirModalExcluirStartup')?.addEventListener('click', () => {
    if (!startupAbertaId) return;
    el('nomeStartupModalExcluir').textContent = nomeDaStartup(dadosOriginaisStartupAberta);
    if (feedbackModalExcluir) feedbackModalExcluir.hidden = true;
    modalExcluir?.showModal();
    el('btnCancelarModalExcluirStartup')?.focus();
});

el('btnFecharModalExcluirStartup')?.addEventListener('click', fecharModalExcluirStartup);
el('btnCancelarModalExcluirStartup')?.addEventListener('click', fecharModalExcluirStartup);

btnConfirmarExclusao?.addEventListener('click', async () => {
    if (!startupAbertaId || btnConfirmarExclusao.disabled) return;

    const rotulo = btnConfirmarExclusao.querySelector('span');
    const textoOriginal = rotulo.textContent;
    btnConfirmarExclusao.disabled = true;
    btnConfirmarExclusao.setAttribute('aria-busy', 'true');
    rotulo.textContent = 'Excluindo…';

    try {
        const resposta = await excluirStartupPorId(startupAbertaId);
        limparStartupAtiva();
        sessionStorage.setItem(
            'startup_excluida_feedback',
            resposta?.message || 'Startup excluída. Uma vaga foi liberada no seu plano.'
        );
        window.location.href = 'selecionar-startup.html?excluida=1';
    } catch (erro) {
        preencherAlerta(feedbackModalExcluir, erro.message || 'Não foi possível excluir a startup.', 'erro');
        btnConfirmarExclusao.disabled = false;
        btnConfirmarExclusao.removeAttribute('aria-busy');
        rotulo.textContent = textoOriginal;
    }
});

/* ------------------------------------------------------------------ */
/* Início                                                              */
/* ------------------------------------------------------------------ */

async function iniciar() {
    inicializarSidebarGlobal('startups');
    inicializarSeletorGlobal('container-seletor-global', {
        onTrocarStartup: () => {
            if (!secaoDetalhes.hidden && startupAbertaId) {
                preencherFormularioStartup(dadosOriginaisStartupAberta);
            } else {
                carregarListaStartups(campoBusca?.value.trim() || '');
            }
        }
    });

    const btnNova = el('btnNovaStartup');
    if (btnNova) btnNova.hidden = !usuarioTemPermissao('startups.criar_editar');

    const idQuery = new URLSearchParams(window.location.search).get('id');
    if (idQuery) {
        history.replaceState({ startupId: idQuery }, '', window.location.href);
        abrirDetalhesStartup(idQuery, { registrarHistorico: false });
        carregarListaStartups();
    } else {
        await carregarListaStartups();
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
} else {
    iniciar();
}
