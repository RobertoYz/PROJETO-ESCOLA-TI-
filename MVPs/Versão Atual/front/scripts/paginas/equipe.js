import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261202';
import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261202';
import { inicializarTema } from '../componentes/tema.js?v=20261202';
import {
    usuarioEstaAutenticado,
    obterUsuarioLogado,
    usuarioEhTitular,
    usuarioTemPermissao
} from '../servicos/servicoAutenticacao.js?v=20261202';
import {
    listarEquipeConsultoria,
    alternarStatusMembro,
    reenviarConviteMembro,
    removerMembroEquipe
} from '../servicos/servicoEquipe.js?v=20261202';

inicializarTema();

if (!usuarioEstaAutenticado()) {
    window.location.href = 'login.html';
}

const usuarioLogado = obterUsuarioLogado();
if (usuarioLogado?.perfil_acesso === 'admin_global') {
    window.location.replace('admin-dashboard.html');
}

const el = (id) => document.getElementById(id);

const containerListaMembros = el('containerListaMembros');
const alertaFeedbackEquipe = el('alertaFeedbackEquipe');
const btnConvidar = el('btnAbrirModalConvidar');
const modalCredenciais = el('modalCredenciaisConvite');
const modalRemocao = el('modalConfirmarRemocao');
const btnExecutarRemocao = el('btnExecutarRemocaoMembro');

let estadoEquipe = {
    membros: [],
    ator: { is_owner: false, permissoes: [] },
    cota_equipe: null
};
let membroParaRemover = null;

