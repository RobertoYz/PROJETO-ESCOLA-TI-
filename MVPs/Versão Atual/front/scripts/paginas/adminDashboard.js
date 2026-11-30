import { requisicaoApi } from '../servicos/api.js?v=20261218';
import { obterUsuarioLogado, removerToken, limparDadosPendencia } from '../servicos/servicoAutenticacao.js?v=20261218';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261218';
import { inicializarTema } from '../componentes/tema.js?v=20261218';

inicializarTema();

// Somente o Administrador Global acessa esta página
const usuarioLogado = obterUsuarioLogado();
if (!usuarioLogado || usuarioLogado.perfil_acesso !== 'admin_global') {
    window.location.replace('login.html');
}

inicializarSidebarGlobal('admin');

const el = (id) => document.getElementById(id);

/* ------------------------------------------------------------------ */
/* Utilitários (tudo via DOM: nada vindo da API vira HTML)             */
/* ------------------------------------------------------------------ */

function criarElemento(tag, classe, texto) {
    const no = document.createElement(tag);
    if (classe) no.className = classe;
    if (texto !== undefined && texto !== null) no.textContent = String(texto);
    return no;
}

function criarIcone(classe) {
    const i = document.createElement('i');
    i.className = classe;
    i.setAttribute('aria-hidden', 'true');
    return i;
}

function criarBotao(classe, icone, rotulo) {
    const botao = criarElemento('button', classe);
    botao.type = 'button';
    if (icone) botao.append(criarIcone(icone));
    botao.append(criarElemento('span', null, rotulo));
    return botao;
}

