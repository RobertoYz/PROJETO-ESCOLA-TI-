import {
    usuarioEstaAutenticado,
    obterUsuarioLogado,
    obterPerfilUsuario,
    atualizarPerfilUsuario,
    cancelarContaDefinitivamente,
    usuarioEhTitular
} from '../servicos/servicoAutenticacao.js?v=20261213';
import { inicializarTema } from '../componentes/tema.js?v=20261213';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261213';
import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261213';

inicializarTema();

if (!usuarioEstaAutenticado()) {
    window.location.href = 'login.html';
}

const usuarioInicial = obterUsuarioLogado();
if (usuarioInicial?.perfil_acesso === 'admin_global') {
    window.location.replace('admin-dashboard.html');
}

inicializarSidebarGlobal('perfil');
inicializarSeletorGlobal('container-seletor-global');

const btnVoltar = document.getElementById('btn-voltar-perfil');
const btnCancelar = document.getElementById('btnCancelarPerfilConsultor');
const paramsUrl = new URLSearchParams(window.location.search);
const origemUrl = paramsUrl.get('origem');
if (origemUrl && /^[a-z0-9\-_]+\.html/i.test(origemUrl)) {
    if (btnVoltar) btnVoltar.href = origemUrl;
    if (btnCancelar) btnCancelar.href = origemUrl;
}

const inputNome = document.getElementById('inputPerfilConsultorNome');
const inputEmail = document.getElementById('inputPerfilConsultorEmail');
const inputSenha = document.getElementById('inputPerfilConsultorSenha');
const erroNome = document.getElementById('erroPerfilNome');
const erroEmail = document.getElementById('erroPerfilEmail');
const erroSenha = document.getElementById('erroPerfilSenha');
const feedbackPerfil = document.getElementById('feedbackPerfilConsultor');
const btnSalvar = document.getElementById('btnSalvarPerfilConsultor');
const secaoZonaPerigo = document.getElementById('secaoZonaPerigoConsultor');
const seloPapel = document.getElementById('selo-papel-usuario');

const btnToggleSenha = document.getElementById('btnAlternarVisibilidadeSenhaPerfil');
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

function preencherDadosNaTela(usuario) {
    if (!usuario) return;
    if (inputNome) inputNome.value = usuario.name || '';
    if (inputEmail) inputEmail.value = usuario.email || '';
    const ehTitular = usuarioEhTitular(usuario);
    if (secaoZonaPerigo) {
        secaoZonaPerigo.hidden = !ehTitular;
    }
    if (seloPapel) {
        seloPapel.textContent = ehTitular ? 'Titular da conta' : 'Usuário da equipe';
    }
}

preencherDadosNaTela(usuarioInicial);
obterPerfilUsuario(true).then((usuarioApi) => {
    if (usuarioApi) preencherDadosNaTela(usuarioApi);
});

function limparErrosPerfil() {
    if (erroNome) erroNome.textContent = '';
    if (erroEmail) erroEmail.textContent = '';
    if (erroSenha) erroSenha.textContent = '';
    inputNome?.removeAttribute('aria-invalid');
    inputEmail?.removeAttribute('aria-invalid');
    inputSenha?.removeAttribute('aria-invalid');
    if (feedbackPerfil) {
        feedbackPerfil.hidden = true;
        feedbackPerfil.replaceChildren();
    }
}

