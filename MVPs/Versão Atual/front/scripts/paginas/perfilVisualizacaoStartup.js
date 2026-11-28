import {
    usuarioEstaAutenticado,
    obterUsuarioLogado,
    obterStartupAtiva,
    usuarioTemPermissao
} from '../servicos/servicoAutenticacao.js?v=20261202';
import {
    obterStartupPorId,
    listarStartupsDaConsultoria
} from '../servicos/servicoStartups.js?v=20261202';
import { requisicaoApi } from '../servicos/api.js?v=20261202';
import { inicializarTema } from '../componentes/tema.js?v=20261202';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261202';
import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261202';

inicializarTema();

if (!usuarioEstaAutenticado()) {
    window.location.href = 'login.html';
}

const usuarioLogado = obterUsuarioLogado();
if (usuarioLogado?.perfil_acesso === 'admin_global') {
    window.location.replace('admin-dashboard.html');
}

const CHAVE_CACHE_STARTUP_PORTAL = 'startup_portal_visualizacao_cache_v1';

inicializarSidebarGlobal('startups');
inicializarSeletorGlobal('container-seletor-global');

const paramsUrl = new URLSearchParams(window.location.search);
const startupIdParam = paramsUrl.get('id') || obterStartupAtiva()?.id || '1';

const tituloPagina = document.getElementById('tituloPortalStartup');
const seloEstado = document.getElementById('seloEstadoPortalStartup');
const avatarStartup = document.getElementById('avatarStartupPortal');
const subtituloStartup = document.getElementById('subtituloStartupPortal');
const grupoInterruptor = document.getElementById('grupoInterruptorAtivoPortal');
const chkAtivo = document.getElementById('chkPortalAtivo');
const textoEstadoInterruptor = document.getElementById('textoEstadoInterruptorPortal');
const inputLogin = document.getElementById('inputLoginPortal');
const inputSenha = document.getElementById('inputSenhaPortal');
const erroLogin = document.getElementById('erroLoginPortal');
const erroSenha = document.getElementById('erroSenhaPortal');
const rotuloSenha = document.getElementById('rotuloSenhaPortal');
const indObrigatoria = document.getElementById('indicadorSenhaObrigatoriaPortal');
const indOpcional = document.getElementById('indicadorSenhaOpcionalPortal');
const btnToggleSenha = document.getElementById('btnAlternarVisibilidadeSenhaPortal');
const btnGerarSenha = document.getElementById('btnGerarSenhaPortal');
const btnCopiar = document.getElementById('btnCopiarCredenciaisPortal');
const btnSalvar = document.getElementById('btnSalvarPortalStartup');
const textoBtnSalvar = document.getElementById('textoBtnSalvarPortal');
const feedbackEl = document.getElementById('feedbackPortalStartup');

let startupAtual = null;

function obterIniciais(nome) {
    const partes = String(nome || 'ST').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
}