function exibirFeedback(mensagem, tipo = 'sucesso') {
    const alerta = el('feedbackAdmin');
    alerta.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : 'alerta-sucesso'}`;
    alerta.replaceChildren(
        criarIcone(tipo === 'erro' ? 'ph-fill ph-warning-circle' : 'ph-fill ph-check-circle'),
        criarElemento('span', null, mensagem)
    );
    alerta.hidden = false;
    alerta.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function linhaMensagem(tbody, colunas, mensagem, erro = false) {
    const tr = criarElemento('tr');
    const td = criarElemento('td', erro ? 'admin-celula-mensagem admin-erro' : 'admin-celula-mensagem', mensagem);
    td.colSpan = colunas;
    tr.append(td);
    tbody.replaceChildren(tr);
}

function classeStatusRadar(status) {
    const texto = String(status || '').toLowerCase();
    if (texto.includes('online')) return 'selo selo-sucesso';
    if (texto.includes('instável') || texto.includes('instavel')) return 'selo selo-aviso';
    return 'selo selo-erro';
}

function classeStatusAgencia(status) {
    return {
        ativo: 'selo selo-sucesso',
        suspenso: 'selo selo-erro',
        pendente: 'selo selo-aviso',
        cancelado: 'selo'
    }[status] || 'selo';
}

const confirmacao = el('dialogoConfirmacaoAdmin');
function confirmar({ titulo, texto, rotulo = 'Confirmar', perigo = false }) {
    el('tituloConfirmacaoAdmin').textContent = titulo;
    el('textoConfirmacaoAdmin').textContent = texto;
    const botao = el('btnConfirmarAdmin');
    botao.textContent = rotulo;
    botao.className = `btn ${perigo ? 'btn-perigo' : 'btn-primario'}`;
    confirmacao.showModal();
    el('btnCancelarConfirmacaoAdmin').focus();
    return new Promise((resolver) => {
        const finalizar = (valor) => {
            confirmacao.close();
            botao.removeEventListener('click', aoConfirmar);
            el('btnCancelarConfirmacaoAdmin').removeEventListener('click', aoCancelar);
            confirmacao.removeEventListener('cancel', aoCancelar);
            resolver(valor);
        };
        const aoConfirmar = () => finalizar(true);
        const aoCancelar = () => finalizar(false);
        botao.addEventListener('click', aoConfirmar);
        el('btnCancelarConfirmacaoAdmin').addEventListener('click', aoCancelar);
        confirmacao.addEventListener('cancel', aoCancelar);
    });
}

/* ------------------------------------------------------------------ */
/* Cabeçalho                                                           */
/* ------------------------------------------------------------------ */

if (usuarioLogado) {
    el('admin-user-info').textContent = usuarioLogado.name && usuarioLogado.email
        ? `${usuarioLogado.name} (${usuarioLogado.email})`
        : (usuarioLogado.name || usuarioLogado.email || 'Administrador');
}

el('btn-logout-admin').addEventListener('click', () => {
    removerToken();
    limparDadosPendencia();
    sessionStorage.clear();
    localStorage.removeItem('usuario_logado');
    window.location.replace('login.html');
});

/* ------------------------------------------------------------------ */
/* Indicadores                                                         */
/* ------------------------------------------------------------------ */

async function carregarDashboard() {
    try {
        const { dados } = await requisicaoApi('/admin/dashboard');
        el('kpi-total-agencias').textContent = dados.agencias.total;
        el('kpi-agencias-status').textContent = `${dados.agencias.status.ativas} ativas · ${dados.agencias.status.suspensas} suspensas · ${dados.agencias.status.pendentes} pendentes`;
        el('kpi-total-usuarios').textContent = dados.usuarios.total;
        el('kpi-usuarios-status').textContent = `${dados.usuarios.status.ativos} ativos · ${dados.usuarios.status.inativos} inativos`;
        el('kpi-mrr').textContent = Number(dados.financeiro.mrr_estimado || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        el('kpi-pagamentos').textContent = `${dados.financeiro.formas_pagamento.pix} PIX · ${dados.financeiro.formas_pagamento.card} cartão`;
        el('kpi-total-editais').textContent = dados.editais.total;
        el('kpi-editais-abertos').textContent = `${dados.editais.abertos} com inscrições abertas`;
    } catch (e) {
        console.error('Erro ao carregar indicadores:', e);
        exibirFeedback(`Não foi possível carregar os indicadores: ${e.message}`, 'erro');
    }
}

/* ------------------------------------------------------------------ */
/* Radares                                                             */
/* ------------------------------------------------------------------ */

const containerRadares = el('container-radares');
let cacheRadares = [];
let radarAtivoModal = null;

async function carregarRadares(forcar = false) {
    try {
        const resposta = await requisicaoApi(forcar ? '/admin/radares/status?refresh=1' : '/admin/radares/status');
        cacheRadares = resposta.dados || [];
        aplicarFiltroRegiao();
    } catch (e) {
        const erro = criarElemento('div', 'alerta alerta-erro');
        erro.append(criarIcone('ph-fill ph-warning-circle'), criarElemento('span', null, `Erro ao carregar os radares: ${e.message}`));
        containerRadares.replaceChildren(erro);
    }
}

function criarCardRadar(radar) {
    const card = criarElemento('article', 'cartao admin-radar radar-card');
    card.dataset.fonte = radar.fonte;

    const topo = criarElemento('div', 'admin-radar-topo');
    const titulo = criarElemento('div', 'pilha-sm');
    const linha = criarElemento('div', 'linha');
    linha.append(criarElemento('h3', 'admin-radar-titulo', radar.fonte), criarElemento('span', 'selo', radar.macro_regiao));
    titulo.append(linha, criarElemento('span', 'texto-apoio', radar.orgao));
    const status = criarElemento('span', classeStatusRadar(radar.status_servidor));
    status.append(criarIcone('ph-fill ph-circle'), criarElemento('span', null, `${radar.status_servidor} · ${radar.latencia_ms}ms`));
    topo.append(titulo, status);

    const metricas = criarElemento('dl', 'admin-radar-metricas');
    [['Editais', radar.total_editais], ['Abertos', radar.editais_abertos]].forEach(([rotulo, valor]) => {
        const bloco = criarElemento('div');
        bloco.append(criarElemento('dt', null, rotulo), criarElemento('dd', 'numerico', valor));
        metricas.append(bloco);
    });

    const detalhes = criarElemento('p', 'texto-apoio', `${radar.regiao} · ${radar.metodo_extracao}`);

    const rodape = criarElemento('div', 'admin-radar-rodape');
    rodape.append(criarElemento('span', 'texto-apoio', `Última extração: ${radar.ultima_sincronizacao}`));
    const acoes = criarElemento('div', 'linha');
    const btnDetalhes = criarBotao('btn btn-sm btn-ver-detalhes', 'ph ph-magnifying-glass', 'Detalhes');
    btnDetalhes.setAttribute('aria-label', `Detalhes do radar ${radar.fonte}`);
    btnDetalhes.addEventListener('click', () => abrirModalDetalhesRadar(radar.fonte));
    const btnSync = criarBotao('btn btn-sm', 'ph ph-arrows-clockwise', 'Sincronizar');
    btnSync.setAttribute('aria-label', `Sincronizar o radar ${radar.fonte}`);
    btnSync.addEventListener('click', () => dispararSincronizacao(radar.fonte, btnSync));
    acoes.append(btnDetalhes, btnSync);
    rodape.append(acoes);

    card.append(topo, metricas, detalhes, rodape);
    return card;
}

function renderizarCardsRadares(radares) {
    if (!radares.length) {
        containerRadares.replaceChildren(criarElemento('p', 'texto-apoio', 'Nenhum radar nesta região.'));
        return;
    }
    containerRadares.replaceChildren(...radares.map(criarCardRadar));
}

function aplicarFiltroRegiao() {
    const ativo = document.querySelector('.chip-filtro-radar[aria-pressed="true"]');
    const regiao = ativo?.dataset.regiao || 'TODAS';
    renderizarCardsRadares(regiao === 'TODAS'
        ? cacheRadares
        : cacheRadares.filter((r) => String(r.macro_regiao).toLowerCase() === regiao.toLowerCase()));
}

document.querySelectorAll('.chip-filtro-radar').forEach((chip) => {
    chip.addEventListener('click', () => {
        document.querySelectorAll('.chip-filtro-radar').forEach((c) => c.setAttribute('aria-pressed', 'false'));
        chip.setAttribute('aria-pressed', 'true');
        aplicarFiltroRegiao();
    });
});

const modalRadar = el('modal-detalhes-radar');

async function abrirModalDetalhesRadar(fonte) {
    radarAtivoModal = fonte;
    el('modal-radar-sigla').textContent = fonte;
    el('modal-radar-orgao').textContent = 'Carregando…';
    el('modal-radar-uf-badge').textContent = '';
    const badge = el('modal-radar-status-badge');
    badge.className = 'selo';
    badge.textContent = 'Verificando…';
    const lista = el('modal-radar-editais-lista');
    linhaMensagem(lista, 5, 'Buscando os editais deste radar…');
    el('modal-radar-log-wrap').hidden = true;
    if (!modalRadar.open) modalRadar.showModal();

    try {
        const { dados } = await requisicaoApi(`/admin/radares/${encodeURIComponent(fonte)}/detalhes`);
        el('modal-radar-sigla').textContent = dados.fonte;
        el('modal-radar-orgao').textContent = dados.orgao;
        el('modal-radar-regiao-badge').textContent = dados.macro_regiao;
        el('modal-radar-uf-badge').textContent = dados.regiao ? `· ${dados.regiao}` : '';
        badge.className = classeStatusRadar(dados.status_servidor);
        badge.textContent = dados.status_servidor;

        el('modal-radar-total-editais').textContent = dados.total_editais;
        el('modal-radar-abertos').textContent = dados.editais_abertos;
        el('modal-radar-fechados').textContent = dados.editais_fechados;
        el('modal-radar-latencia').textContent = `${dados.codigo_http ?? '200'} · ${dados.latencia_ms}ms`;

        const url = el('modal-radar-url');
        url.href = /^https?:\/\//i.test(dados.url_portal || '') ? dados.url_portal : '#';
        url.textContent = dados.url_portal || '—';
        el('modal-radar-metodo').textContent = dados.metodo_extracao;
        el('modal-radar-resiliencia').textContent = dados.resiliencia;
        el('modal-radar-ultima-sync').textContent = dados.ultima_sincronizacao;

        const editais = dados.ultimos_editais || [];
        el('modal-radar-contagem-editais').textContent = `${editais.length} mais recentes`;
        if (!editais.length) {
            linhaMensagem(lista, 5, 'Nenhum edital capturado por este radar ainda.');
            return;
        }
        lista.replaceChildren(...editais.map((edital) => {
            const tr = criarElemento('tr');
            const ativo = edital.status === 'active';
            const celStatus = criarElemento('td');
            celStatus.append(criarElemento('span', ativo ? 'selo selo-sucesso' : 'selo', ativo ? 'Aberto' : 'Encerrado'));
            const celLink = criarElemento('td');
            if (/^https?:\/\//i.test(edital.source_url || '')) {
                const link = criarElemento('a', 'btn btn-sm');
                link.href = edital.source_url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.append(criarIcone('ph ph-arrow-square-out'), criarElemento('span', null, 'Abrir'));
                link.setAttribute('aria-label', `Abrir página oficial de ${edital.title}`);
                celLink.append(link);
            }
            tr.append(
                criarElemento('td', 'numerico texto-apoio', `#${edital.id}`),
                criarElemento('td', 'admin-celula-titulo', edital.title),
                celStatus,
                criarElemento('td', 'texto-apoio', edital.deadline ? new Date(edital.deadline).toLocaleDateString('pt-BR') : 'Contínuo'),
                celLink
            );
            return tr;
        }));
    } catch (e) {
        el('modal-radar-orgao').textContent = `Erro ao carregar detalhes: ${e.message}`;
        linhaMensagem(lista, 5, 'Não foi possível carregar os editais.', true);
    }
}

