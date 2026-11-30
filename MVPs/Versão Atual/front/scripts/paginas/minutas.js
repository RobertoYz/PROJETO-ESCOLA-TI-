import {
    exigirStartupAtiva,
    obterUsuarioLogado,
    usuarioTemPermissao,
    obterStartupAtiva
} from '../servicos/servicoAutenticacao.js?v=20261212';
import { requisicaoApi } from '../servicos/api.js?v=20261212';
import { inicializarTema } from '../componentes/tema.js?v=20261212';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261212';
import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261212';

import { exibirModalConfirmacao } from '../componentes/modalGlobal.js?v=20261212';

inicializarTema();

await exigirStartupAtiva();

const usuario = obterUsuarioLogado();
if (usuario?.perfil_acesso === 'admin_global') {
    window.location.replace('admin-dashboard.html');
}

const TAMANHO_MINIMO_IDEIA = 15;

const el = (id) => document.getElementById(id);
const params = new URLSearchParams(window.location.search);
const editalIdUrl = params.get('edital');

const estado = {
    cards: [],
    cardAtual: null,
    versoes: [],
    minutaAtual: null,
    consumo: null,
    textoSalvo: ''
};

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

function criarBotao(classe, icone, rotulo, tag = 'button') {
    const botao = criarElemento(tag, classe);
    if (tag === 'button') botao.type = 'button';
    if (icone) botao.append(criarIcone(icone));
    botao.append(criarElemento('span', null, rotulo));
    return botao;
}

