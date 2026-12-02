import './guardaPortal.js?v=20261218';
import { limparStartupAtiva } from './servicoAutenticacao.js?v=20261218';

export const CHAVE_AVISO_STARTUP_INDISPONIVEL = 'aviso_startup_indisponivel';
const MENSAGEM_STARTUP_INDISPONIVEL = 'A startup selecionada não está mais disponível. Escolha outra.';
const MENSAGEM_ERRO_GENERICA = 'Não foi possível concluir a operação agora. Tente novamente em instantes.';
const PADRAO_ERRO_TECNICO = /App\\Models|SQLSTATE|No query results/i;

// Páginas da conta: funcionam sem startup ativa e nunca redirecionam para a seleção.
export const PAGINAS_DA_CONTA = [
    'assinatura.html',
    'perfil.html',
    'equipe.html',
    'convidar-usuario.html',
    'permissoes-usuario.html',
    'minhas-startups.html',
    'cadastrar-startup.html',
    'selecionar-startup.html'
];

function paginaAtual() {
    if (typeof window === 'undefined' || !window.location) return '';
    return window.location.pathname.split('/').pop().toLowerCase();
}

/**
 * Indica se a resposta da API significa que a startup ativa salva no navegador
 * não existe mais (apagada ou de outra conta).
 */
export function respostaIndicaStartupInexistente(status, dados) {
    const mensagem = String(dados?.message || '');
    if (status === 404) {
        const marcador = 'No query results for model [App\\Models\\Startup]';
        if (!mensagem.includes(marcador)) return false;
        // Só é a startup ativa se o id citado for o dela (ex.: edição de outra startup por ?id=).
        const idCitado = mensagem.slice(mensagem.indexOf(marcador) + marcador.length).trim().split(/\s+/)[0];
        const idAtivo = localStorage.getItem('startup_ativa_id');
        return !idCitado || !idAtivo || idCitado === idAtivo;
    }
    if (status === 403) {
        return mensagem.includes('A startup selecionada não pertence à sua consultoria');
    }
    return false;
}

/**
 * Limpa a startup ativa inválida, guarda o aviso e leva o usuário para a seleção
 * (exceto quando ele já está em uma página da conta).
 */
export function tratarStartupIndisponivel() {
    limparStartupAtiva();
    try {
        sessionStorage.setItem(CHAVE_AVISO_STARTUP_INDISPONIVEL, MENSAGEM_STARTUP_INDISPONIVEL);
    } catch (_) {}
    if (!PAGINAS_DA_CONTA.includes(paginaAtual()) && typeof window !== 'undefined') {
        window.location.replace('selecionar-startup.html');
    }
}

// Detecta se o aplicativo está rodando em ambiente Capacitor (APK Android)
const ehCapacitorApp = typeof window !== 'undefined' && (
    window.Capacitor !== undefined ||
    window.location.protocol === 'capacitor:' ||
    (window.location.hostname === 'localhost' && window.location.protocol === 'https:') ||
    (typeof navigator !== 'undefined' && navigator.userAgent && (navigator.userAgent.includes('wv') || navigator.userAgent.includes('Capacitor')))
);

// Se for Capacitor (APK no celular) ou domínio de produção, SEMPRE consome o servidor oficial na nuvem!
// Só usa localhost se for explicitamente navegador desktop de desenvolvimento
const ehDevNavegadorLocal = typeof window !== 'undefined' &&
    !ehCapacitorApp &&
    (
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname === 'localhost' ||
        window.location.protocol === 'file:' ||
        window.location.hostname === ''
    );

const URL_PADRAO = ehDevNavegadorLocal
    ? 'http://127.0.0.1:8000/api'
    : 'https://anjonexus.com.br/api';

const customApiSalva = localStorage.getItem('api_base_url_custom');
if (customApiSalva && customApiSalva.includes('intalenti.com.br')) {
    localStorage.removeItem('api_base_url_custom');
}

export const URL_BASE_API = (customApiSalva && !customApiSalva.includes('intalenti.com.br'))
    ? customApiSalva
    : URL_PADRAO;

let urlBaseEfetiva = URL_BASE_API;

