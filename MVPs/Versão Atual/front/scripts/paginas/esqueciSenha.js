import { solicitarRecuperacaoSenha } from '../servicos/servicoAutenticacao.js?v=20261215';
import { inicializarTema } from '../componentes/tema.js?v=20261215';

inicializarTema();

const formulario = document.getElementById('form-esqueci-senha');
const campoEmail = document.getElementById('email');
const botaoEnviar = document.getElementById('botao-enviar');
const caixaMensagem = document.getElementById('mensagem-feedback');
const erroEmailEl = document.getElementById('erro-esqueci-email');

function definirErroEmail(mensagem) {
    if (erroEmailEl) erroEmailEl.textContent = mensagem || '';
    if (campoEmail) {
        if (mensagem) campoEmail.setAttribute('aria-invalid', 'true');
        else campoEmail.removeAttribute('aria-invalid');
    }
}

const TEMPO_COOLDOWN_SEGUNDOS = 30;
const TEXTO_PADRAO_BOTAO = 'Enviar Link Recuperação';
let timerCooldown = null;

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

function emailEhValido(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// 3 - Timer de 30 segundos no próprio botão, voltando para "Enviar Link Recuperação" ao finalizar
function iniciarCooldown(segundos = TEMPO_COOLDOWN_SEGUNDOS) {
    if (timerCooldown) {
        clearInterval(timerCooldown);
    }

    let restante = segundos;
    botaoEnviar.disabled = true;
    botaoEnviar.textContent = `Reenviar em ${restante} s`;

    timerCooldown = setInterval(() => {
        restante -= 1;
        if (restante <= 0) {
            clearInterval(timerCooldown);
            timerCooldown = null;
            botaoEnviar.disabled = false;
            botaoEnviar.textContent = TEXTO_PADRAO_BOTAO;
            return;
        }
        botaoEnviar.textContent = `Reenviar em ${restante} s`;
    }, 1000);
}

campoEmail.addEventListener('input', () => {
    definirErroEmail('');
    if (!caixaMensagem.hidden && caixaMensagem.classList.contains('alerta-erro')) {
        ocultarMensagem();
    }
});

formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (timerCooldown) {
        return;
    }

    ocultarMensagem();
    definirErroEmail('');
    const email = campoEmail.value.trim().toLowerCase();

    // 2 - Caso A: Mensagem vermelha SOMENTE após clicar em Enviar Link Recuperação
    if (!email || !emailEhValido(email)) {
        definirErroEmail('Informe um endereço de e-mail válido.');
        exibirMensagem('Informe um endereço de e-mail válido.', 'erro');
        campoEmail.focus();
        return;
    }

    botaoEnviar.disabled = true;
    botaoEnviar.textContent = 'Verificando e enviando…';

    try {
        const resposta = await solicitarRecuperacaoSenha(email);
        // 2 - Caso B: Mensagem VERDE de confirmação
        exibirMensagem(
            resposta.message || resposta.mensagem || 'Enviamos um link de recuperação para o seu e-mail! Verifique sua caixa de entrada e o spam.',
            'sucesso'
        );
        iniciarCooldown(TEMPO_COOLDOWN_SEGUNDOS);
    } catch (erro) {
        exibirMensagem(erro.message || 'Informe um endereço de e-mail válido.', 'erro');
        botaoEnviar.disabled = false;
        botaoEnviar.textContent = TEXTO_PADRAO_BOTAO;
    }
});