function exibirFeedback(mensagem, tipo = 'erro') {
    const alerta = el('feedbackMinutas');
    if (!alerta) return;
    alerta.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : (tipo === 'aviso' ? 'alerta-aviso' : 'alerta-sucesso')}`;
    alerta.replaceChildren(
        criarIcone(tipo === 'erro' ? 'ph-fill ph-warning-circle' : (tipo === 'aviso' ? 'ph-fill ph-warning' : 'ph-fill ph-check-circle')),
        criarElemento('span', null, mensagem)
    );
    alerta.hidden = false;
    alerta.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function ocultarFeedback() {
    const alerta = el('feedbackMinutas');
    if (alerta) alerta.hidden = true;
}

function formatarData(valor) {
    if (!valor) return '';
    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) return '';
    return data.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function extrairLista(resposta) {
    const dados = resposta?.dados ?? resposta?.data ?? resposta;
    if (Array.isArray(dados)) return dados;
    if (Array.isArray(dados?.data)) return dados.data;
    return [];
}

function rotuloStatus(status) {
    const mapa = { rascunho: 'Rascunho', revisao: 'Em revisão', aprovada: 'Aprovada', finalizada: 'Finalizada' };
    const chave = String(status || '').toLowerCase();
    return mapa[chave] || (chave ? chave.charAt(0).toUpperCase() + chave.slice(1) : 'Rascunho');
}

function tituloCard(card) {
    return card?.edital?.title || card?.title || 'Edital sem título';
}

function fonteCard(card) {
    return card?.edital?.fonte || card?.metadata?.fonte || 'Edital';
}

/* ------------------------------------------------------------------ */
/* Dados                                                               */
/* ------------------------------------------------------------------ */

async function carregarConsumo() {
    try {
        const resposta = await requisicaoApi('/minutas/consumo');
        estado.consumo = resposta?.dados || null;
    } catch (erro) {
        console.debug('Falha ao consultar cota de minutas:', erro);
        estado.consumo = null;
    }
    atualizarSelosCota();
}

function atualizarSelosCota() {
    const consumo = estado.consumo;
    ['seloCotaLista', 'seloCotaFluxo'].forEach((id) => {
        const selo = el(id);
        if (!selo) return;
        if (!consumo) {
            selo.textContent = 'Cota indisponível';
            selo.className = 'selo';
            return;
        }
        const disponiveis = Math.max(0, Number(consumo.limite || 0) - Number(consumo.usadas || 0));
        selo.replaceChildren(
            criarIcone('ph ph-sparkle'),
            criarElemento('span', null, `${disponiveis} de ${consumo.limite} minutas disponíveis no ciclo`)
        );
        selo.className = `selo ${consumo.atingiu_limite ? 'selo-erro' : (disponiveis <= 1 ? 'selo-aviso' : 'selo-primario')}`;
        if (consumo.ciclo_fim) {
            selo.title = `Plano ${consumo.plano_nome || ''} — o ciclo renova após ${new Date(`${consumo.ciclo_fim}T12:00:00`).toLocaleDateString('pt-BR')}`;
        }
    });

    const btnGerar = el('btnGerarMinuta');
    if (btnGerar && consumo?.atingiu_limite) {
        btnGerar.disabled = true;
        el('statusGeracao').textContent = `O limite de minutas do plano ${consumo.plano_nome || ''} foi atingido neste ciclo. Faça upgrade em Minha Assinatura para gerar mais.`;
    }
}

async function carregarCardsKanban() {
    const startupId = localStorage.getItem('startup_ativa_id');
    const resposta = await requisicaoApi(`/kanban${startupId ? `?startup_id=${encodeURIComponent(startupId)}` : ''}`);
    const colunas = resposta?.data?.columns || [];
    estado.cards = colunas.flatMap((coluna) => (coluna.cards || []).map((card) => ({ ...card, colunaTitulo: coluna.title })));
    return estado.cards;
}

async function carregarMinutas(editalId = null) {
    const startupId = localStorage.getItem('startup_ativa_id');
    const qs = new URLSearchParams();
    if (startupId) qs.append('startup_id', startupId);
    if (editalId) qs.append('edital_id', editalId);
    const versoes = [];
    let pagina = 1;
    let ultima;
    do {
        qs.set('page', pagina++);
        const resposta = await requisicaoApi('/minutas?' + qs);
        versoes.push(...extrairLista(resposta));
        ultima = resposta.dados?.last_page || 1;
    } while (pagina <= ultima);
    return versoes;
}

/* ------------------------------------------------------------------ */
/* Modo lista                                                          */
/* ------------------------------------------------------------------ */

function renderizarCarregamentoLista() {
    const lista = el('listaEditaisMinuta');
    lista.setAttribute('aria-busy', 'true');
    lista.replaceChildren(...Array.from({ length: 2 }, () => {
        const card = criarElemento('div', 'cartao minutas-card');
        card.setAttribute('aria-hidden', 'true');
        card.append(
            criarElemento('div', 'esqueleto esqueleto-titulo'),
            criarElemento('div', 'esqueleto esqueleto-linha')
        );
        return card;
    }));
}

function renderizarEstadoLista({ icone, titulo, texto, acoes = [], erro = false }) {
    const lista = el('listaEditaisMinuta');
    lista.removeAttribute('aria-busy');
    const bloco = criarElemento('div', erro ? 'estado estado-erro' : 'estado');
    const caixaIcone = criarElemento('div', 'estado-icone');
    caixaIcone.append(criarIcone(icone));
    const caixaAcoes = criarElemento('div', 'estado-acoes');
    caixaAcoes.append(...acoes);
    bloco.append(caixaIcone, criarElemento('p', 'estado-titulo', titulo), criarElemento('p', 'estado-texto', texto), caixaAcoes);
    lista.replaceChildren(bloco);
}

function criarCardMinuta(card, minutaMaisRecente) {
    const artigo = criarElemento('article', 'cartao minutas-card');
    const editalId = String(card.edital_id || card.edital?.id || '');
    const href = `minutas.html?edital=${encodeURIComponent(editalId)}`;

    const topo = criarElemento('div', 'minutas-card-topo');
    const selos = criarElemento('div', 'linha minutas-card-selos');
    selos.append(
        criarElemento('span', 'selo selo-primario', fonteCard(card)),
        criarElemento('span', 'selo', `Kanban: ${card.colunaTitulo || '—'}`)
    );
    if (minutaMaisRecente) {
        selos.append(criarElemento('span', 'selo selo-sucesso', `Minuta v${minutaMaisRecente.versao} · ${rotuloStatus(minutaMaisRecente.status)}`));
    } else {
        selos.append(criarElemento('span', 'selo selo-aviso', 'Sem minuta'));
    }
    topo.append(selos);

    const titulo = criarElemento('h2', 'minutas-card-titulo');
    const link = criarElemento('a', 'minutas-card-link', tituloCard(card));
    link.href = href;
    titulo.append(link);

    const rodape = criarElemento('div', 'minutas-card-rodape');
    const info = criarElemento('p', 'texto-apoio', minutaMaisRecente
        ? `Atualizada em ${formatarData(minutaMaisRecente.updated_at || minutaMaisRecente.created_at)} por ${minutaMaisRecente.autor_nome || 'Usuário'}`
        : 'Nenhuma proposta elaborada para este edital ainda.');
    const acao = minutaMaisRecente
        ? criarBotao('btn btn-sm', 'ph ph-pencil-simple', 'Abrir minuta', 'a')
        : criarBotao('btn btn-primario btn-sm', 'ph ph-sparkle', 'Elaborar minuta', 'a');
    acao.href = href;
    acao.setAttribute('aria-label', `${minutaMaisRecente ? 'Abrir minuta' : 'Elaborar minuta'} de ${tituloCard(card)}`);
    rodape.append(info, acao);

    artigo.append(topo, titulo, rodape);
    return artigo;
}

async function iniciarModoLista() {
    el('modoLista').hidden = false;
    el('modoFluxo').hidden = true;
    renderizarCarregamentoLista();

    try {
        const [todosCards, minutas] = await Promise.all([carregarCardsKanban(), carregarMinutas().catch(() => [])]);

        // A minuta é montada a partir do edital: cards criados à mão, sem edital, não entram na lista
        const cards = todosCards.filter((card) => card.edital_id || card.edital?.id);
        const semEdital = todosCards.length - cards.length;
        const aviso = el('avisoCardsSemEdital');
        aviso.hidden = semEdital === 0;
        aviso.textContent = semEdital === 1
            ? '1 card do Kanban não aparece aqui porque foi criado sem edital vinculado. A minuta é gerada a partir dos dados do edital.'
            : `${semEdital} cards do Kanban não aparecem aqui porque foram criados sem edital vinculado. A minuta é gerada a partir dos dados do edital.`;

        if (cards.length === 0) {
            const irRadar = criarBotao('btn btn-primario', 'ph ph-crosshair', 'Abrir Radar de Editais', 'a');
            irRadar.href = 'busca-editais.html';
            renderizarEstadoLista({
                icone: 'ph ph-kanban',
                titulo: 'Nenhum edital no Kanban desta startup',
                texto: semEdital
                    ? 'Os cards do Kanban desta startup foram criados sem edital. Envie editais do Radar para o Kanban para elaborar a minuta de cada um.'
                    : 'Envie editais do Radar para o Kanban. Eles aparecem aqui para você elaborar a minuta de cada um.',
                acoes: [irRadar]
            });
            return;
        }

        // Versão mais recente de cada edital
        const porEdital = new Map();
        minutas.forEach((m) => {
            const chave = String(m.edital_id);
            const atual = porEdital.get(chave);
            if (!atual || Number(m.versao || 0) > Number(atual.versao || 0)) porEdital.set(chave, m);
        });

        const lista = el('listaEditaisMinuta');
        lista.removeAttribute('aria-busy');
        lista.replaceChildren(...cards.map((card) => criarCardMinuta(card, porEdital.get(String(card.edital_id)))));
    } catch (erro) {
        console.error('Erro ao carregar minutas:', erro);
        const tentar = criarBotao('btn', 'ph ph-arrow-clockwise', 'Tentar novamente');
        tentar.addEventListener('click', iniciarModoLista);
        renderizarEstadoLista({
            icone: 'ph ph-cloud-slash',
            titulo: 'Não foi possível carregar os editais',
            texto: erro.message || 'Verifique sua conexão e tente novamente.',
            acoes: [tentar],
            erro: true
        });
    }
}

/* ------------------------------------------------------------------ */
/* Modo fluxo (um edital)                                              */
/* ------------------------------------------------------------------ */

function marcarEtapa(numero) {
    [1, 2, 3].forEach((n) => {
        const etapa = el(`etapa${n}`);
        if (!etapa) return;
        etapa.classList.toggle('etapa-concluida', n < numero);
        if (n === numero) etapa.setAttribute('aria-current', 'step');
        else etapa.removeAttribute('aria-current');
    });
}

function mostrarEtapaIdeia({ podeCancelar = false } = {}) {
    marcarEtapa(2);
    el('formIdeia').hidden = false;
    el('blocoRevisao').hidden = true;
    el('btnCancelarIdeia').hidden = !podeCancelar;
    el('inputIdeia').focus();
}

function mostrarEtapaRevisao() {
    marcarEtapa(3);
    el('formIdeia').hidden = true;
    el('blocoRevisao').hidden = false;
}

function renderizarMinuta(minuta) {
    estado.minutaAtual = minuta;
    el('txtMinuta').value = minuta.conteudo_gerado || '';
    estado.textoSalvo = el('txtMinuta').value;
    el('btnSalvarMinuta').disabled = true;
    el('erroEditor').hidden = true;
    el('txtMinuta').removeAttribute('aria-invalid');

    const partes = [`Versão ${minuta.versao}`, rotuloStatus(minuta.status)];
    if (minuta.autor_nome) partes.push(`por ${minuta.autor_nome}`);
    const data = formatarData(minuta.updated_at || minuta.created_at);
    if (data) partes.push(data);
    el('metaMinuta').textContent = partes.join(' · ');

    atualizarAcoesEditor();
    renderizarVersoes();
    mostrarEtapaRevisao();
}

function renderizarVersoes() {
    const lista = el('listaVersoes');
    const versoes = [...estado.versoes].sort((a, b) => Number(b.versao || 0) - Number(a.versao || 0));
    if (versoes.length === 0) {
        lista.replaceChildren(criarElemento('li', 'texto-apoio', 'Nenhuma versão salva ainda.'));
        return;
    }
    lista.replaceChildren(...versoes.map((versao) => {
        const item = criarElemento('li', 'minutas-versao');
        const atual = String(versao.id) === String(estado.minutaAtual?.id);
        const textos = criarElemento('div', 'minutas-versao-textos');
        textos.append(
            criarElemento('strong', null, `Versão ${versao.versao}${atual ? ' (aberta)' : ''}`),
            criarElemento('span', 'texto-apoio', `${rotuloStatus(versao.status)} · ${formatarData(versao.updated_at || versao.created_at)} · ${versao.autor_nome || 'Usuário'}`)
        );
        item.append(textos);
        if (!atual) {
            const abrir = criarBotao('btn btn-sm', 'ph ph-eye', 'Abrir');
            abrir.setAttribute('aria-label', `Abrir versão ${versao.versao}`);
            abrir.addEventListener('click', () => {
                if (!confirmarDescarte()) return;
                renderizarMinuta(versao);
                el('txtMinuta').focus();
            });
            item.append(abrir);
        } else {
            item.classList.add('minutas-versao-atual');
        }
        if (usuarioTemPermissao('minutas.gerenciar')) {
            const excluir = criarBotao('btn btn-perigo', 'ph ph-trash', 'Excluir');
            excluir.setAttribute('aria-label', 'Excluir versão ' + versao.versao);
            excluir.disabled = versoes.length === 1;
            if (excluir.disabled) textos.append(criarElemento('span', 'texto-apoio', 'A única versão restante deve ser preservada.'));
            excluir.addEventListener('click', () => excluirVersao(versao, excluir));
            item.append(excluir);
        }
        return item;
    }));
}

function atualizarAcoesEditor() {
    const alterado = textoFoiAlterado();
    el('avisoExportacao').hidden = !alterado;
    el('btnSalvarMinuta').disabled = !alterado || !usuarioTemPermissao('minutas.gerenciar') || el('btnSalvarMinuta').hasAttribute('aria-busy');
    for (const id of ['btnBaixarWord', 'btnBaixarPdf']) {
        const botao = el(id);
        botao.disabled = alterado || !estado.minutaAtual || botao.hasAttribute('aria-busy');
        botao.setAttribute('aria-disabled', String(botao.disabled));
    }
}

async function baixarVersao(formato, botao) {
    if (botao.disabled || textoFoiAlterado()) return;
    const rotulo = botao.querySelector('span');
    const original = rotulo.textContent;
    botao.setAttribute('aria-busy', 'true');
    atualizarAcoesEditor();
    rotulo.textContent = 'Preparando arquivo…';
    try {
        const resposta = await requisicaoApi('/minutas/' + estado.minutaAtual.id + '/exportar-' + formato, { respostaArquivo: true });
        const nome = resposta.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/i)?.[1] || 'Minuta.' + formato;
        const url = URL.createObjectURL(await resposta.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = nome;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (erro) {
        exibirFeedback(erro.message || 'Não foi possível preparar o arquivo.');
    } finally {
        rotulo.textContent = original;
        botao.removeAttribute('aria-busy');
        atualizarAcoesEditor();
    }
}

async function excluirVersao(versao, botao) {
    const aberta = versao.id === estado.minutaAtual?.id;
    if (aberta && !confirmarDescarte()) return;
    if (!await exibirModalConfirmacao({ titulo: 'Excluir versão ' + versao.versao + '?', mensagem: 'O crédito utilizado pela IA permanecerá contabilizado.', textoConfirmar: 'Excluir', icone: 'ph-trash' })) return;
    botao.disabled = true;
    botao.setAttribute('aria-busy', 'true');
    el('blocoRevisao').inert = true;
    el('listaVersoes').inert = true;
    try {
        await requisicaoApi('/minutas/' + versao.id, { method: 'DELETE' });
        estado.versoes = estado.versoes.filter(v => v.id !== versao.id);
        if (aberta) renderizarMinuta(estado.versoes.reduce((a, b) => a.versao > b.versao ? a : b));
        else renderizarVersoes();
        await carregarConsumo();
        exibirFeedback('Versão excluída.', 'sucesso');
    } catch (erro) {
        exibirFeedback(erro.message || 'Não foi possível excluir a versão.');
    } finally {
        el('blocoRevisao').inert = false;
        el('listaVersoes').inert = false;
        botao.disabled = false;
        botao.removeAttribute('aria-busy');
    }
}

function textoFoiAlterado() {
    return el('txtMinuta').value !== estado.textoSalvo;
}

function confirmarDescarte() {
    // eslint-disable-next-line no-alert
    return !textoFoiAlterado() || window.confirm('Há alterações não salvas no texto. Deseja descartá-las?');
}

async function iniciarModoFluxo(editalId) {
    el('modoLista').hidden = true;
    el('modoFluxo').hidden = false;

    const startup = obterStartupAtiva();
    el('startupEditalMinuta').textContent = startup?.nome ? `Startup: ${startup.nome}` : '';

    try {
        const [cards, versoes] = await Promise.all([carregarCardsKanban(), carregarMinutas(editalId)]);
        estado.cardAtual = cards.find((c) => String(c.edital_id) === String(editalId)) || null;
        estado.versoes = versoes.filter((v) => String(v.edital_id) === String(editalId));

        if (!estado.cardAtual) {
            exibirFeedback('Este edital não está no Kanban da startup selecionada. Envie-o pelo Radar de Editais para elaborar a minuta.', 'aviso');
            el('tituloEditalMinuta').textContent = 'Edital não encontrado no Kanban';
            el('formIdeia').hidden = true;
            el('blocoRevisao').hidden = true;
            return;
        }

        const titulo = tituloCard(estado.cardAtual);
        el('tituloEditalMinuta').textContent = titulo;
        document.title = `Minuta: ${titulo} — Anjo Nexus`;
        el('selosEditalMinuta').replaceChildren(
            criarElemento('span', 'selo selo-primario', fonteCard(estado.cardAtual)),
            criarElemento('span', 'selo', `Kanban: ${estado.cardAtual.colunaTitulo || '—'}`)
        );

        const maisRecente = [...estado.versoes].sort((a, b) => Number(b.versao || 0) - Number(a.versao || 0))[0];
        if (maisRecente) {
            renderizarMinuta(maisRecente);
        } else {
            mostrarEtapaIdeia();
        }
    } catch (erro) {
        console.error('Erro ao carregar o edital da minuta:', erro);
        el('tituloEditalMinuta').textContent = 'Não foi possível carregar';
        exibirFeedback(erro.message || 'Falha ao carregar o edital. Tente novamente.');
    }
}

function validarIdeia() {
    const campo = el('inputIdeia');
    const erro = el('erroIdeia');
    const texto = campo.value.trim();
    let mensagem = '';
    if (!texto) mensagem = 'Descreva a ideia do projeto.';
    else if (texto.length < TAMANHO_MINIMO_IDEIA) mensagem = `Escreva pelo menos ${TAMANHO_MINIMO_IDEIA} caracteres (faltam ${TAMANHO_MINIMO_IDEIA - texto.length}).`;

    if (mensagem) {
        erro.textContent = mensagem;
        erro.hidden = false;
        campo.setAttribute('aria-invalid', 'true');
        campo.focus();
        return false;
    }
    erro.hidden = true;
    campo.removeAttribute('aria-invalid');
    return true;
}

async function gerarMinuta(evento) {
    evento.preventDefault();
    ocultarFeedback();
    if (!validarIdeia()) return;

    const botao = el('btnGerarMinuta');
    const rotulo = botao.querySelector('span');
    const status = el('statusGeracao');
    botao.disabled = true;
    botao.setAttribute('aria-busy', 'true');
    rotulo.textContent = 'Gerando minuta…';
    status.textContent = 'A IA está lendo o edital e o perfil da startup. Isso pode levar até 1 minuto — não feche a página.';

    try {
        const resposta = await requisicaoApi('/minutas/gerar', {
            method: 'POST',
            body: JSON.stringify({
                startup_id: localStorage.getItem('startup_ativa_id'),
                edital_id: estado.cardAtual?.edital_id,
                ideia_projeto: el('inputIdeia').value.trim()
            })
        });
        if (resposta?.consumo) {
            estado.consumo = { ...(estado.consumo || {}), ...resposta.consumo };
            atualizarSelosCota();
        }
        const minuta = resposta?.dados;
        if (!minuta) throw new Error('A IA não retornou a minuta. Tente novamente.');
        estado.versoes = [minuta, ...estado.versoes.filter((v) => String(v.id) !== String(minuta.id))];
        status.textContent = '';
        el('inputIdeia').value = '';
        atualizarContadorIdeia();
        renderizarMinuta(minuta);
        exibirFeedback(`Minuta gerada e salva como versão ${minuta.versao}.`, 'sucesso');
    } catch (erro) {
        console.error(erro);
        status.textContent = '';
        exibirFeedback(erro.message || 'Falha ao gerar a minuta. Tente novamente.');
        carregarConsumo();
    } finally {
        botao.removeAttribute('aria-busy');
        rotulo.textContent = 'Gerar minuta com IA';
        botao.disabled = Boolean(estado.consumo?.atingiu_limite);
    }
}

async function salvarMinuta() {
    if (!estado.minutaAtual) return;
    const campo = el('txtMinuta');
    const erro = el('erroEditor');
    if (!campo.value.trim()) {
        erro.textContent = 'O texto da proposta não pode ficar vazio.';
        erro.hidden = false;
        campo.setAttribute('aria-invalid', 'true');
        campo.focus();
        return;
    }

    const botao = el('btnSalvarMinuta');
    campo.readOnly = true;
    el('listaVersoes').inert = true;
    el('btnNovaVersaoIa').disabled = true;
    botao.disabled = true;
    botao.setAttribute('aria-busy', 'true');
    try {
        const resposta = await requisicaoApi(`/minutas/${encodeURIComponent(estado.minutaAtual.id)}`, {
            method: 'PUT',
            body: JSON.stringify({ conteudo_gerado: campo.value })
        });
        const nova = resposta?.dados;
        if (nova) {
            estado.versoes = [nova, ...estado.versoes.filter((v) => String(v.id) !== String(nova.id))];
            renderizarMinuta(nova);
        } else {
            estado.textoSalvo = campo.value;
        }
        await carregarConsumo();
        exibirFeedback(resposta?.message || 'Nova versão salva.', 'sucesso');
    } catch (falha) {
        console.error(falha);
        exibirFeedback(falha.message || 'Não foi possível salvar a minuta.');
        botao.disabled = false;
    } finally {
        botao.removeAttribute('aria-busy');
        campo.readOnly = false;
        el('listaVersoes').inert = false;
        el('btnNovaVersaoIa').disabled = false;
        atualizarAcoesEditor();
    }
}

async function copiarMinuta() {
    const texto = el('txtMinuta').value;
    if (!texto) return;
    const botao = el('btnCopiarMinuta');
    const rotulo = botao.querySelector('span');
    try {
        await navigator.clipboard.writeText(texto);
        rotulo.textContent = 'Copiado!';
    } catch (_) {
        el('txtMinuta').select();
        rotulo.textContent = 'Selecionado — use Ctrl+C';
    }
    setTimeout(() => { rotulo.textContent = 'Copiar texto'; }, 2500);
}

function atualizarContadorIdeia() {
    el('contadorIdeia').textContent = String(el('inputIdeia').value.trim().length);
}

function configurarEventosFluxo() {
    el('formIdeia').addEventListener('submit', gerarMinuta);
    el('inputIdeia').addEventListener('input', () => {
        atualizarContadorIdeia();
        if (!el('erroIdeia').hidden) validarIdeia();
    });
    el('btnCancelarIdeia').addEventListener('click', () => mostrarEtapaRevisao());
    el('btnNovaVersaoIa').addEventListener('click', () => {
        if (!confirmarDescarte()) return;
        el('txtMinuta').value = estado.textoSalvo;
        atualizarAcoesEditor();
        mostrarEtapaIdeia({ podeCancelar: true });
    });
    el('txtMinuta').addEventListener('input', () => {
        atualizarAcoesEditor();
        if (!el('erroEditor').hidden && el('txtMinuta').value.trim()) {
            el('erroEditor').hidden = true;
            el('txtMinuta').removeAttribute('aria-invalid');
        }
    });
    el('btnBaixarWord').addEventListener('click', e => baixarVersao('docx', e.currentTarget));
    el('btnBaixarPdf').addEventListener('click', e => baixarVersao('pdf', e.currentTarget));
    el('btnSalvarMinuta').addEventListener('click', salvarMinuta);
    el('btnCopiarMinuta').addEventListener('click', copiarMinuta);

    window.addEventListener('beforeunload', (e) => {
        if (!el('blocoRevisao').hidden && textoFoiAlterado()) {
            e.preventDefault();
            e.returnValue = '';
        }
    });
}

/* ------------------------------------------------------------------ */
/* Início                                                              */
/* ------------------------------------------------------------------ */

inicializarSidebarGlobal('minutas');
inicializarSeletorGlobal('container-seletor-global', {
    onTrocarStartup: () => {
        // Trocar de startup muda o Kanban: volta para a lista
        window.location.href = 'minutas.html';
    }
});

carregarConsumo();

if (editalIdUrl) {
    configurarEventosFluxo();
    iniciarModoFluxo(editalIdUrl);
} else {
    iniciarModoLista();
}
