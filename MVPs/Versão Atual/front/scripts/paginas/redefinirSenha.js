import { redefinirSenha } from '../servicos/servicoAutenticacao.js?v=20261217';
import { inicializarTema } from '../componentes/tema.js?v=20261217';

inicializarTema();

const parametrosUrl = new URLSearchParams(window.location.search);
const token = (parametrosUrl.get('token') || '').trim();
const emailUrl = (parametrosUrl.get('email') || '').trim();

const formulario = document.getElementById('form-redefinir-senha');
const campoEmail = document.getElementById('email');
const emailExibicao = document.getElementById('email-exibicao');
const campoNovaSenha = document.getElementById('nova-senha');
const campoConfirmarSenha = document.getElementById('confirmar-senha');
const botaoRedefinir = document.getElementById('botao-redefinir');
const caixaMensagem = document.getElementById('mensagem-feedback');
const reqTamanho = document.getElementById('req-tamanho');
const reqCoincidencia = document.getElementById('req-coincidencia');
const botoesVisibilidade = document.querySelectorAll('.btn-toggle-password');

function definirErroCampo(campo, idErro, mensagem) {
    const elErro = document.getElementById(idErro);
    if (elErro) elErro.textContent = mensagem || '';
    if (campo) {
        if (mensagem) campo.setAttribute('aria-invalid', 'true');
        else campo.removeAttribute('aria-invalid');
    }
}

function limparErrosCampos() {
    definirErroCampo(campoNovaSenha, 'erro-nova-senha', '');
    definirErroCampo(campoConfirmarSenha, 'erro-confirmar-senha', '');
}

function exibirMensagem(texto, tipo = 'erro') {
    const ehSucesso = tipo === 'sucesso';
    caixaMensagem.className = `alerta ${ehSucesso ? 'alerta-sucesso' : 'alerta-erro'}`;
    caixaMensagem.setAttribute('role', ehSucesso ? 'status' : 'alert');
    caixaMensagem.replaceChildren();

    const icone = document.createElement('i');
    icone.className = `ph-fill ${ehSucesso ? 'ph-check-circle' : 'ph-x-circle'}`;
    icone.setAttribute('aria-hidden', 'true');

    const paragrafo = document.createElement('p');
    paragrafo.textContent = texto;

    caixaMensagem.append(icone, paragrafo);
    caixaMensagem.hidden = false;
}

function ocultarMensagem() {
    caixaMensagem.replaceChildren();
    caixaMensagem.hidden = true;
}

function definirEstadoCampos(desabilitado) {
    campoNovaSenha.disabled = desabilitado;
    campoConfirmarSenha.disabled = desabilitado;
    botaoRedefinir.disabled = desabilitado;
    botoesVisibilidade.forEach((botao) => {
        botao.disabled = desabilitado;
    });
}

// 7 - Checklist: começa neutro; ao digitar, verde (.ok) se atendido e vermelho (.erro) caso contrário
function atualizarRequisitos() {
    const novaSenha = campoNovaSenha.value;
    const confirmarSenha = campoConfirmarSenha.value;
    const digitouAlguma = novaSenha.length > 0 || confirmarSenha.length > 0;

    reqTamanho.classList.remove('ok', 'erro');
    reqCoincidencia.classList.remove('ok', 'erro');

    if (!digitouAlguma) {
        return;
    }

    const tamanhoOk = novaSenha.length >= 8;
    reqTamanho.classList.add(tamanhoOk ? 'ok' : 'erro');

    const coincidemOk = novaSenha.length > 0 && confirmarSenha.length > 0 && novaSenha === confirmarSenha;
    reqCoincidencia.classList.add(coincidemOk ? 'ok' : 'erro');
}

function aoAlterarSenha() {
    limparErrosCampos();
    if (!caixaMensagem.hidden && caixaMensagem.classList.contains('alerta-erro')) {
        ocultarMensagem();
    }
    atualizarRequisitos();
}