el('btn-fechar-modal-radar').addEventListener('click', () => modalRadar.close());
el('btn-fechar-modal-radar-2').addEventListener('click', () => modalRadar.close());
el('btn-sync-modal-radar').addEventListener('click', async (e) => {
    if (!radarAtivoModal) return;
    await dispararSincronizacao(radarAtivoModal, e.currentTarget, true);
    abrirModalDetalhesRadar(radarAtivoModal);
});

async function dispararSincronizacao(alvo, botao, exibirLog = false) {
    if (botao?.disabled) return;
    const rotulo = botao?.querySelector('span');
    const original = rotulo?.textContent;
    if (botao) {
        botao.disabled = true;
        botao.setAttribute('aria-busy', 'true');
        if (rotulo) rotulo.textContent = 'Sincronizando…';
    }

    try {
        const { dados } = await requisicaoApi(`/admin/radares/${encodeURIComponent(alvo)}/sincronizar`, { method: 'POST' });
        if (exibirLog && dados.log_saida) {
            el('modal-radar-log-content').textContent = dados.log_saida;
            el('modal-radar-log-wrap').hidden = false;
        }
        exibirFeedback(`Sincronização de ${alvo} concluída em ${dados.duracao_segundos}s. Total de editais no banco: ${dados.total_editais_banco}.`);
        carregarRadares(true);
        carregarDashboard();
    } catch (e) {
        exibirFeedback(`Erro na sincronização de ${alvo}: ${e.message}`, 'erro');
    } finally {
        if (botao) {
            botao.disabled = false;
            botao.removeAttribute('aria-busy');
            if (rotulo) rotulo.textContent = original;
        }
    }
}

