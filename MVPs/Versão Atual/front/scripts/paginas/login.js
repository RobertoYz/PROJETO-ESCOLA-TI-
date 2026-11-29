import {
    limparUsuarioLogado,
    realizarLogin,
    salvarToken,
    limparStartupAtiva,
    salvarTokenPendencia,
    salvarEmailPendencia,
    salvarAgenciaPendencia,
    limparDadosPendencia,
    salvarUsuarioLogado
} from '../servicos/servicoAutenticacao.js?v=20261205';
import { inicializarTema } from '../componentes/tema.js?v=20261205';

inicializarTema();

const formulario = document.getElementById('formulario-login');
const campoEmail = document.getElementById('campo-email');
const campoSenha = document.getElementById('campo-senha');
const botaoMostrarSenha = document.getElementById('botao-mostrar-senha');
const divMensagemErro = document.getElementById('mensagem-erro');
const botaoConfirmar = document.getElementById('botao-confirmar');

function definirErroCampo(campo, idErro, mensagem) {
    const elErro = document.getElementById(idErro);
    if (elErro) elErro.textContent = mensagem || '';
    if (campo) {
        if (mensagem) campo.setAttribute('aria-invalid', 'true');
        else campo.removeAttribute('aria-invalid');
    }
}

function exibirErro(mensagem) {
    divMensagemErro.replaceChildren();
    const icone = document.createElement('i');
    icone.className = 'ph-fill ph-x-circle';
    icone.setAttribute('aria-hidden', 'true');
    const texto = document.createElement('p');
    texto.textContent = mensagem;
    divMensagemErro.append(icone, texto);
    divMensagemErro.hidden = false;
}

function limparErro() {
    divMensagemErro.replaceChildren();
    divMensagemErro.hidden = true;
}

function limparErrosCampos() {
    definirErroCampo(campoEmail, 'erro-login-email', '');
    definirErroCampo(campoSenha, 'erro-login-senha', '');
}

// 3 - Mostrar ou esconder a senha digitada
botaoMostrarSenha?.addEventListener('click', () => {
    const mostrando = campoSenha.type === 'text';
    campoSenha.type = mostrando ? 'password' : 'text';
    botaoMostrarSenha.setAttribute('aria-pressed', String(!mostrando));
    botaoMostrarSenha.setAttribute('aria-label', mostrando ? 'Mostrar senha' : 'Ocultar senha');
    const icone = botaoMostrarSenha.querySelector('.ph');
    if (icone) {
        icone.className = `ph ${mostrando ? 'ph-eye' : 'ph-eye-slash'}`;
    }
});

[
    [campoEmail, 'erro-login-email'],
    [campoSenha, 'erro-login-senha']
].forEach(([campo, idErro]) => {
    campo?.addEventListener('input', () => {
        definirErroCampo(campo, idErro, '');
        if (!divMensagemErro.hidden) {
            limparErro();
        }
    });
});

formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    limparErro();
    limparErrosCampos();

    const email = campoEmail.value.trim();
    const senha = campoSenha.value;

    let primeiroInvalido = null;
    if (!email) {
        definirErroCampo(campoEmail, 'erro-login-email', 'Informe seu e-mail ou usuário.');
        primeiroInvalido ??= campoEmail;
    }
    if (!senha) {
        definirErroCampo(campoSenha, 'erro-login-senha', 'Informe sua senha.');
        primeiroInvalido ??= campoSenha;
    }

    if (primeiroInvalido) {
        exibirErro('Credenciais incorretas. Verifique seu e-mail e senha.');
        primeiroInvalido.focus();
        return;
    }

    botaoConfirmar.disabled = true;
    botaoConfirmar.textContent = 'Entrando…';

    try {
        const resposta = await realizarLogin({ email, password: senha });

        if (resposta.codigo === 'PAGAMENTO_PENDENTE' || resposta.codigo_erro === 'PAGAMENTO_PENDENTE') {
            const tokenPendencia = resposta.token_pendencia || resposta.access_token || resposta.token;
            salvarTokenPendencia(tokenPendencia || '');
            if (resposta.usuario) {
                salvarUsuarioLogado(resposta.usuario);
            }
            if (resposta.agencia) {
                salvarAgenciaPendencia(resposta.agencia);
            }
            salvarEmailPendencia(email);
            window.location.href = 'pagamento-pendente.html';
            return;
        }

        salvarToken(resposta.token || resposta.access_token);
        localStorage.setItem('tipo_acesso', resposta.tipo_acesso || 'agencia');
        if (resposta.tipo_acesso === 'portal_startup') {
            limparUsuarioLogado();
            limparStartupAtiva();
            limparDadosPendencia();
            sessionStorage.removeItem('dados_pre_cadastro');
            window.location.replace('portal-startup.html');
            return;
        }
        const usuario = resposta.dados?.usuario || resposta.usuario;
        if (usuario) {
            salvarUsuarioLogado(usuario);
        } else {
            salvarUsuarioLogado({ email });
        }
        limparStartupAtiva();
        sessionStorage.removeItem('dados_pre_cadastro');
        limparDadosPendencia();

        if (usuario?.perfil_acesso === 'admin_global') {
            window.location.href = 'admin-dashboard.html';
            return;
        }

        window.location.href = 'selecionar-startup.html';
    } catch (erro) {
        if (erro.status === 403 && (erro.dados?.codigo === 'CONSULTORIA_SUSPENSA' || erro.dados?.codigo_erro === 'CONSULTORIA_SUSPENSA')) {
            exibirErro('Acesso Suspenso: Esta consultoria foi suspensa pela administração global da plataforma. Entre em contato com o suporte para mais informações.');
            return;
        }

        if (erro.status === 403 && (erro.dados?.codigo === 'PAGAMENTO_PENDENTE' || erro.dados?.codigo_erro === 'PAGAMENTO_PENDENTE')) {
            const tokenPendencia = erro.dados.token_pendencia || erro.dados.access_token || erro.dados.token;
            salvarTokenPendencia(tokenPendencia || '');
            if (erro.dados.usuario) {
                salvarUsuarioLogado(erro.dados.usuario);
            }
            if (erro.dados.agencia) {
                salvarAgenciaPendencia(erro.dados.agencia);
            }
            salvarEmailPendencia(email);
            window.location.href = 'pagamento-pendente.html';
            return;
        }

        // 2 - Mensagem padrão do wireframe para credenciais incorretas (401/422)
        if (erro.status === 401 || erro.status === 422 || /credenciais|inválid|incorret/i.test(erro.message || '')) {
            exibirErro('Credenciais incorretas. Verifique seu e-mail e senha.');
        } else {
            exibirErro(erro.message || 'Credenciais incorretas. Verifique seu e-mail e senha.');
        }
    } finally {
        botaoConfirmar.disabled = false;
        botaoConfirmar.textContent = 'Acessar Sistema';
    }
});