// 5 e 6 - Botões para mostrar ou esconder a senha digitada
botoesVisibilidade.forEach((botao) => {
    botao.addEventListener('click', () => {
        const idAlvo = botao.getAttribute('data-target');
        const inputAlvo = document.getElementById(idAlvo);
        if (!inputAlvo || inputAlvo.disabled) return;

        const mostrando = inputAlvo.type === 'text';
        inputAlvo.type = mostrando ? 'password' : 'text';
        botao.setAttribute('aria-pressed', String(!mostrando));
        const sufixo = idAlvo === 'confirmar-senha' ? 'confirmação de senha' : 'nova senha';
        botao.setAttribute('aria-label', `${mostrando ? 'Mostrar' : 'Ocultar'} ${sufixo}`);
        const icone = botao.querySelector('.ph');
        if (icone) {
            icone.className = `ph ${mostrando ? 'ph-eye' : 'ph-eye-slash'}`;
        }
    });
});

if (emailUrl) {
    campoEmail.value = emailUrl;
    if (emailExibicao) {
        emailExibicao.textContent = emailUrl;
    }
}

if (!token || !emailUrl) {
    // 3 - Caso C: O link de recuperação expirou (60 min.), gere um novo link.
    exibirMensagem('O link de recuperação expirou (60 min.), gere um novo link.', 'erro');
    definirEstadoCampos(true);
} else {
    campoNovaSenha.addEventListener('input', aoAlterarSenha);
    campoConfirmarSenha.addEventListener('input', aoAlterarSenha);

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        ocultarMensagem();
        limparErrosCampos();

        const novaSenha = campoNovaSenha.value;
        const confirmarSenha = campoConfirmarSenha.value;

        let primeiroInvalido = null;
        let mensagemTopo = '';

        // 3 - Caso B: A senha deve ter no mínimo 8 caracteres.
        if (novaSenha.length < 8) {
            const msg = 'A senha deve ter no mínimo 8 caracteres.';
            definirErroCampo(campoNovaSenha, 'erro-nova-senha', msg);
            primeiroInvalido ??= campoNovaSenha;
            mensagemTopo ||= msg;
        }

        // 3 - Caso A: As senhas digitadas não coincidem.
        if (!confirmarSenha || novaSenha !== confirmarSenha) {
            const msg = 'As senhas digitadas não coincidem.';
            definirErroCampo(campoConfirmarSenha, 'erro-confirmar-senha', msg);
            primeiroInvalido ??= campoConfirmarSenha;
            mensagemTopo ||= msg;
        }

        if (primeiroInvalido) {
            exibirMensagem(mensagemTopo, 'erro');
            atualizarRequisitos();
            primeiroInvalido.focus();
            return;
        }

        const textoOriginal = botaoRedefinir.textContent.trim();
        botaoRedefinir.disabled = true;
        botaoRedefinir.textContent = 'Salvando nova senha…';

        try {
            const resposta = await redefinirSenha({
                email: emailUrl,
                token: token,
                password: novaSenha,
                password_confirmation: confirmarSenha
            });

            definirEstadoCampos(true);
            botaoRedefinir.textContent = 'Senha atualizada!';
            exibirMensagem(resposta.message || resposta.mensagem || 'Senha atualizada com sucesso!', 'sucesso');
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 2000);
        } catch (erro) {
            const msg = String(erro?.message || '');
            // 3 - Caso C: O link de recuperação expirou (60 min.), gere um novo link.
            if (erro?.status === 400 || /expir|token|inv[aá]lid/i.test(msg)) {
                exibirMensagem('O link de recuperação expirou (60 min.), gere um novo link.', 'erro');
            } else {
                exibirMensagem(msg || 'O link de recuperação expirou (60 min.), gere um novo link.', 'erro');
            }
            botaoRedefinir.disabled = false;
            botaoRedefinir.textContent = textoOriginal;
        }
    });
}
