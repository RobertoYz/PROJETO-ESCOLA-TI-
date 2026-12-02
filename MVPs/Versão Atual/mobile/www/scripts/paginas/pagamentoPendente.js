import {
    consultarPagamentoAnterior,
    cancelarCadastroPendente,
    obterTokenPendencia,
    obterEmailPendencia,
    obterAgenciaPendencia,
    salvarAgenciaPendencia,
    obterUsuarioLogado,
    limparDadosPendencia,
    salvarToken,
    removerToken
} from '../servicos/servicoAutenticacao.js?v=20261218';
import { inicializarTema } from '../componentes/tema.js?v=20261218';

inicializarTema();

let tokenPendencia = obterTokenPendencia();
let emailPendencia = obterEmailPendencia();
const agenciaPendencia = obterAgenciaPendencia();

const usuarioVerificacao = obterUsuarioLogado();
if (usuarioVerificacao?.perfil_acesso === 'admin_global') {
    window.location.replace('admin-dashboard.html');
}

// Fallback de resiliência: resgata e-mail do cache do usuário caso não esteja explícito no storage de pendência
if (!emailPendencia) {
    const usuarioLogado = obterUsuarioLogado();
    if (usuarioLogado?.email) {
        emailPendencia = usuarioLogado.email;
    } else {
        try {
            const preCadastro = sessionStorage.getItem('dados_pre_cadastro');
            if (preCadastro) {
                const parsed = JSON.parse(preCadastro);
                if (parsed.email) emailPendencia = parsed.email;
            }
        } catch (_) {}
    }
}

// Sem token não há como identificar a conta (o e-mail serve só para exibição): volta ao login
if (!tokenPendencia && !localStorage.getItem('token_autenticacao')) {
    window.location.href = 'login.html';
}

const emailDestaque = document.getElementById('email-destaque');
const linhaAgencia = document.getElementById('linha-agencia');
const agenciaDestaque = document.getElementById('agencia-destaque');
const mensagemFeedback = document.getElementById('mensagem-feedback');
const botaoConsultarAnterior = document.getElementById('botao-consultar-anterior');
const botaoGerarNova = document.getElementById('botao-gerar-nova');
const botaoCancelarConta = document.getElementById('botao-cancelar-conta');
const painelConfirmacao = document.getElementById('painel-confirmacao');
const botaoConfirmarExclusaoSim = document.getElementById('botao-confirmar-exclusao-sim');
const botaoConfirmarExclusaoNao = document.getElementById('botao-confirmar-exclusao-nao');

// Inicializa dados corporativos na tela
if (emailDestaque && emailPendencia) {
    emailDestaque.textContent = emailPendencia;
}

if (linhaAgencia && agenciaDestaque && agenciaPendencia?.nome) {
    agenciaDestaque.textContent = agenciaPendencia.nome;
    linhaAgencia.hidden = false;
}