if (typeof window !== 'undefined') {
    const marcarCapacitor = () => {
        const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
        if (
            window.Capacitor !== undefined ||
            window.location.protocol === 'capacitor:' ||
            /\bwv\b/i.test(ua) ||
            /Android.*Version\/\d+/i.test(ua)
        ) {
            document.body?.classList.add('is-capacitor');
        }
    };
    marcarCapacitor();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', marcarCapacitor);
    }
}

export async function requisicaoApi(endpoint, opcoes = {}) {
    const tokenPendencia = sessionStorage.getItem('token_pendencia') || localStorage.getItem('token_pendencia');
    const tokenAutenticacao = localStorage.getItem('token_autenticacao');
    const ehFluxoPendencia = endpoint.includes('/pagamentos/consultar-anterior')
        || endpoint.includes('/planos/gerar-nova-cobranca')
        || endpoint.includes('/auth/cancelar-cadastro-pendente')
        || (typeof window !== 'undefined' && (
            window.location.pathname.includes('pagamento-pendente')
            || window.location.search.includes('modo=renovacao')
        ));

    const token = ehFluxoPendencia
        ? (tokenPendencia || tokenAutenticacao)
        : (tokenAutenticacao || tokenPendencia);

    const startupAtivaId = localStorage.getItem('startup_ativa_id');

    const cabecalhos = {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        ...(opcoes.headers || {})
    };

    if (token && endpoint !== '/auth/login' && !cabecalhos['Authorization']) {
        cabecalhos['Authorization'] = `Bearer ${token}`;
    }

    if (ehFluxoPendencia && tokenPendencia && !cabecalhos['X-Pending-Token']) {
        cabecalhos['X-Pending-Token'] = tokenPendencia;
    }

    // O e-mail não é mais enviado: a API só identifica a conta pendente pelo token (auditoria A1)

    if (startupAtivaId && !cabecalhos['X-Startup-Id']) {
        cabecalhos['X-Startup-Id'] = startupAtivaId;
    }

    if (typeof window !== 'undefined' && window.location?.href) {
        cabecalhos['X-Frontend-Url'] = window.location.href;
    }

    let resposta;
    try {
        resposta = await fetch(`${urlBaseEfetiva}${endpoint}`, {
            ...opcoes,
            headers: cabecalhos
        });
    } catch (networkError) {
        // Fallback inteligente: se o ambiente local (127.0.0.1:8000) estiver offline,
        // consome a API oficial na nuvem automaticamente para permitir testes no Live Server
        if (urlBaseEfetiva.includes('127.0.0.1:8000') || urlBaseEfetiva.includes('localhost:8000')) {
            try {
                resposta = await fetch(`https://anjonexus.com.br/api${endpoint}`, {
                    ...opcoes,
                    headers: cabecalhos
                });
                urlBaseEfetiva = 'https://anjonexus.com.br/api';
            } catch (fallbackError) {
                throw networkError;
            }
        } else {
            throw networkError;
        }
    }

    // Se o backend local (127.0.0.1:8000) retornar erro 500 (banco local offline/desconfigurado),
    // tenta fallback automático para a API oficial na nuvem apenas se a resposta for válida
    if (resposta && resposta.status >= 500 && (urlBaseEfetiva.includes('127.0.0.1:8000') || urlBaseEfetiva.includes('localhost:8000'))) {
        try {
            const respostaCloud = await fetch(`https://anjonexus.com.br/api${endpoint}`, {
                ...opcoes,
                headers: cabecalhos
            });
            if (respostaCloud.ok) {
                resposta = respostaCloud;
                urlBaseEfetiva = 'https://anjonexus.com.br/api';
            }
        } catch (_) {}
    }

    if (resposta.ok && opcoes.respostaArquivo) return resposta;
    if (resposta.ok && opcoes.respostaBlob) return resposta.blob();

    let dados = null;
    try {
        dados = await resposta.json();
    } catch (erro) {
        dados = {};
    }

    if (!resposta.ok) {
        let mensagemErro = dados.message || 'Ocorreu um erro na comunicação com o servidor.';
        if (dados.errors) {
            const primeiroErro = Object.values(dados.errors)[0];
            if (Array.isArray(primeiroErro) && primeiroErro.length > 0) {
                mensagemErro = primeiroErro[0];
            }
        }

        if (respostaIndicaStartupInexistente(resposta.status, dados)) {
            tratarStartupIndisponivel();
            mensagemErro = MENSAGEM_STARTUP_INDISPONIVEL;
        } else if (PADRAO_ERRO_TECNICO.test(String(mensagemErro))) {
            // Nunca exibe ao usuário mensagens internas do Laravel
            mensagemErro = MENSAGEM_ERRO_GENERICA;
        }
        if (dados && typeof dados.message === 'string' && PADRAO_ERRO_TECNICO.test(dados.message)) {
            dados.message = mensagemErro;
        }

        // Intercepta bloqueio por Pagamento Pendente em qualquer chamada da API
        if (resposta.status === 403 && (dados.codigo === 'PAGAMENTO_PENDENTE' || dados.codigo_erro === 'PAGAMENTO_PENDENTE')) {
            const tokenPend = dados.token_pendencia || dados.access_token || dados.token;
            if (tokenPend) {
                sessionStorage.setItem('token_pendencia', tokenPend);
                localStorage.setItem('token_pendencia', tokenPend);
            }
            if (dados.usuario?.email) {
                sessionStorage.setItem('email_pendencia', dados.usuario.email);
                localStorage.setItem('email_pendencia', dados.usuario.email);
            }
            if (dados.agencia) {
                try {
                    sessionStorage.setItem('agencia_pendencia', JSON.stringify(dados.agencia));
                    localStorage.setItem('agencia_pendencia', JSON.stringify(dados.agencia));
                } catch (_) {}
            }

            // Se o usuário estiver navegando em páginas internas protegidas, redireciona para a tela de pendência
            if (typeof window !== 'undefined' && window.location) {
                try {
                    const usuarioSalvo = JSON.parse(sessionStorage.getItem('usuario_logado') || localStorage.getItem('usuario_logado') || '{}');
                    if (usuarioSalvo?.perfil_acesso === 'admin_global') {
                        return dados;
                    }
                } catch (_) {}

                const caminho = window.location.pathname.toLowerCase();
                const ehTelaPublicaOuPendencia = caminho.includes('login')
                    || caminho.includes('cadastro')
                    || caminho.includes('esqueci-senha')
                    || caminho.includes('redefinir-senha')
                    || caminho.includes('aceitar-convite')
                    || caminho.includes('selecionar-plano')
                    || caminho.includes('admin-dashboard')
                    || caminho.includes('pagamento-pendente');

                if (!ehTelaPublicaOuPendencia) {
                    window.location.href = 'pagamento-pendente.html';
                }
            }
        }

        if (resposta.status === 401 && typeof window !== 'undefined' && window.location) {
            const caminho = window.location.pathname.toLowerCase();
            const ehTelaPublica = caminho.includes('login')
                || caminho.includes('cadastro')
                || caminho.includes('esqueci-senha')
                || caminho.includes('redefinir-senha')
                || caminho.includes('aceitar-convite')
                || caminho.includes('selecionar-plano')
                || caminho.includes('escolher-pagamento')
                || caminho.includes('pagamento-pendente')
                || caminho.includes('baixar-app')
                || caminho.endsWith('/index.html')
                || caminho.endsWith('/front/');

            if (!ehTelaPublica && !endpoint.includes('/auth/login')) {
                localStorage.removeItem('tipo_acesso');
                localStorage.removeItem('token_autenticacao');
                localStorage.removeItem('usuario_logado');
                window.location.href = 'login.html';
            }
        }

        const erroPersonalizado = new Error(mensagemErro);
        erroPersonalizado.status = resposta.status;
        erroPersonalizado.dados = dados;
        throw erroPersonalizado;
    }

    return dados;
}