const LABELS_PERMISSOES = {
    'startups.criar_editar': 'Criar e editar startups',
    'startups.excluir': 'Excluir startups',
    'kanban.gerenciar': 'Gerenciar Kanban',
    'minutas.gerenciar': 'Gerar minutas com IA',
    'equipe.gerenciar': 'Gerenciar equipe',
    'assinatura.gerenciar': 'Assinatura e faturamento'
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

function criarBotao(classe, icone, rotulo) {
    const botao = criarElemento('button', classe);
    botao.type = 'button';
    botao.append(criarIcone(icone), criarElemento('span', null, rotulo));
    return botao;
}

function criarSelo(classe, icone, texto) {
    const selo = criarElemento('span', classe);
    if (icone) selo.append(criarIcone(icone));
    selo.append(criarElemento('span', null, texto));
    return selo;
}

function exibirFeedbackGlobal(mensagem, tipo = 'sucesso') {
    if (!alertaFeedbackEquipe) return;
    alertaFeedbackEquipe.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : 'alerta-sucesso'}`;
    alertaFeedbackEquipe.replaceChildren(
        criarIcone(tipo === 'erro' ? 'ph-fill ph-warning-circle' : 'ph-fill ph-check-circle'),
        criarElemento('span', null, mensagem)
    );
    alertaFeedbackEquipe.hidden = false;
    alertaFeedbackEquipe.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function ocultarFeedbackGlobal() {
    if (alertaFeedbackEquipe) alertaFeedbackEquipe.hidden = true;
}

function obterIniciais(nome) {
    const partes = String(nome || 'US').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
}

async function copiarComRetorno(botao, texto, rotuloOk) {
    const rotulo = botao.querySelector('span');
    const original = rotulo?.textContent;
    try {
        await navigator.clipboard.writeText(String(texto));
        if (rotulo) rotulo.textContent = rotuloOk;
        else botao.setAttribute('aria-label', rotuloOk);
    } catch (_) {
        if (rotulo) rotulo.textContent = 'Não foi possível copiar';
    }
    setTimeout(() => {
        if (rotulo) rotulo.textContent = original;
    }, 2000);
}

/* ------------------------------------------------------------------ */
/* Membros                                                             */
/* ------------------------------------------------------------------ */

function seloStatus(membro) {
    if (membro.is_owner) return criarSelo('selo selo-primario', 'ph-fill ph-crown-simple', 'Titular');
    if (membro.status === 'pendente') return criarSelo('selo selo-aviso', 'ph ph-hourglass-medium', 'Convite pendente');
    if (membro.status === 'inativo') return criarSelo('selo', 'ph ph-pause-circle', 'Inativo');
    return criarSelo('selo selo-sucesso', 'ph-fill ph-circle', 'Ativo');
}

function criarListaPermissoes(membro) {
    const lista = criarElemento('ul', 'equipe-permissoes');
    lista.setAttribute('aria-label', 'Permissões');
    const adicionar = (texto, classe = 'selo') => {
        const item = criarElemento('li');
        item.append(criarElemento('span', classe, texto));
        lista.append(item);
    };
    const permissoes = Array.isArray(membro.permissoes) ? membro.permissoes : [];
    if (membro.is_owner) {
        adicionar('Acesso total');
        adicionar('Responsável pela assinatura', 'selo selo-primario');
    } else if (permissoes.length === 0) {
        adicionar('Somente visualização');
    } else {
        permissoes.forEach((codigo) => adicionar(LABELS_PERMISSOES[codigo] || codigo));
    }
    return lista;
}

function criarBlocoConvite(membro) {
    if (membro.status !== 'pendente') return null;

    if (membro.codigo_ativacao && membro.link_convite) {
        const bloco = criarElemento('div', 'equipe-convite');
        bloco.append(criarIcone('ph ph-key'), criarElemento('span', null, 'Código do convite:'));
        const valor = criarElemento('span', 'equipe-convite-pin', '••••••');
        valor.setAttribute('aria-live', 'polite');

        const btnVer = criarBotao('btn btn-fantasma btn-sm', 'ph ph-eye', 'Mostrar');
        btnVer.setAttribute('aria-pressed', 'false');
        btnVer.addEventListener('click', () => {
            const visivel = btnVer.getAttribute('aria-pressed') === 'true';
            valor.textContent = visivel ? '••••••' : String(membro.codigo_ativacao);
            btnVer.setAttribute('aria-pressed', String(!visivel));
            btnVer.replaceChildren(criarIcone(visivel ? 'ph ph-eye' : 'ph ph-eye-slash'), criarElemento('span', null, visivel ? 'Mostrar' : 'Ocultar'));
        });

        const btnCopiarPin = criarBotao('btn btn-sm', 'ph ph-copy', 'Copiar código');
        btnCopiarPin.addEventListener('click', () => copiarComRetorno(btnCopiarPin, membro.codigo_ativacao, 'Código copiado'));
        const btnCopiarLink = criarBotao('btn btn-sm', 'ph ph-link', 'Copiar link');
        btnCopiarLink.addEventListener('click', () => copiarComRetorno(btnCopiarLink, membro.link_convite, 'Link copiado'));

        bloco.append(valor, btnVer, btnCopiarPin, btnCopiarLink);
        return bloco;
    }

    if (membro.pode_gerenciar && membro.convite_expirado) {
        const aviso = criarElemento('div', 'alerta alerta-aviso');
        aviso.append(
            criarIcone('ph-fill ph-warning'),
            criarElemento('span', null, 'Convite expirado ou bloqueado por tentativas erradas. Use "Reenviar convite" para gerar um novo código.')
        );
        return aviso;
    }
    return null;
}

function criarCardMembro(membro) {
    const card = criarElemento('article', `cartao equipe-membro${membro.is_owner ? ' equipe-membro-titular' : ''}`);

    const topo = criarElemento('div', 'equipe-membro-topo');
    const avatar = criarElemento('span', 'avatar avatar-lg', obterIniciais(membro.name));
    avatar.setAttribute('aria-hidden', 'true');

    const textos = criarElemento('div', 'equipe-membro-textos');
    const linhaNome = criarElemento('div', 'equipe-membro-nome-linha');
    linhaNome.append(criarElemento('h2', 'equipe-membro-nome', membro.name || 'Usuário'), seloStatus(membro));
    textos.append(linhaNome, criarElemento('span', 'equipe-membro-email', membro.email || ''), criarListaPermissoes(membro));

    const convite = criarBlocoConvite(membro);
    if (convite) textos.append(convite);

    topo.append(avatar, textos);
    card.append(topo);

    if (!membro.is_owner && membro.pode_gerenciar) {
        const acoes = criarElemento('div', 'equipe-membro-acoes');

        const btnPermissoes = criarBotao('btn btn-sm', 'ph ph-sliders-horizontal', 'Permissões');
        btnPermissoes.setAttribute('aria-label', `Editar permissões de ${membro.name}`);
        btnPermissoes.addEventListener('click', () => abrirPaginaPermissoes(membro));
        acoes.append(btnPermissoes);

        if (membro.status === 'pendente') {
            const btnReenviar = criarBotao('btn btn-sm', 'ph ph-paper-plane-tilt', 'Reenviar convite');
            btnReenviar.addEventListener('click', () => acionarReenvioConvite(membro, btnReenviar));
            acoes.append(btnReenviar);
        } else {
            const inativo = membro.status === 'inativo';
            const btnStatus = criarBotao('btn btn-sm', inativo ? 'ph ph-play-circle' : 'ph ph-pause-circle', inativo ? 'Reativar' : 'Desativar');
            btnStatus.addEventListener('click', () => acionarAlternanciaStatus(membro, btnStatus));
            acoes.append(btnStatus);
        }

        const btnRemover = criarBotao('btn btn-sm btn-perigo-contorno', 'ph ph-trash', membro.status === 'pendente' ? 'Cancelar convite' : 'Remover');
        btnRemover.addEventListener('click', () => abrirModalConfirmarRemocao(membro));
        acoes.append(btnRemover);

        card.append(acoes);
    }
    return card;
}

function renderizarMembros() {
    if (!containerListaMembros) return;
    containerListaMembros.removeAttribute('aria-busy');
    const lista = estadoEquipe.membros || [];
    if (lista.length === 0) {
        const vazio = criarElemento('div', 'estado');
        const icone = criarElemento('div', 'estado-icone');
        icone.append(criarIcone('ph ph-users-three'));
        vazio.append(icone, criarElemento('p', 'estado-titulo', 'Nenhum membro na equipe'), criarElemento('p', 'estado-texto', 'Convide usuários para dividir o trabalho com você.'));
        containerListaMembros.replaceChildren(vazio);
        return;
    }
    containerListaMembros.replaceChildren(...lista.map(criarCardMembro));
}

function renderizarCarregamento() {
    if (!containerListaMembros) return;
    containerListaMembros.setAttribute('aria-busy', 'true');
    containerListaMembros.replaceChildren(...Array.from({ length: 2 }, () => {
        const card = criarElemento('div', 'cartao equipe-membro');
        card.setAttribute('aria-hidden', 'true');
        card.append(criarElemento('div', 'esqueleto esqueleto-titulo'), criarElemento('div', 'esqueleto esqueleto-linha'));
        return card;
    }));
}

/* ------------------------------------------------------------------ */
/* Cota do plano                                                       */
/* ------------------------------------------------------------------ */

function renderizarCotaEquipe() {
    const cota = estadoEquipe.cota_equipe;
    const card = el('cardCotaEquipe');
    const banner = el('bannerLimiteEquipe');
    if (!cota) {
        card.hidden = true;
        banner.hidden = true;
        return;
    }

    card.hidden = false;
    el('cotaPlanoNome').textContent = cota.plano_nome || 'Standard';
    el('cotaMetricaAtivos').textContent = `${cota.ativos || 0} ativo(s)`;
    el('cotaMetricaPendentes').textContent = `${cota.pendentes || 0} pendente(s)`;
    el('cotaMetricaInativos').textContent = `${cota.inativos || 0} inativo(s)`;

    const atingiu = Boolean(cota.atingiu_limite);
    const barra = el('cotaBarraProgresso');
    const contador = el('cotaEquipeContador');

    if (cota.ilimitado) {
        contador.textContent = `${cota.usados || 0} · ilimitado`;
        barra.style.width = '100%';
        barra.classList.remove('atencao', 'critico');
    } else {
        const limite = Number(cota.limite || 1);
        const usados = Number(cota.usados || 0);
        const percentual = Math.min(100, Math.round((usados / limite) * 100));
        contador.textContent = `${usados} de ${limite} vagas usadas`;
        barra.style.width = `${percentual}%`;
        barra.classList.toggle('critico', atingiu);
        barra.classList.toggle('atencao', !atingiu && percentual >= 80);
    }
    contador.className = `selo numerico ${atingiu ? 'selo-erro' : ''}`;

    const atorEhOwner = Boolean(estadoEquipe.ator?.is_owner);
    btnConvidar.disabled = atingiu;
    btnConvidar.title = atingiu ? 'Limite de vagas do plano atingido' : '';

    banner.hidden = !atingiu;
    if (atingiu) {
        el('bannerLimiteTitulo').textContent = `As ${cota.limite} vagas do plano ${cota.plano_nome || ''} estão ocupadas`;
        el('bannerLimiteDescricao').textContent = atorEhOwner
            ? 'Desative um usuário ou faça upgrade do plano para convidar novas pessoas.'
            : 'Desative um usuário ou peça ao titular para fazer upgrade do plano.';
        el('btnUpgradePlanoEquipe').hidden = !atorEhOwner;
    }
}

async function carregarEquipe() {
    ocultarFeedbackGlobal();
    try {
        const dados = await listarEquipeConsultoria();
        estadoEquipe = {
            membros: dados.membros || [],
            ator: dados.ator || { is_owner: usuarioEhTitular(), permissoes: [] },
            cota_equipe: dados.cota_equipe || null
        };
        renderizarCotaEquipe();
        renderizarMembros();
    } catch (erro) {
        if (erro.status === 403) {
            window.location.href = 'inicio.html';
            return;
        }
        containerListaMembros?.replaceChildren();
        exibirFeedbackGlobal(erro.message || 'Não foi possível carregar a equipe.', 'erro');
    }
}

/* ------------------------------------------------------------------ */
/* Ações                                                               */
/* ------------------------------------------------------------------ */

function abrirPaginaPermissoes(membro) {
    try {
        sessionStorage.setItem('equipe_membro_edicao_cache_v1', JSON.stringify(membro));
    } catch (_) {}
    window.location.href = `permissoes-usuario.html?id=${encodeURIComponent(membro.id)}`;
}

function abrirConvite() {
    if (estadoEquipe.cota_equipe?.atingiu_limite) {
        exibirFeedbackGlobal('Todas as vagas do plano estão ocupadas. Desative um usuário ou faça upgrade.', 'erro');
        return;
    }
    window.location.href = 'convidar-usuario.html';
}

function exibirModalCredenciais({ nome, codigo_ativacao: codigo, link_convite: link }) {
    el('nomeConvidadoCredenciais').textContent = nome || 'o usuário convidado';
    el('valorCodigoPinConvite').textContent = codigo || '------';
    el('inputLinkConviteGerado').value = link || '';
    modalCredenciais.showModal();
}

async function executarComBotao(botao, textoProgresso, acao) {
    const rotulo = botao.querySelector('span');
    const original = rotulo.textContent;
    botao.disabled = true;
    botao.setAttribute('aria-busy', 'true');
    rotulo.textContent = textoProgresso;
    try {
        await acao();
    } finally {
        botao.disabled = false;
        botao.removeAttribute('aria-busy');
        rotulo.textContent = original;
    }
}

async function acionarReenvioConvite(membro, botao) {
    ocultarFeedbackGlobal();
    await executarComBotao(botao, 'Gerando…', async () => {
        try {
            const resposta = await reenviarConviteMembro(membro.id);
            await carregarEquipe();
            exibirModalCredenciais({ nome: membro.name, codigo_ativacao: resposta.codigo_ativacao, link_convite: resposta.link_convite });
        } catch (erro) {
            exibirFeedbackGlobal(erro.message || 'Falha ao reenviar o convite.', 'erro');
        }
    });
}

async function acionarAlternanciaStatus(membro, botao) {
    ocultarFeedbackGlobal();
    const novoStatus = membro.status === 'inativo' ? 'ativo' : 'inativo';
    await executarComBotao(botao, 'Aguarde…', async () => {
        try {
            const resposta = await alternarStatusMembro(membro.id, novoStatus);
            await carregarEquipe();
            exibirFeedbackGlobal(resposta.message || 'Status atualizado.', 'sucesso');
        } catch (erro) {
            exibirFeedbackGlobal(erro.message || 'Falha ao alterar o status do usuário.', 'erro');
        }
    });
}

function abrirModalConfirmarRemocao(membro) {
    membroParaRemover = membro;
    const texto = el('textoConfirmarRemocaoMembro');
    const identificacao = criarElemento('strong', null, `${membro.name} (${membro.email})`);
    if (membro.status === 'pendente') {
        el('tituloModalConfirmarRemocao').textContent = 'Cancelar convite?';
        el('subtituloModalConfirmarRemocao').textContent = 'O link e o código deixam de funcionar na hora.';
        const p = criarElemento('p');
        p.append('O convite enviado para ', identificacao, ' será cancelado.');
        texto.replaceChildren(p);
    } else {
        el('tituloModalConfirmarRemocao').textContent = 'Remover usuário?';
        el('subtituloModalConfirmarRemocao').textContent = 'O acesso é encerrado na hora.';
        const p1 = criarElemento('p');
        p1.append(identificacao, ' perde o acesso e todas as sessões abertas são encerradas.');
        const p2 = criarElemento('p', null, 'Startups, cards do Kanban e minutas feitos por essa pessoa continuam na conta.');
        texto.replaceChildren(p1, p2);
    }
    modalRemocao.showModal();
    el('btnCancelarModalConfirmarRemocao').focus();
}

function fecharModalConfirmarRemocao() {
    membroParaRemover = null;
    modalRemocao.close();
}

btnExecutarRemocao.addEventListener('click', async () => {
    if (!membroParaRemover || btnExecutarRemocao.disabled) return;
    const membro = membroParaRemover;
    await executarComBotao(btnExecutarRemocao, 'Removendo…', async () => {
        try {
            const resposta = await removerMembroEquipe(membro.id);
            fecharModalConfirmarRemocao();
            await carregarEquipe();
            exibirFeedbackGlobal(resposta.message || 'Usuário removido.', 'sucesso');
        } catch (erro) {
            fecharModalConfirmarRemocao();
            exibirFeedbackGlobal(erro.message || 'Não foi possível remover o usuário.', 'erro');
        }
    });
});

btnConvidar.addEventListener('click', abrirConvite);
el('btnFecharModalConfirmarRemocao').addEventListener('click', fecharModalConfirmarRemocao);
el('btnCancelarModalConfirmarRemocao').addEventListener('click', fecharModalConfirmarRemocao);
el('btnFecharModalCredenciaisConvite').addEventListener('click', () => modalCredenciais.close());
el('btnConcluirModalCredenciais').addEventListener('click', () => modalCredenciais.close());
el('btnCopiarCodigoPin').addEventListener('click', (e) => copiarComRetorno(e.currentTarget, el('valorCodigoPinConvite').textContent.trim(), 'Código copiado'));
el('btnCopiarLinkConvite').addEventListener('click', (e) => copiarComRetorno(e.currentTarget, el('inputLinkConviteGerado').value, 'Link copiado'));

/* ------------------------------------------------------------------ */
/* Início                                                              */
/* ------------------------------------------------------------------ */

function iniciar() {
    const usuario = obterUsuarioLogado();
    if (usuario && !usuarioEhTitular(usuario) && !usuarioTemPermissao('equipe.gerenciar', usuario)) {
        window.location.href = 'inicio.html';
        return;
    }

    inicializarSidebarGlobal('equipe');
    inicializarSeletorGlobal('container-seletor-global');

    const msgFlash = sessionStorage.getItem('equipe_feedback_flash');
    renderizarCarregamento();
    carregarEquipe().then(() => {
        if (msgFlash) {
            sessionStorage.removeItem('equipe_feedback_flash');
            exibirFeedbackGlobal(msgFlash, 'sucesso');
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
} else {
    iniciar();
}
