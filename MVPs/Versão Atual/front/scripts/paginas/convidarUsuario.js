import {
    usuarioEstaAutenticado,
    obterUsuarioLogado,
    usuarioEhTitular,
    usuarioTemPermissao
} from '../servicos/servicoAutenticacao.js?v=20261201';
import {
    listarEquipeConsultoria,
    convidarMembroEquipe
} from '../servicos/servicoEquipe.js?v=20261201';
import { inicializarTema } from '../componentes/tema.js?v=20261201';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261201';
import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261201';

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

inicializarSidebarGlobal('equipe');
inicializarSeletorGlobal('container-seletor-global');

const inputNome = document.getElementById('inputNomeMembro');
const inputEmail = document.getElementById('inputEmailMembro');
const erroNome = document.getElementById('erroNomeMembro');
const erroEmail = document.getElementById('erroEmailMembro');
const containerPresets = document.getElementById('containerPresetsPermissao');
const containerCheckboxes = document.getElementById('containerCheckboxesPermissoes');
const btnSalvar = document.getElementById('btnSalvarFormularioMembro');
const feedbackEl = document.getElementById('feedbackConviteUsuario');
const seloCota = document.getElementById('seloCotaConvite');

const secaoFormulario = document.getElementById('secaoFormularioConvite');
const secaoCredenciais = document.getElementById('secaoCredenciaisGeradas');
const nomeConvidadoCredenciais = document.getElementById('nomeConvidadoCredenciais');
const valorCodigoPin = document.getElementById('valorCodigoPinConvite');
const inputLinkConvite = document.getElementById('inputLinkConviteGerado');
const btnCopiarPin = document.getElementById('btnCopiarCodigoPin');
const btnCopiarLink = document.getElementById('btnCopiarLinkConvite');
const btnConvidarOutro = document.getElementById('btnConvidarOutroUsuario');

let estadoCatalogo = {
    catalogo_permissoes: [],
    presets: [],
    ator: { is_owner: usuarioEhTitular(usuarioLogado) },
    cota_equipe: null
};

function normalizarTermoUsuario(texto) {
    return String(texto || '')
        .replace(/Consultores/g, 'Usuários')
        .replace(/consultores/g, 'usuários')
        .replace(/Consultor/g, 'Usuário')
        .replace(/consultor/g, 'usuário');
}

function exibirFeedback(mensagem, tipo = 'erro') {
    if (!feedbackEl) return;
    feedbackEl.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : (tipo === 'aviso' ? 'alerta-aviso' : 'alerta-sucesso')}`;
    feedbackEl.replaceChildren();
    const icone = document.createElement('i');
    icone.className = tipo === 'erro'
        ? 'ph-fill ph-warning-circle'
        : (tipo === 'aviso' ? 'ph-fill ph-warning' : 'ph-fill ph-check-circle');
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

function renderizarOpcoesPermissoes(selecionadas = ['startups.criar_editar', 'kanban.gerenciar', 'minutas.gerenciar']) {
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
        btn.setAttribute('aria-pressed', String(preset.id === 'consultor_pleno'));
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

async function inicializarCatalogoConvite() {
    renderizarOpcoesPermissoes();
    try {
        const dados = await listarEquipeConsultoria();
        estadoCatalogo = {
            catalogo_permissoes: dados.catalogo_permissoes || [],
            presets: dados.presets || [],
            ator: dados.ator || { is_owner: usuarioEhTitular(usuarioLogado) },
            cota_equipe: dados.cota_equipe || null
        };
        renderizarOpcoesPermissoes();

        const cota = estadoCatalogo.cota_equipe;
        if (seloCota && cota) {
            if (cota.ilimitado) {
                seloCota.textContent = `${cota.usados || 1} usuários · Ilimitado`;
            } else {
                seloCota.textContent = `${cota.usados || 1} / ${cota.limite || 1} vagas utilizadas`;
                seloCota.className = cota.atingiu_limite ? 'selo selo-aviso' : 'selo selo-primario';
            }
            if (cota.atingiu_limite) {
                exibirFeedback(
                    `Limite de ${cota.limite || 1} usuário(s) do plano ${cota.plano_nome || 'Atual'} atingido. Faça upgrade em Minha Assinatura ou inative um usuário existente.`,
                    'aviso'
                );
                if (btnSalvar) btnSalvar.disabled = true;
            }
        } else if (seloCota) {
            seloCota.textContent = 'Convite em 2 canais';
        }
    } catch (_) {
        if (seloCota) seloCota.textContent = 'Convite em 2 canais';
    }
}

document.getElementById('formConvidarUsuario')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    ocultarFeedback();
    if (erroNome) erroNome.textContent = '';
    if (erroEmail) erroEmail.textContent = '';
    inputNome?.removeAttribute('aria-invalid');
    inputEmail?.removeAttribute('aria-invalid');

    const name = inputNome?.value.trim() || '';
    const email = inputEmail?.value.trim() || '';
    const permissoes = coletarPermissoesMarcadas();

    let primeiroInvalido = null;
    if (!name) {
        if (erroNome) erroNome.textContent = 'Informe o nome completo do usuário.';
        inputNome?.setAttribute('aria-invalid', 'true');
        primeiroInvalido ??= inputNome;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (erroEmail) erroEmail.textContent = 'Informe um e-mail corporativo válido.';
        inputEmail?.setAttribute('aria-invalid', 'true');
        primeiroInvalido ??= inputEmail;
    }

    if (primeiroInvalido) {
        primeiroInvalido.focus();
        return;
    }

    if (btnSalvar) {
        btnSalvar.disabled = true;
        btnSalvar.setAttribute('aria-busy', 'true');
    }

    try {
        const resposta = await convidarMembroEquipe({ name, email, permissoes });
        if (nomeConvidadoCredenciais) nomeConvidadoCredenciais.textContent = resposta?.membro?.name || name;
        if (valorCodigoPin) valorCodigoPin.textContent = resposta?.codigo_ativacao || '------';
        if (inputLinkConvite) inputLinkConvite.value = resposta?.link_convite || '';

        if (secaoFormulario) secaoFormulario.hidden = true;
        if (secaoCredenciais) secaoCredenciais.hidden = false;
        exibirFeedback('Convite gerado com sucesso! Envie o código PIN de 6 dígitos por um segundo canal.', 'sucesso');
    } catch (erro) {
        exibirFeedback(erro.message || 'Não foi possível gerar o convite do usuário.', 'erro');
    } finally {
        if (btnSalvar) {
            btnSalvar.disabled = false;
            btnSalvar.removeAttribute('aria-busy');
        }
    }
});

btnCopiarPin?.addEventListener('click', async () => {
    const codigo = valorCodigoPin?.textContent?.trim() || '';
    if (!codigo) return;
    try {
        await navigator.clipboard.writeText(codigo);
        exibirFeedback('Código PIN de 6 dígitos copiado para a área de transferência.', 'sucesso');
    } catch (_) {}
});

btnCopiarLink?.addEventListener('click', async () => {
    const link = inputLinkConvite?.value || '';
    if (!link) return;
    try {
        await navigator.clipboard.writeText(link);
        exibirFeedback('Link de ativação copiado para a área de transferência.', 'sucesso');
    } catch (_) {}
});

btnConvidarOutro?.addEventListener('click', () => {
    ocultarFeedback();
    if (inputNome) inputNome.value = '';
    if (inputEmail) inputEmail.value = '';
    if (secaoCredenciais) secaoCredenciais.hidden = true;
    if (secaoFormulario) secaoFormulario.hidden = false;
    inicializarCatalogoConvite();
    inputNome?.focus();
});

inicializarCatalogoConvite();