function exibirFeedback(mensagem, tipo = 'sucesso') {
    if (!feedbackEl) return;
    feedbackEl.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : 'alerta-sucesso'}`;
    feedbackEl.replaceChildren();
    const icone = document.createElement('i');
    icone.className = tipo === 'erro' ? 'ph-fill ph-warning-circle' : 'ph-fill ph-check-circle';
    icone.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.textContent = mensagem;
    feedbackEl.append(icone, span);
    feedbackEl.hidden = false;
}

function ocultarFeedback() {
    if (!feedbackEl) return;
    feedbackEl.hidden = true;
    feedbackEl.replaceChildren();
}

function limparErrosCampos() {
    if (erroLogin) erroLogin.textContent = '';
    if (erroSenha) erroSenha.textContent = '';
    inputLogin?.removeAttribute('aria-invalid');
    inputSenha?.removeAttribute('aria-invalid');
}

function atualizarRotuloInterruptor() {
    const ativo = Boolean(chkAtivo?.checked);
    if (textoEstadoInterruptor) {
        textoEstadoInterruptor.textContent = ativo ? 'Acesso ativo para o cliente' : 'Acesso pausado temporariamente';
    }
}

chkAtivo?.addEventListener('change', atualizarRotuloInterruptor);

btnToggleSenha?.addEventListener('click', () => {
    if (!inputSenha) return;
    const mostrar = inputSenha.type === 'password';
    inputSenha.type = mostrar ? 'text' : 'password';
    btnToggleSenha.setAttribute('aria-pressed', String(mostrar));
    btnToggleSenha.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    const icone = btnToggleSenha.querySelector('i');
    if (icone) {
        icone.className = mostrar ? 'ph ph-eye-slash' : 'ph ph-eye';
    }
});

function preencherTelaStartup(startup) {
    if (!startup) return;
    startupAtual = {
        ...startup,
        portal_acesso: startup.portal_acesso || { existe: false, ativo: true, login: '' }
    };

    const nome = startupAtual.nome_fantasia || startupAtual.razao_social || 'Startup';
    const perfil = startupAtual.portal_acesso;
    const existe = Boolean(perfil?.existe);
    const ativo = existe ? Boolean(perfil?.ativo) : true;

    if (tituloPagina) tituloPagina.textContent = `Acesso de ${nome}`;
    if (subtituloStartup) {
        const cnpj = startupAtual.cnpj ? `CNPJ: ${startupAtual.cnpj}` : 'Portal de acompanhamento do cliente';
        subtituloStartup.textContent = `${nome} · ${cnpj}`;
    }
    if (avatarStartup) avatarStartup.textContent = obterIniciais(nome);

    if (seloEstado) {
        if (!existe) {
            seloEstado.textContent = 'Sem portal configurado';
            seloEstado.className = 'selo';
        } else if (ativo) {
            seloEstado.textContent = 'Portal ativo';
            seloEstado.className = 'selo selo-sucesso';
        } else {
            seloEstado.textContent = 'Portal pausado';
            seloEstado.className = 'selo selo-aviso';
        }
    }

    if (grupoInterruptor) grupoInterruptor.hidden = !existe;
    if (chkAtivo) chkAtivo.checked = ativo;
    atualizarRotuloInterruptor();

    if (inputLogin) inputLogin.value = perfil?.login || '';
    if (inputSenha) {
        inputSenha.value = '';
        inputSenha.required = !existe;
    }

    if (rotuloSenha) rotuloSenha.textContent = existe ? 'Nova senha' : 'Senha de acesso';
    if (indObrigatoria) indObrigatoria.hidden = existe;
    if (indOpcional) indOpcional.hidden = !existe;
    if (textoBtnSalvar) textoBtnSalvar.textContent = existe ? 'Salvar alterações' : 'Criar acesso';

    const podeEditar = typeof startupAtual.pode_editar_startup === 'boolean'
        ? startupAtual.pode_editar_startup
        : usuarioTemPermissao('startups.criar_editar');

    if (!podeEditar) {
        if (inputLogin) inputLogin.disabled = true;
        if (inputSenha) inputSenha.disabled = true;
        if (chkAtivo) chkAtivo.disabled = true;
        if (btnGerarSenha) btnGerarSenha.disabled = true;
        if (btnSalvar) btnSalvar.disabled = true;
    }
}

function lerCacheStartup() {
    try {
        const bruto = sessionStorage.getItem(CHAVE_CACHE_STARTUP_PORTAL);
        if (!bruto) return null;
        const parsed = JSON.parse(bruto);
        if (parsed && (!startupIdParam || String(parsed.id) === String(startupIdParam))) {
            return parsed;
        }
    } catch (_) {}
    return null;
}

async function carregarStartupPortal() {
    const cache = lerCacheStartup();
    if (cache) {
        preencherTelaStartup(cache);
    }

    try {
        const startup = await obterStartupPorId(startupIdParam);
        if (startup) {
            sessionStorage.setItem(CHAVE_CACHE_STARTUP_PORTAL, JSON.stringify(startup));
            preencherTelaStartup(startup);
            return;
        }
    } catch (_) {
        try {
            const lista = await listarStartupsDaConsultoria();
            const encontrada = Array.isArray(lista)
                ? lista.find((s) => String(s.id) === String(startupIdParam)) || lista[0]
                : null;
            if (encontrada) {
                sessionStorage.setItem(CHAVE_CACHE_STARTUP_PORTAL, JSON.stringify(encontrada));
                preencherTelaStartup(encontrada);
                return;
            }
        } catch (_) {}
    }

    if (!startupAtual) {
        const ativa = obterStartupAtiva();
        preencherTelaStartup({
            id: startupIdParam,
            nome_fantasia: ativa?.nome || 'Startup Piloto',
            cnpj: '12.345.678/0001-90',
            portal_acesso: {
                existe: false,
                ativo: true,
                login: 'startup.piloto'
            }
        });
    }
}

btnGerarSenha?.addEventListener('click', () => {
    if (!inputSenha) return;
    limparErrosCampos();
    const aleatoria = Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, '0')).join('');
    inputSenha.value = aleatoria;
    inputSenha.type = 'text';
    btnToggleSenha?.setAttribute('aria-pressed', 'true');
    const icone = btnToggleSenha?.querySelector('i');
    if (icone) icone.className = 'ph ph-eye-slash';
    exibirFeedback('Senha segura gerada. As credenciais já estão prontas para cópia.', 'sucesso');
});

btnCopiar?.addEventListener('click', async () => {
    limparErrosCampos();
    const loginVal = inputLogin?.value.trim() || '';
    if (!loginVal || !/^[A-Za-z0-9._\-]{3,60}$/.test(loginVal)) {
        if (erroLogin) erroLogin.textContent = 'Informe um login válido (3 a 60 caracteres, sem espaços e sem @) antes de copiar.';
        inputLogin?.setAttribute('aria-invalid', 'true');
        inputLogin?.focus();
        return;
    }

    const endereco = window.Capacitor || location.protocol === 'capacitor:' || navigator.userAgent.includes('wv')
        ? 'https://anjonexus.com.br/paginas/login.html'
        : new URL('login.html', location.href).href;

    const linhas = [endereco, `Usuário: ${loginVal}`];
    if (inputSenha?.value) {
        linhas.push(`Senha: ${inputSenha.value}`);
    }

    try {
        await navigator.clipboard.writeText(linhas.join('\n'));
        exibirFeedback('Credenciais de acesso copiadas para a área de transferência.', 'sucesso');
    } catch (_) {
        exibirFeedback('O navegador bloqueou a cópia automática. Selecione os campos para copiar.', 'erro');
    }
});

document.getElementById('formPortalVisualizacaoStartup')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    ocultarFeedback();
    limparErrosCampos();

    if (!startupAtual) return;

    const existe = Boolean(startupAtual.portal_acesso?.existe);
    const loginVal = inputLogin?.value.trim() || '';
    const senhaVal = inputSenha?.value || '';

    let primeiroInvalido = null;

    if (!loginVal || !/^[A-Za-z0-9._\-]{3,60}$/.test(loginVal)) {
        if (erroLogin) erroLogin.textContent = 'Informe um login válido de 3 a 60 caracteres (sem espaços e sem @).';
        inputLogin?.setAttribute('aria-invalid', 'true');
        primeiroInvalido ??= inputLogin;
    }

    if (!existe && senhaVal.length < 8) {
        if (erroSenha) erroSenha.textContent = 'Defina uma senha inicial com no mínimo 8 caracteres.';
        inputSenha?.setAttribute('aria-invalid', 'true');
        primeiroInvalido ??= inputSenha;
    } else if (existe && senhaVal && senhaVal.length < 8) {
        if (erroSenha) erroSenha.textContent = 'A nova senha deve ter no mínimo 8 caracteres.';
        inputSenha?.setAttribute('aria-invalid', 'true');
        primeiroInvalido ??= inputSenha;
    }

    if (primeiroInvalido) {
        primeiroInvalido.focus();
        return;
    }

    const dados = { login: loginVal };
    if (existe) dados.ativo = Boolean(chkAtivo?.checked);
    if (senhaVal) dados.password = senhaVal;

    if (btnSalvar) {
        btnSalvar.disabled = true;
        btnSalvar.setAttribute('aria-busy', 'true');
    }

    try {
        const novoPortal = await requisicaoApi(`/startups/${encodeURIComponent(startupAtual.id)}/portal-acesso`, {
            method: existe ? 'PATCH' : 'POST',
            body: JSON.stringify(dados)
        });
        startupAtual.portal_acesso = novoPortal;
        sessionStorage.setItem(CHAVE_CACHE_STARTUP_PORTAL, JSON.stringify(startupAtual));
        preencherTelaStartup(startupAtual);
        exibirFeedback('Perfil de visualização da startup salvo com sucesso!', 'sucesso');
    } catch (erro) {
        exibirFeedback(erro.message || 'Não foi possível salvar o perfil de visualização da startup.', 'erro');
    } finally {
        if (btnSalvar) {
            btnSalvar.disabled = false;
            btnSalvar.removeAttribute('aria-busy');
        }
    }
});

carregarStartupPortal();
