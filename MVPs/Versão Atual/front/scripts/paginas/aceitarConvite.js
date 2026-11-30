import { validarTokenConvitePublico, aceitarConvitePublico } from '../servicos/servicoEquipe.js?v=20261212';
import { inicializarTema } from '../componentes/tema.js?v=20261212';

inicializarTema();

const el = (id) => document.getElementById(id);

const subtituloAgencia = el('subtituloConviteAgencia');
const boxResumoConvidado = el('boxResumoConvidado');
const caixaMensagem = el('mensagem-feedback-convite');
const formulario = el('form-aceitar-convite');
const campoPin = el('codigo-pin');
const campoSenha = el('nova-senha');
const campoConfirmar = el('confirmar-senha');
const botaoAtivar = el('botao-ativar-convite');
const linkLogin = el('boxSucessoAtivacao');

const token = (new URLSearchParams(window.location.search).get('token') || '').trim();

function exibirMensagem(texto, tipo = 'erro') {
    const ehSucesso = tipo === 'sucesso';
    caixaMensagem.className = `alerta ${ehSucesso ? 'alerta-sucesso' : 'alerta-erro'}`;
    caixaMensagem.setAttribute('role', ehSucesso ? 'status' : 'alert');
    const icone = document.createElement('i');
    icone.className = `ph-fill ${ehSucesso ? 'ph-check-circle' : 'ph-x-circle'}`;
    icone.setAttribute('aria-hidden', 'true');
    const paragrafo = document.createElement('p');
    paragrafo.textContent = texto;
    caixaMensagem.replaceChildren(icone, paragrafo);
    caixaMensagem.hidden = false;
}

function definirErroCampo(campo, idErro, mensagem) {
    el(idErro).textContent = mensagem || '';
    if (mensagem) campo.setAttribute('aria-invalid', 'true');
    else campo.removeAttribute('aria-invalid');
}

function limparErros() {
    definirErroCampo(campoPin, 'erro-codigo-pin', '');
    definirErroCampo(campoSenha, 'erro-nova-senha', '');
    definirErroCampo(campoConfirmar, 'erro-confirmar-senha', '');
}

function definirFormularioDesabilitado(desabilitado) {
    formulario.querySelectorAll('input, button').forEach((controle) => { controle.disabled = desabilitado; });
}

campoPin.addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
});

document.querySelectorAll('.btn-toggle-password').forEach((botao) => {
    botao.addEventListener('click', () => {
        const alvo = el(botao.dataset.target);
        if (!alvo || alvo.disabled) return;
        const mostrando = alvo.type === 'text';
        alvo.type = mostrando ? 'password' : 'text';
        botao.setAttribute('aria-pressed', String(!mostrando));
        const sufixo = botao.dataset.target === 'confirmar-senha' ? 'confirmação de senha' : 'senha';
        botao.setAttribute('aria-label', `${mostrando ? 'Mostrar' : 'Ocultar'} ${sufixo}`);
        botao.querySelector('.ph').className = `ph ${mostrando ? 'ph-eye' : 'ph-eye-slash'}`;
    });
});

async function iniciar() {
    if (!token) {
        subtituloAgencia.textContent = 'Link de convite ausente ou incompleto.';
        exibirMensagem('O link de convite é inválido. Peça um novo convite ao titular da conta.');
        definirFormularioDesabilitado(true);
        return;
    }

    try {
        const dados = await validarTokenConvitePublico(token);
        subtituloAgencia.textContent = `Você foi convidado(a) para a equipe ${dados.agencia_nome || ''}`.trim();
        el('lblNomeAgenciaConvite').textContent = dados.agencia_nome || 'Equipe';
        el('lblNomeConvidado').textContent = dados.convidado_nome || 'Usuário';
        el('lblEmailMascarado').textContent = dados.email_mascarado ? `(${dados.email_mascarado})` : '';
        boxResumoConvidado.hidden = false;
        campoPin.focus();
    } catch (erro) {
        subtituloAgencia.textContent = 'Convite indisponível';
        exibirMensagem(erro.message || 'Este convite é inválido ou expirou.');
        definirFormularioDesabilitado(true);
    }
}

formulario.addEventListener('submit', async (e) => {
    e.preventDefault();
    caixaMensagem.hidden = true;
    limparErros();

    const codigo = campoPin.value.replace(/\D/g, '');
    const password = campoSenha.value;
    const passwordConfirmation = campoConfirmar.value;
    let primeiroErro = null;

    if (codigo.length !== 6) {
        definirErroCampo(campoPin, 'erro-codigo-pin', 'Informe o código de 6 números.');
        primeiroErro = primeiroErro || campoPin;
    }
    if (password.length < 8) {
        definirErroCampo(campoSenha, 'erro-nova-senha', 'A senha deve ter no mínimo 8 caracteres.');
        primeiroErro = primeiroErro || campoSenha;
    }
    if (!passwordConfirmation) {
        definirErroCampo(campoConfirmar, 'erro-confirmar-senha', 'Repita a senha.');
        primeiroErro = primeiroErro || campoConfirmar;
    } else if (password !== passwordConfirmation) {
        definirErroCampo(campoConfirmar, 'erro-confirmar-senha', 'As senhas não coincidem.');
        primeiroErro = primeiroErro || campoConfirmar;
    }
    if (primeiroErro) {
        primeiroErro.focus();
        return;
    }

    const textoOriginal = botaoAtivar.textContent;
    botaoAtivar.disabled = true;
    botaoAtivar.setAttribute('aria-busy', 'true');
    botaoAtivar.textContent = 'Ativando…';

    try {
        const resposta = await aceitarConvitePublico({
            token,
            codigo,
            password,
            password_confirmation: passwordConfirmation
        });
        // Sucesso em verde (antes aparecia em vermelho)
        exibirMensagem(resposta.message || 'Acesso ativado! Agora é só entrar com seu e-mail e a senha que você criou.', 'sucesso');
        formulario.hidden = true;
        linkLogin.hidden = false;
        linkLogin.focus();
    } catch (erro) {
        exibirMensagem(erro.message || 'Não foi possível ativar o convite. Confira o código.');
        botaoAtivar.disabled = false;
        botaoAtivar.removeAttribute('aria-busy');
        botaoAtivar.textContent = textoOriginal;
    }
});

iniciar();
