import {
    usuarioEstaAutenticado,
    obterUsuarioLogado,
    usuarioEhTitular,
    usuarioTemPermissao
} from '../servicos/servicoAutenticacao.js?v=20261216';
import {
    listarEquipeConsultoria,
    atualizarPermissoesMembro
} from '../servicos/servicoEquipe.js?v=20261216';
import { inicializarTema } from '../componentes/tema.js?v=20261216';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261216';
import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261216';

inicializarTema();

if (!usuarioEstaAutenticado()) {
    window.location.href = 'login.html';
}

const usuarioLogado = obterUsuarioLogado();
if (usuarioLogado?.perfil_acesso === 'admin_global') {
    window.location.replace('admin-dashboard.html');
}
if (usuarioLogado && !usuarioEhTitular(usuarioLogado) && !usuarioTemPermissao('equipe.gerenciar', usuarioLogado)) {
    window.location.href = 'inicio.html';
}

const CHAVE_CACHE_MEMBRO = 'equipe_membro_edicao_cache_v1';

inicializarSidebarGlobal('equipe');
inicializarSeletorGlobal('container-seletor-global');

const paramsUrl = new URLSearchParams(window.location.search);
const membroIdParam = paramsUrl.get('id');

const tituloPagina = document.getElementById('tituloPermissoesUsuario');
const subtituloPagina = document.getElementById('subtituloPermissoesUsuario');
const nomeCartao = document.getElementById('titulo-cartao-permissoes');
const emailCartao = document.getElementById('emailUsuarioPermissoes');
const avatarCartao = document.getElementById('avatarUsuarioPermissoes');
const seloStatus = document.getElementById('seloStatusUsuarioPermissoes');
const containerPresets = document.getElementById('containerPresetsPermissao');
const containerCheckboxes = document.getElementById('containerCheckboxesPermissoes');
const btnSalvar = document.getElementById('btnSalvarPermissoesUsuario');
const feedbackEl = document.getElementById('feedbackPermissoesUsuario');

let membroAtual = null;
let estadoCatalogo = {
    catalogo_permissoes: [],
    presets: [],
    ator: { is_owner: usuarioEhTitular(usuarioLogado) }
};

function obterIniciais(nome) {
    const partes = String(nome || 'US').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
}

function normalizarTermoUsuario(texto) {
    return String(texto || '')
        .replace(/Consultores/g, 'Usuários')
        .replace(/consultores/g, 'usuários')
        .replace(/Consultor/g, 'Usuário')
        .replace(/consultor/g, 'usuário');
}