function exibirFeedbackPerfil(mensagem, tipo = 'sucesso') {
    if (!feedbackPerfil) return;
    feedbackPerfil.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : 'alerta-sucesso'}`;
    feedbackPerfil.replaceChildren();
    const icone = document.createElement('i');
    icone.className = tipo === 'erro' ? 'ph-fill ph-warning-circle' : 'ph-fill ph-check-circle';
    icone.setAttribute('aria-hidden', 'true');
    const texto = document.createElement('span');
    texto.textContent = mensagem;
    feedbackPerfil.append(icone, texto);
    feedbackPerfil.hidden = false;
}

document.getElementById('formEditarPerfilConsultor')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    limparErrosPerfil();

    const nome = inputNome?.value.trim() || '';
    const email = inputEmail?.value.trim() || '';
    const senha = inputSenha?.value || '';

    let primeiroInvalido = null;

    if (!nome) {
        if (erroNome) erroNome.textContent = 'Informe o nome do usuário.';
        inputNome?.setAttribute('aria-invalid', 'true');
        primeiroInvalido ??= inputNome;
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (erroEmail) erroEmail.textContent = 'Informe um endereço de e-mail válido.';
        inputEmail?.setAttribute('aria-invalid', 'true');
        primeiroInvalido ??= inputEmail;
    }

    if (senha && senha.length < 8) {
        if (erroSenha) erroSenha.textContent = 'A nova senha deve ter no mínimo 8 caracteres.';
        inputSenha?.setAttribute('aria-invalid', 'true');
        primeiroInvalido ??= inputSenha;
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
        const payload = { name: nome, email };
        if (senha) payload.password = senha;

        await atualizarPerfilUsuario(payload);

        const nomeHeaderEl = document.getElementById('headerUserName');
        if (nomeHeaderEl) nomeHeaderEl.textContent = nome;

        if (inputSenha) inputSenha.value = '';
        exibirFeedbackPerfil('Informações do perfil atualizadas com sucesso!', 'sucesso');
    } catch (erro) {
        exibirFeedbackPerfil(erro.message || 'Não foi possível atualizar o perfil.', 'erro');
    } finally {
        if (btnSalvar) {
            btnSalvar.disabled = false;
            btnSalvar.removeAttribute('aria-busy');
        }
    }
});

// ================= MODAL DE CANCELAMENTO DE CONTA (LGPD) =================
const dialogoCancelar = document.getElementById('dialogoCancelarConta');
const btnAbrirModalCancelar = document.getElementById('btnAbrirModalCancelarConta');
const btnFecharModalCancelar = document.getElementById('btnFecharModalCancelarConta');
const btnVoltarManterConta = document.getElementById('btnVoltarManterConta');
const formCancelarLgpd = document.getElementById('formCancelarContaLgpd');
const inputSenhaCancelamento = document.getElementById('senha-confirmar-cancelamento');
const chkCienteLgpd = document.getElementById('checkbox-ciente-lgpd');
const erroSenhaCancelamento = document.getElementById('erroSenhaCancelamento');
const erroCienteLgpd = document.getElementById('erroCienteLgpd');
const feedbackCancelamento = document.getElementById('feedbackCancelamentoConta');
const btnConfirmarEncerramento = document.getElementById('btnConfirmarEncerramentoConta');

function limparModalCancelamento() {
    if (inputSenhaCancelamento) {
        inputSenhaCancelamento.value = '';
        inputSenhaCancelamento.removeAttribute('aria-invalid');
    }
    if (chkCienteLgpd) {
        chkCienteLgpd.checked = false;
        chkCienteLgpd.removeAttribute('aria-invalid');
    }
    if (erroSenhaCancelamento) erroSenhaCancelamento.textContent = '';
    if (erroCienteLgpd) erroCienteLgpd.textContent = '';
    if (feedbackCancelamento) {
        feedbackCancelamento.hidden = true;
        feedbackCancelamento.replaceChildren();
    }
}

function fecharModalCancelar() {
    limparModalCancelamento();
    if (dialogoCancelar?.open) dialogoCancelar.close();
}

btnAbrirModalCancelar?.addEventListener('click', () => {
    limparModalCancelamento();
    dialogoCancelar?.showModal();
    inputSenhaCancelamento?.focus();
});

btnFecharModalCancelar?.addEventListener('click', fecharModalCancelar);
btnVoltarManterConta?.addEventListener('click', fecharModalCancelar);
dialogoCancelar?.addEventListener('click', (e) => {
    if (e.target === dialogoCancelar) fecharModalCancelar();
});

formCancelarLgpd?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (erroSenhaCancelamento) erroSenhaCancelamento.textContent = '';
    if (erroCienteLgpd) erroCienteLgpd.textContent = '';
    inputSenhaCancelamento?.removeAttribute('aria-invalid');
    chkCienteLgpd?.removeAttribute('aria-invalid');
    if (feedbackCancelamento) feedbackCancelamento.hidden = true;

    const password = inputSenhaCancelamento?.value || '';
    const ciente = Boolean(chkCienteLgpd?.checked);

    let primeiroInvalido = null;
    if (!password.trim()) {
        if (erroSenhaCancelamento) erroSenhaCancelamento.textContent = 'Informe sua senha atual para confirmar o encerramento.';
        inputSenhaCancelamento?.setAttribute('aria-invalid', 'true');
        primeiroInvalido ??= inputSenhaCancelamento;
    }
    if (!ciente) {
        if (erroCienteLgpd) erroCienteLgpd.textContent = 'Confirme ciência da exclusão definitiva conforme a LGPD.';
        chkCienteLgpd?.setAttribute('aria-invalid', 'true');
        primeiroInvalido ??= chkCienteLgpd;
    }

    if (primeiroInvalido) {
        primeiroInvalido.focus();
        return;
    }

    if (btnConfirmarEncerramento) {
        btnConfirmarEncerramento.disabled = true;
        btnConfirmarEncerramento.setAttribute('aria-busy', 'true');
    }

    try {
        const resposta = await cancelarContaDefinitivamente({
            password,
            ciente_lgpd: true
        });

        localStorage.clear();
        sessionStorage.clear();

        if (feedbackCancelamento) {
            feedbackCancelamento.className = 'alerta alerta-sucesso';
            feedbackCancelamento.textContent = resposta?.message || 'Sua conta e todos os dados vinculados foram permanentemente excluídos.';
            feedbackCancelamento.hidden = false;
        }

        setTimeout(() => {
            window.location.href = 'login.html';
        }, 1000);
    } catch (erro) {
        if (feedbackCancelamento) {
            feedbackCancelamento.className = 'alerta alerta-erro';
            feedbackCancelamento.textContent = erro.message || 'Não foi possível encerrar a conta. Verifique sua senha.';
            feedbackCancelamento.hidden = false;
        }
    } finally {
        if (btnConfirmarEncerramento) {
            btnConfirmarEncerramento.disabled = false;
            btnConfirmarEncerramento.removeAttribute('aria-busy');
        }
    }
});