el('btn-executar-sync-alvo').addEventListener('click', (e) => {
    dispararSincronizacao(el('select-sync-alvo').value || 'TODOS', e.currentTarget);
});

/* ------------------------------------------------------------------ */
/* Consultorias                                                        */
/* ------------------------------------------------------------------ */

const tabelaAgencias = el('tabela-agencias-corpo');

function criarLinhaAgencia(agencia) {
    const tr = criarElemento('tr');
    const ativa = agencia.status_pagamento === 'ativo';

    const celNome = criarElemento('td');
    celNome.append(criarElemento('strong', null, agencia.nome));

    const celTitular = criarElemento('td');
    celTitular.append(criarElemento('div', null, agencia.owner?.name || 'Sem titular'), criarElemento('small', 'texto-apoio', agencia.owner?.email || '—'));

    const celStatus = criarElemento('td');
    celStatus.append(criarElemento('span', classeStatusAgencia(agencia.status_pagamento), agencia.status_pagamento || '—'));

    const celAcoes = criarElemento('td', 'admin-celula-acoes');
    const btnStatus = criarBotao('btn btn-sm', ativa ? 'ph ph-pause-circle' : 'ph ph-play-circle', ativa ? 'Suspender' : 'Ativar');
    btnStatus.dataset.action = 'toggle-status';
    btnStatus.addEventListener('click', () => alternarStatusAgencia(agencia, ativa ? 'suspenso' : 'ativo'));
    const btnPlano = criarBotao('btn btn-sm', 'ph ph-sliders-horizontal', 'Plano');
    btnPlano.dataset.action = 'ajustar-plano';
    btnPlano.addEventListener('click', () => abrirModalAjustePlano(agencia));
    const btnExcluir = criarBotao('btn btn-sm btn-perigo-contorno', 'ph ph-trash', 'Excluir');
    btnExcluir.addEventListener('click', () => excluirAgencia(agencia));
    [btnStatus, btnPlano, btnExcluir].forEach((b) => b.setAttribute('aria-label', `${b.textContent.trim()} — ${agencia.nome}`));
    celAcoes.append(btnStatus, btnPlano, btnExcluir);

    tr.append(
        criarElemento('td', 'numerico texto-apoio', `#${agencia.id}`),
        celNome,
        celTitular,
        criarElemento('td', null, agencia.plano?.nome || '—'),
        celStatus,
        criarElemento('td', 'numerico', agencia.startups_count ?? 0),
        celAcoes
    );
    return tr;
}