function exibirFeedback(mensagem, tipo = 'erro') {
    if (!mensagemFeedback) return;
    mensagemFeedback.textContent = mensagem;
    mensagemFeedback.hidden = false;

    const variantes = { erro: 'erro', sucesso: 'sucesso', alerta: 'aviso' };
    mensagemFeedback.className = 'alerta alerta-' + variantes[tipo];
    mensagemFeedback.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function limparFeedback() {
    if (!mensagemFeedback) return;
    mensagemFeedback.textContent = '';
    mensagemFeedback.hidden = true;

}

// =========================================================================
// OPÇÃO 1 - Consultar Conciliação Bancária do Pagamento
// =========================================================================
botaoConsultarAnterior?.addEventListener('click', async () => {
    limparFeedback();
    botaoConsultarAnterior.disabled = true;
    const textoOriginal = botaoConsultarAnterior.textContent;
    botaoConsultarAnterior.setAttribute('aria-busy', 'true');
    botaoConsultarAnterior.textContent = 'Consultando cobrança…';

    try {
        const resposta = await consultarPagamentoAnterior();

        mostrarPix({});
        if (resposta.pago) {
            exibirFeedback('Pagamento confirmado com sucesso! Redirecionando para o ambiente corporativo...', 'sucesso');
            limparDadosPendencia();

            const tokenPleno = resposta.token || resposta.access_token;
            if (tokenPleno) {
                salvarToken(tokenPleno);
                setTimeout(() => {
                    window.location.href = 'selecionar-startup.html';
                }, 1400);
            } else {
                setTimeout(() => {
                    window.location.href = 'login.html';
                }, 1400);
            }
            return;
        }

        if (resposta.expirado) {
            invalidarCobranca();
            exibirFeedback('A cobrança PIX anterior expirou. Selecione "Gerar nova cobrança" abaixo para emitir uma nova chave.', 'alerta');
            return;
        }

        const urlCheckout = resposta.url_checkout
            || (resposta.dados && resposta.dados.url_checkout);

        if (mostrarPix(resposta.dados || resposta)) return;
        if (/^https?:\/\//i.test(urlCheckout)) {
            exibirFeedback('Cobrança em aberto localizada. Redirecionando para a tela de pagamento...', 'alerta');
            setTimeout(() => {
                window.location.href = urlCheckout;
            }, 1000);
        } else {
            invalidarCobranca();
            exibirFeedback('A cobrança PIX anterior expirou ou não está mais ativa. Gere uma nova cobrança para prosseguir.', 'alerta');
        }

    } catch (erro) {
        const mensagemErro = erro.message || '';

        // Bloqueio administrativo soberano
        if (erro.status === 403 && (erro.dados?.codigo === 'CONSULTORIA_SUSPENSA' || erro.dados?.codigo_erro === 'CONSULTORIA_SUSPENSA' || mensagemErro.toLowerCase().includes('bloqueio administrativo') || mensagemErro.toLowerCase().includes('suspenso'))) {
            invalidarCobranca();
            exibirFeedback(mensagemErro || 'Acesso Suspenso: Esta consultoria foi suspensa pela administração global. Entre em contato com o suporte.');
            if (botaoGerarNova) botaoGerarNova.disabled = true;
            return;
        }

        // Fallback: caso a url esteja gravada em cache e o pagamento ainda esteja dentro do prazo
        if ((erro.status === 401 || mensagemErro.toLowerCase().includes('unauthenticated')) && agenciaPendencia) {
            const urlSalva = agenciaPendencia.url_checkout;
            const expiraEm = agenciaPendencia.pagamento_expira_em ? new Date(agenciaPendencia.pagamento_expira_em) : null;
            const aindaValido = !expiraEm || expiraEm > new Date();
            if (/^https?:\/\//i.test(urlSalva) && aindaValido) {
                window.location.href = urlSalva;
                return;
            }
        }

        if (mensagemErro.toLowerCase().includes('expirou') || mensagemErro.toLowerCase().includes('expirado') || erro.status === 410 || erro.status === 400) {
            invalidarCobranca();
            exibirFeedback('O pagamento anterior expirou. Por favor, utilize a opção "Gerar nova cobrança" abaixo.', 'alerta');
        } else {
            exibirFeedback(mensagemErro || 'Não foi possível consultar a conciliação bancária. Gere uma nova cobrança.');
        }
    } finally {
        botaoConsultarAnterior.disabled = false;
        botaoConsultarAnterior.textContent = textoOriginal;
        botaoConsultarAnterior.removeAttribute('aria-busy');
    }
});

// =========================================================================
// OPÇÃO 2 - Gerar Nova Cobrança (Escolher Plano)
// =========================================================================
botaoGerarNova?.addEventListener('click', () => {
    window.location.href = 'selecionar-plano.html?modo=renovacao';
});

// =========================================================================
// OPÇÃO 3 - Cancelar Contratação e Excluir Cadastro
// =========================================================================
botaoCancelarConta?.addEventListener('click', () => {
    limparFeedback();
    if (painelConfirmacao) {
        painelConfirmacao.hidden = false;
        botaoCancelarConta.hidden = true;
        botaoConfirmarExclusaoNao.focus();
    }
});

botaoConfirmarExclusaoNao?.addEventListener('click', () => {
    if (painelConfirmacao) {
        painelConfirmacao.hidden = true;
        botaoCancelarConta.hidden = false;
        botaoCancelarConta.focus();
    }
});

botaoConfirmarExclusaoSim?.addEventListener('click', async () => {
    limparFeedback();
    botaoConfirmarExclusaoSim.setAttribute('aria-busy', 'true');
    botaoConfirmarExclusaoSim.disabled = true;
    botaoConfirmarExclusaoNao.disabled = true;
    botaoConfirmarExclusaoSim.textContent = 'Cancelando...';

    try {
        await cancelarCadastroPendente();

        limparDadosPendencia();
        removerToken();
        sessionStorage.removeItem('dados_pre_cadastro');

        exibirFeedback('O cadastro pendente foi cancelado com sucesso. O e-mail corporativo está liberado para novo registro.', 'sucesso');
        setTimeout(() => {
            window.location.href = 'cadastro.html';
        }, 1200);

    } catch (erro) {
        exibirFeedback(erro.message || 'Erro ao cancelar cadastro pendente.');
        botaoConfirmarExclusaoSim.removeAttribute('aria-busy');
        botaoConfirmarExclusaoSim.disabled = false;
        botaoConfirmarExclusaoNao.disabled = false;
        botaoConfirmarExclusaoSim.textContent = 'Sim, cancelar e excluir';
    }
});

function invalidarCobranca() {
    mostrarPix({});
    if (!agenciaPendencia) return;
    for (const campo of ['url_checkout', 'pix_copia_cola', 'brCode', 'qr_code_url', 'brCodeBase64']) {
        delete agenciaPendencia[campo];
    }
    salvarAgenciaPendencia(agenciaPendencia);
}

function mostrarPix(dados) {
    document.getElementById('copiar-pix').textContent = 'Copiar código PIX';
    const codigo = dados.pix_copia_cola || dados.brCode || '';
    const imagem = dados.qr_code_url || dados.brCodeBase64 || '';
    const temImagem = /^(https?:\/\/|data:image\/png;base64,)/i.test(imagem);
    const qr = document.getElementById('qr-pix');
    qr.hidden = !temImagem;
    if (temImagem) qr.src = imagem;
    document.getElementById('codigo-pix').value = codigo;
    document.getElementById('rotulo-pix').hidden = !codigo;
    document.getElementById('copiar-pix').hidden = !codigo;
    document.getElementById('painel-pix').hidden = !codigo && !temImagem;
    return Boolean(codigo || temImagem);
}

if (agenciaPendencia && (!agenciaPendencia.pagamento_expira_em || new Date(agenciaPendencia.pagamento_expira_em) > new Date())) {
    mostrarPix(agenciaPendencia);
}

const copiarPix = document.getElementById('copiar-pix');
copiarPix.addEventListener('click', async () => {
    const campo = document.getElementById('codigo-pix');
    try {
        await navigator.clipboard.writeText(campo.value);
        copiarPix.textContent = 'Copiado';
    } catch {
        campo.focus();
        campo.select();
        exibirFeedback('Selecione a opção de copiar do seu dispositivo.', 'alerta');
    }
});

// Verificação automática ao retornar do checkout externo (especialmente no APK)
let verificandoRetornoPagamento = false;
async function verificarPagamentoAutomaticoRetorno() {
    if (verificandoRetornoPagamento || (!tokenPendencia && !localStorage.getItem('token_autenticacao'))) return;
    verificandoRetornoPagamento = true;
    try {
        const resposta = await consultarPagamentoAnterior();
        if (resposta?.pago) {
            exibirFeedback('Pagamento confirmado! Liberando seu acesso...', 'sucesso');
            limparDadosPendencia();
            const tokenPleno = resposta.token || resposta.access_token;
            if (tokenPleno) {
                salvarToken(tokenPleno);
                setTimeout(() => { window.location.href = 'selecionar-startup.html'; }, 1000);
            } else {
                setTimeout(() => { window.location.href = 'login.html'; }, 1000);
            }
        }
    } catch (_) {
    } finally {
        setTimeout(() => { verificandoRetornoPagamento = false; }, 3000);
    }
}

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) verificarPagamentoAutomaticoRetorno();
});
window.addEventListener('focus', verificarPagamentoAutomaticoRetorno);

if (new URLSearchParams(window.location.search).get('aguardando') === '1') {
    exibirFeedback('Finalize o pagamento na janela aberta. Ao retornar para o app, validaremos automaticamente — ou toque em "Já realizei o pagamento".', 'alerta');
}