function exibirFeedback(mensagem, tipo = 'sucesso') {
    if (!feedbackEl) return;
    feedbackEl.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : 'alerta-sucesso'}`;
    feedbackEl.replaceChildren();
    const icone = document.createElement('i');
    icone.className = tipo === 'erro' ? 'ph-fill ph-warning-circle' : 'ph-fill ph-check-circle';
    icone.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.textContent = normalizarTermoUsuario(mensagem);
    feedbackEl.append(icone, span);
    feedbackEl.hidden = false;
}

function ocultarFeedback() {
    if (!feedbackEl) return;
    feedbackEl.hidden = true;
    feedbackEl.replaceChildren();
}

function aplicarPresetDePermissoes(listaCodigos) {
    const atorEhOwner = Boolean(estadoCatalogo.ator?.is_owner);
    containerCheckboxes?.querySelectorAll('.chk-permissao-membro').forEach((chk) => {
        if (chk.disabled) {
            chk.checked = false;
            return;
        }
        if (!atorEhOwner && chk.value === 'equipe.gerenciar') {
            chk.checked = false;
            return;
        }
        chk.checked = listaCodigos.includes(chk.value);
    });
}

function coletarPermissoesMarcadas() {
    const selecionadas = [];
    containerCheckboxes?.querySelectorAll('.chk-permissao-membro:checked').forEach((chk) => {
        if (!chk.disabled) {
            selecionadas.push(chk.value);
        }
    });
    return selecionadas;
}

function renderizarOpcoesPermissoes(selecionadas = []) {
    if (!containerCheckboxes || !containerPresets) return;

    const atorEhOwner = Boolean(estadoCatalogo.ator?.is_owner);
    const catalogo = estadoCatalogo.catalogo_permissoes?.length
        ? estadoCatalogo.catalogo_permissoes
        : [
            { codigo: 'startups.criar_editar', label: 'Criar e editar startups', descricao: 'Cadastrar novas empresas e editar dados cadastrais e pitch.', disponivel_para_ator: true },
            { codigo: 'startups.excluir', label: 'Excluir startups da carteira', descricao: 'Remover empresas da carteira da conta.', disponivel_para_ator: true },
            { codigo: 'kanban.gerenciar', label: 'Gerenciar pipeline Kanban', descricao: 'Criar, mover, anexar documentos e remover cards.', disponivel_para_ator: true },
            { codigo: 'minutas.gerenciar', label: 'Gerar e editar minutas com IA', descricao: 'Gerar propostas técnicas com IA e salvar versões.', disponivel_para_ator: true },
            { codigo: 'equipe.gerenciar', label: 'Gerenciar equipe', descricao: 'Convidar e gerenciar usuários operacionais (exclusivo do Titular).', disponivel_para_ator: atorEhOwner, apenas_owner_concede: true }
        ];

    const presets = estadoCatalogo.presets?.length
        ? estadoCatalogo.presets
        : [
            { id: 'gerente_operacional', nome: 'Gerente Operacional', disponivel: atorEhOwner, permissoes: ['startups.criar_editar', 'startups.excluir', 'kanban.gerenciar', 'minutas.gerenciar', 'equipe.gerenciar'] },
            { id: 'consultor_pleno', nome: 'Usuário Pleno', disponivel: true, permissoes: ['startups.criar_editar', 'kanban.gerenciar', 'minutas.gerenciar'] },
            { id: 'visualizador', nome: 'Visualizador', disponivel: true, permissoes: [] }
        ];

    containerPresets.replaceChildren();
    presets.forEach((preset) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip';
        btn.textContent = normalizarTermoUsuario(preset.nome);
        btn.disabled = preset.disponivel === false;
        btn.setAttribute('aria-pressed', 'false');
        if (preset.disponivel === false) {
            btn.title = 'Apenas o Titular da conta pode atribuir o perfil de Gerente Operacional.';
        }
        btn.addEventListener('click', () => {
            aplicarPresetDePermissoes(preset.permissoes || []);
            containerPresets.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', 'false'));
            btn.setAttribute('aria-pressed', 'true');
        });
        containerPresets.appendChild(btn);
    });

    containerCheckboxes.replaceChildren();
    catalogo.forEach((perm) => {
        const disponivel = perm.disponivel_para_ator !== false && (atorEhOwner || perm.codigo !== 'equipe.gerenciar');
        const marcado = selecionadas.includes(perm.codigo) && disponivel;

        const labelEl = document.createElement('label');
        labelEl.className = `cartao-permissao-item ${!disponivel ? 'desabilitado' : ''}`;

        const input = document.createElement('input');
        input.type = 'checkbox';
        input.className = 'chk-permissao-membro';
        input.value = perm.codigo;
        input.checked = marcado;
        input.disabled = !disponivel;

        const textos = document.createElement('div');
        textos.className = 'cartao-permissao-textos';

        const titulo = document.createElement('div');
        titulo.className = 'cartao-permissao-titulo';
        const spanTitulo = document.createElement('span');
        spanTitulo.textContent = normalizarTermoUsuario(perm.label);
        titulo.appendChild(spanTitulo);

        if (perm.apenas_owner_concede) {
            const selo = document.createElement('span');
            selo.className = 'selo selo-primario';
            selo.textContent = 'Apenas Titular';
            titulo.appendChild(selo);
        }

        const desc = document.createElement('span');
        desc.className = 'cartao-permissao-descricao';
        desc.textContent = normalizarTermoUsuario(perm.descricao || '');

        textos.append(titulo, desc);
        labelEl.append(input, textos);
        containerCheckboxes.appendChild(labelEl);
    });
}

function preencherCabecalhoMembro(membro) {
    if (!membro) return;
    membroAtual = membro;
    const nome = membro.name || 'Usuário da Equipe';
    const email = membro.email || 'usuario@empresa.com.br';

    if (tituloPagina) tituloPagina.textContent = `Permissões de ${nome}`;
    if (subtituloPagina) subtituloPagina.textContent = `Defina quais módulos e operações ${nome} (${email}) pode acessar.`;
    if (nomeCartao) nomeCartao.textContent = nome;
    if (emailCartao) emailCartao.textContent = email;
    if (avatarCartao) avatarCartao.textContent = obterIniciais(nome);

    if (seloStatus) {
        if (membro.status === 'pendente') {
            seloStatus.textContent = 'Convite pendente';
            seloStatus.className = 'selo selo-aviso';
        } else if (membro.status === 'inativo') {
            seloStatus.textContent = 'Inativo';
            seloStatus.className = 'selo selo-erro';
        } else {
            seloStatus.textContent = 'Ativo';
            seloStatus.className = 'selo selo-sucesso';
        }
    }

    renderizarOpcoesPermissoes(Array.isArray(membro.permissoes) ? membro.permissoes : []);
}

function lerCacheMembro() {
    try {
        const bruto = sessionStorage.getItem(CHAVE_CACHE_MEMBRO);
        if (!bruto) return null;
        const parsed = JSON.parse(bruto);
        if (parsed && (!membroIdParam || String(parsed.id) === String(membroIdParam))) {
            return parsed;
        }
    } catch (_) {}
    return null;
}

async function carregarMembro() {
    const cache = lerCacheMembro();
    if (cache) {
        preencherCabecalhoMembro(cache);
    }

    try {
        const dados = await listarEquipeConsultoria();
        estadoCatalogo = {
            catalogo_permissoes: dados.catalogo_permissoes || [],
            presets: dados.presets || [],
            ator: dados.ator || { is_owner: usuarioEhTitular(usuarioLogado) }
        };

        const membros = Array.isArray(dados.membros) ? dados.membros : [];
        const encontrado = membroIdParam
            ? membros.find((m) => String(m.id) === String(membroIdParam))
            : membros.find((m) => !m.is_owner) || membros[0];

        if (encontrado) {
            sessionStorage.setItem(CHAVE_CACHE_MEMBRO, JSON.stringify(encontrado));
            preencherCabecalhoMembro(encontrado);
            return;
        }
    } catch (_) {}

    if (!membroAtual) {
        preencherCabecalhoMembro({
            id: membroIdParam || '2',
            name: 'Ana Paula Ribeiro',
            email: 'ana.ribeiro@empresa.com.br',
            status: 'ativo',
            permissoes: ['startups.criar_editar', 'kanban.gerenciar', 'minutas.gerenciar']
        });
    }
}

document.getElementById('formPermissoesUsuario')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    ocultarFeedback();

    const idAlvo = membroAtual?.id || membroIdParam;
    if (!idAlvo) {
        exibirFeedback('Usuário não identificado para atualizar permissões.', 'erro');
        return;
    }

    const permissoes = coletarPermissoesMarcadas();

    if (btnSalvar) {
        btnSalvar.disabled = true;
        btnSalvar.setAttribute('aria-busy', 'true');
    }

    try {
        const resposta = await atualizarPermissoesMembro(idAlvo, permissoes);
        if (membroAtual) {
            membroAtual.permissoes = permissoes;
            sessionStorage.setItem(CHAVE_CACHE_MEMBRO, JSON.stringify(membroAtual));
        }
        sessionStorage.setItem('equipe_feedback_flash', normalizarTermoUsuario(resposta?.message || 'Permissões do usuário atualizadas com sucesso!'));
        window.location.href = 'equipe.html';
    } catch (erro) {
        exibirFeedback(erro.message || 'Erro ao atualizar as permissões do usuário.', 'erro');
    } finally {
        if (btnSalvar) {
            btnSalvar.disabled = false;
            btnSalvar.removeAttribute('aria-busy');
        }
    }
});

carregarMembro();