export const requisitarApi = requisicaoApi;

// Verificação automática de atualização do APK (estilo Play Store)
function exibirModalAtualizacaoApp(remoto, versaoInstalada) {
    if (document.getElementById('anjo-modal-atualizacao-app')) return;

    const overlay = document.createElement('div');
    overlay.id = 'anjo-modal-atualizacao-app';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(4,6,12,0.82);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;z-index:20000;padding:16px;';

    const card = document.createElement('div');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.style.cssText = 'background:#111622;border:1px solid rgba(59,130,246,0.4);border-radius:16px;max-width:380px;width:100%;padding:22px;color:#f8fafc;box-shadow:0 20px 50px rgba(0,0,0,0.75);font-family:inherit;display:flex;flex-direction:column;gap:14px;';

    const titulo = `Nova versão disponível (${remoto.versao || 'nova'})`;
    const subtitulo = versaoInstalada ? `Versão instalada: ${versaoInstalada}` : 'Atualização do aplicativo';
    const msg = remoto.mensagem || 'Atualize o aplicativo Anjo Nexus para receber as últimas melhorias.';
    const urlOriginal = remoto.url_download || 'https://anjonexus.com.br/downloads/anjonexus.apk';
    // Usar subdominio www. força o Capacitor WebView a abrir no navegador externo (Chrome) para baixar o APK
    const url = urlOriginal.replace('https://anjonexus.com.br/', 'https://www.anjonexus.com.br/');

    card.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:44px;height:44px;border-radius:12px;background:rgba(37,99,235,0.18);border:1px solid rgba(59,130,246,0.35);display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0;">🚀</div>
            <div>
                <div style="font-size:1rem;font-weight:700;color:#fff;line-height:1.25;">${titulo}</div>
                <div style="font-size:0.78rem;color:#94a3b8;margin-top:2px;">${subtitulo}</div>
            </div>
        </div>
        <p style="font-size:0.88rem;color:#cbd5e1;line-height:1.45;margin:0;">${msg}</p>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:4px;">
            ${remoto.obrigatoria ? '' : '<button type="button" id="btnAdiarAtualizacaoApp" style="background:transparent;border:1px solid #334155;color:#cbd5e1;padding:10px 14px;border-radius:10px;font-size:0.86rem;font-weight:600;cursor:pointer;">Agora não</button>'}
            <a id="btnAtualizarAppAgora" href="${url}" target="_blank" rel="noopener" style="background:#2563eb;border:none;color:#fff;padding:10px 18px;border-radius:10px;font-size:0.86rem;font-weight:700;cursor:pointer;flex:1;text-align:center;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">Atualizar agora</a>
        </div>
    `;

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    card.querySelector('#btnAtualizarAppAgora')?.addEventListener('click', (e) => {
        e.preventDefault();
        window.location.href = url;
    });

    card.querySelector('#btnAdiarAtualizacaoApp')?.addEventListener('click', () => {
        try { sessionStorage.setItem('app_update_dispensado', '1'); } catch (_) {}
        overlay.remove();
    });
}

async function obterBuildInstalado() {
    try {
        if (window.Capacitor?.Plugins?.App?.getInfo) {
            const info = await window.Capacitor.Plugins.App.getInfo();
            if (info?.build) {
                return { build: Number(info.build), version: info.version || '' };
            }
        }
    } catch (_) {}

    return { build: 3, version: '1.2' };
}

async function verificarAtualizacaoApp() {
    if (typeof window === 'undefined' || !ehCapacitorApp) return;

    try {
        const [info, resp] = await Promise.all([
            obterBuildInstalado(),
            fetch(`https://anjonexus.com.br/app-versao.json?t=${Date.now()}`, { cache: 'no-store' })
        ]);

        if (!resp.ok) return;
        const remoto = await resp.json();
        const buildAtual = Number(info?.build || 0);
        const buildMinimo = Number(remoto?.build_minimo || 0);

        if (buildAtual > 0 && buildMinimo > buildAtual) {
            if (!remoto.obrigatoria) {
                try {
                    if (sessionStorage.getItem('app_update_dispensado') === '1') return;
                } catch (_) {}
            }
            exibirModalAtualizacaoApp(remoto, info?.version);
        }
    } catch (_) {}
}

if (typeof window !== 'undefined' && ehCapacitorApp) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(verificarAtualizacaoApp, 1500));
    } else {
        setTimeout(verificarAtualizacaoApp, 1500);
    }
}