async function carregarAgencias() {
    linhaMensagem(tabelaAgencias, 7, 'Buscando consultorias…');
    try {
        const params = new URLSearchParams();
        const busca = el('input-busca-agencia').value.trim();
        const status = el('select-status-agencia').value;
        if (busca) params.append('busca', busca);
        if (status) params.append('status', status);
        const { dados: agencias } = await requisicaoApi(`/admin/agencias?${params.toString()}`);
        if (!agencias?.length) {
            linhaMensagem(tabelaAgencias, 7, 'Nenhuma consultoria encontrada com esses filtros.');
            return;
        }
        tabelaAgencias.replaceChildren(...agencias.map(criarLinhaAgencia));
    } catch (e) {
        linhaMensagem(tabelaAgencias, 7, `Erro ao carregar consultorias: ${e.message}`, true);
    }
}

async function alternarStatusAgencia(agencia, novoStatus) {
    const ok = await confirmar({
        titulo: novoStatus === 'ativo' ? 'Ativar acesso?' : 'Suspender acesso?',
        texto: novoStatus === 'ativo'
            ? `A consultoria "${agencia.nome}" volta a acessar a plataforma.`
            : `A consultoria "${agencia.nome}" e todos os usuários dela perdem o acesso até serem reativados.`,
        rotulo: novoStatus === 'ativo' ? 'Ativar' : 'Suspender',
        perigo: novoStatus !== 'ativo'
    });
    if (!ok) return;
    try {
        await requisicaoApi(`/admin/agencias/${encodeURIComponent(agencia.id)}/status`, { method: 'PATCH', body: JSON.stringify({ status: novoStatus }) });
        exibirFeedback(`Status de "${agencia.nome}" atualizado.`);
        carregarAgencias();
        carregarDashboard();
    } catch (e) {
        exibirFeedback(`Erro ao alterar status: ${e.message}`, 'erro');
    }
}

async function excluirAgencia(agencia) {
    const ok = await confirmar({
        titulo: 'Excluir consultoria?',
        texto: `"${agencia.nome}" e todos os dados dela (startups, cards e membros) serão apagados de vez. Não dá para desfazer.`,
        rotulo: 'Excluir de vez',
        perigo: true
    });
    if (!ok) return;
    try {
        await requisicaoApi(`/admin/agencias/${encodeURIComponent(agencia.id)}`, { method: 'DELETE' });
        exibirFeedback(`Consultoria "${agencia.nome}" excluída.`);
        carregarAgencias();
        carregarDashboard();
    } catch (e) {
        exibirFeedback(`Erro ao excluir: ${e.message}`, 'erro');
    }
}

const modalPlano = el('modal-ajuste-plano');

function abrirModalAjustePlano(agencia) {
    el('modal-agencia-id').value = agencia.id;
    el('modal-agencia-nome').textContent = agencia.nome;
    if (agencia.plano_id) el('modal-select-plano').value = agencia.plano_id;
    el('modal-dias-extras').value = '';
    el('erroDiasExtras').textContent = '';
    el('modal-dias-extras').removeAttribute('aria-invalid');
    el('feedbackAjustePlano').hidden = true;
    modalPlano.showModal();
}

modalPlano.querySelectorAll('[data-fechar]').forEach((b) => b.addEventListener('click', () => modalPlano.close()));

el('form-ajuste-plano').addEventListener('submit', async (e) => {
    e.preventDefault();
    const campoDias = el('modal-dias-extras');
    const dias = campoDias.value === '' ? null : Number(campoDias.value);
    if (dias !== null && (!Number.isInteger(dias) || dias < 0 || dias > 365)) {
        el('erroDiasExtras').textContent = 'Use um número inteiro entre 0 e 365.';
        campoDias.setAttribute('aria-invalid', 'true');
        campoDias.focus();
        return;
    }

    const botao = el('btn-confirmar-modal');
    botao.disabled = true;
    botao.setAttribute('aria-busy', 'true');
    try {
        await requisicaoApi(`/admin/agencias/${encodeURIComponent(el('modal-agencia-id').value)}/ajustar-plano`, {
            method: 'POST',
            body: JSON.stringify({ plano_id: el('modal-select-plano').value, dias_extras: dias })
        });
        modalPlano.close();
        exibirFeedback('Plano atualizado.');
        carregarAgencias();
        carregarDashboard();
    } catch (erro) {
        const alerta = el('feedbackAjustePlano');
        alerta.replaceChildren(criarIcone('ph-fill ph-warning-circle'), criarElemento('span', null, `Erro ao ajustar o plano: ${erro.message}`));
        alerta.hidden = false;
    } finally {
        botao.disabled = false;
        botao.removeAttribute('aria-busy');
    }
});

el('formFiltrosAgencias').addEventListener('submit', (e) => {
    e.preventDefault();
    carregarAgencias();
});

/* ------------------------------------------------------------------ */
/* Início                                                              */
/* ------------------------------------------------------------------ */

carregarDashboard();
carregarRadares();
carregarAgencias();
