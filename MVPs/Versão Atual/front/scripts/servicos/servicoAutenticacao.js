import { requisicaoApi } from './api.js?v=20261214';

const CHAVE_TOKEN = 'token_autenticacao';
const CHAVE_TOKEN_PENDENCIA = 'token_pendencia';
const CHAVE_EMAIL_PENDENCIA = 'email_pendencia';
const CHAVE_AGENCIA_PENDENCIA = 'agencia_pendencia';
const CHAVE_STARTUP_ID = 'startup_ativa_id';
const CHAVE_STARTUP_NOME = 'startup_ativa_nome';
const CHAVE_USUARIO = 'usuario_logado';
const CHAVE_USUARIO_NOME = 'usuario_nome';
const CHAVE_USUARIO_EMAIL = 'usuario_email';
const CHAVE_PERFIL_ATUALIZADO_EM = 'perfil_atualizado_em';
const INTERVALO_CACHE_PERFIL_MS = 10 * 60 * 1000; // 10 minutos

export function salvarUsuarioLogado(usuario) {
    if (!usuario) return;
    try {
        const atual = obterUsuarioLogado() || {};
        const perfilAcesso = usuario.perfil_acesso || atual.perfil_acesso || 'consultor_admin';
        const isOwner = typeof usuario.is_owner === 'boolean'
            ? usuario.is_owner
            : (typeof atual.is_owner === 'boolean' ? atual.is_owner : perfilAcesso === 'consultor_admin');
        const permissoes = Array.isArray(usuario.permissoes)
            ? usuario.permissoes
            : (Array.isArray(atual.permissoes) ? atual.permissoes : null);

        const dadosConsolidados = {
            id: usuario.id ?? atual.id ?? null,
            name: usuario.name || usuario.nome || atual.name || '',
            email: usuario.email || atual.email || '',
            perfil_acesso: perfilAcesso,
            status: usuario.status || atual.status || 'ativo',
            is_owner: isOwner,
            permissoes: permissoes
        };
        localStorage.setItem(CHAVE_USUARIO, JSON.stringify(dadosConsolidados));
        if (dadosConsolidados.name) {
            localStorage.setItem(CHAVE_USUARIO_NOME, dadosConsolidados.name);
        }
        if (dadosConsolidados.email) {
            localStorage.setItem(CHAVE_USUARIO_EMAIL, dadosConsolidados.email);
        }
    } catch (_) { }
}

export function usuarioEhTitular(usuario = null) {
    const u = usuario || obterUsuarioLogado();
    if (!u) return false;
    if (typeof u.is_owner === 'boolean') return u.is_owner;
    return u.perfil_acesso === 'consultor_admin' || u.perfil_acesso === 'admin_global';
}

export function usuarioTemPermissao(codigoPermissao, usuario = null) {
    const u = usuario || obterUsuarioLogado();
    if (!u) return false;
    if (u.status && u.status !== 'ativo') return false;
    if (usuarioEhTitular(u)) return true;
    if (codigoPermissao === 'assinatura.gerenciar') return false;

    if (Array.isArray(u.permissoes)) {
        return u.permissoes.includes(codigoPermissao);
    }

    if (u.perfil_acesso === 'consultor_padrao') {
        return ['startups.criar_editar', 'kanban.gerenciar', 'minutas.gerenciar'].includes(codigoPermissao);
    }

    return u.perfil_acesso === 'consultor_admin';
}

export function obterUsuarioLogado() {
    try {
        const bruto = localStorage.getItem(CHAVE_USUARIO);
        if (bruto) {
            const parsed = JSON.parse(bruto);
            if (parsed && (parsed.name || parsed.email)) {
                return parsed;
            }
        }
    } catch (_) { }

    const nomeSalvo = localStorage.getItem(CHAVE_USUARIO_NOME);
    const emailSalvo = localStorage.getItem(CHAVE_USUARIO_EMAIL);
    if (nomeSalvo || emailSalvo) {
        return { name: nomeSalvo || '', email: emailSalvo || '', perfil_acesso: 'consultor_admin' };
    }

    try {
        const preCadastro = sessionStorage.getItem('dados_pre_cadastro');
        if (preCadastro) {
            const parsedPre = JSON.parse(preCadastro);
            if (parsedPre && (parsedPre.name || parsedPre.email)) {
                return { name: parsedPre.name || '', email: parsedPre.email || '' };
            }
        }
    } catch (_) { }

    return null;
}

export function limparUsuarioLogado() {
    try {
        localStorage.removeItem(CHAVE_USUARIO);
        localStorage.removeItem(CHAVE_USUARIO_NOME);
        localStorage.removeItem(CHAVE_USUARIO_EMAIL);
        sessionStorage.removeItem(CHAVE_PERFIL_ATUALIZADO_EM);
        sessionStorage.removeItem('assinatura_atual_cache');
        sessionStorage.removeItem('assinatura_atualizada_em');
    } catch (_) { }
}

export async function obterPerfilUsuario(forcarAtualizacao = false) {
    if (!forcarAtualizacao) {
        try {
            const usuarioSalvo = obterUsuarioLogado();
            const ultimoFetch = sessionStorage.getItem(CHAVE_PERFIL_ATUALIZADO_EM);
            if (usuarioSalvo && ultimoFetch) {
                const diff = Date.now() - Number(ultimoFetch);
                if (!Number.isNaN(diff) && diff < INTERVALO_CACHE_PERFIL_MS) {
                    return usuarioSalvo;
                }
            }
        } catch (_) { }
    }

    try {
        const resposta = await requisicaoApi('/auth/perfil', {
            method: 'GET'
        });
        const usuario = resposta.usuario || resposta.dados?.usuario || resposta;
        if (usuario && (usuario.name || usuario.email)) {
            salvarUsuarioLogado(usuario);
            try {
                sessionStorage.setItem(CHAVE_PERFIL_ATUALIZADO_EM, String(Date.now()));
            } catch (_) { }
            return usuario;
        }
    } catch (_) {
        // Fallback silencioso para cache local caso endpoint não responda
    }
    return obterUsuarioLogado();
}

export async function atualizarPerfilUsuario(dados) {
    try {
        const resposta = await requisicaoApi('/auth/perfil', {
            method: 'PUT',
            body: JSON.stringify(dados)
        });
        const usuarioAtualizado = resposta.usuario || resposta.dados?.usuario || {
            name: dados.name,
            email: dados.email
        };
        salvarUsuarioLogado(usuarioAtualizado);
        return resposta;
    } catch (erro) {
        // Fallback local caso servidor remoto não possua a rota /auth/perfil ainda
        if (erro.status === 404) {
            salvarUsuarioLogado({
                name: dados.name,
                email: dados.email
            });
            return {
                status: 'sucesso',
                message: 'Perfil atualizado com sucesso!',
                usuario: obterUsuarioLogado()
            };
        }
        throw erro;
    }
}

export async function verificarEmail(email) {
    return await requisicaoApi('/auth/verificar-email', {
        method: 'POST',
        body: JSON.stringify({ email })
    });
}

export async function registrarComPlano(dados) {
    if (dados?.name || dados?.email) {
        salvarUsuarioLogado({ name: dados.name, email: dados.email });
    }
    const resposta = await requisicaoApi('/auth/registrar-com-plano', {
        method: 'POST',
        body: JSON.stringify(dados)
    });
    if (resposta?.usuario) {
        salvarUsuarioLogado(resposta.usuario);
    }
    const tokenPend = resposta?.token_pendencia || resposta?.access_token || resposta?.token;
    if (tokenPend) {
        salvarTokenPendencia(tokenPend);
    }
    if (dados?.email) {
        salvarEmailPendencia(dados.email);
    }
    if (resposta?.agencia || resposta?.url_checkout) {
        salvarAgenciaPendencia({
            ...(resposta.agencia || {}),
            url_checkout: resposta.url_checkout || resposta.agencia?.url_checkout || null
        });
    }
    return resposta;
}

export async function cadastrarUsuario(dadosCadastro) {
    if (dadosCadastro?.name || dadosCadastro?.email) {
        salvarUsuarioLogado({ name: dadosCadastro.name, email: dadosCadastro.email });
    }
    const resposta = await requisicaoApi('/auth/registro', {
        method: 'POST',
        body: JSON.stringify(dadosCadastro)
    });
    if (resposta?.usuario) {
        salvarUsuarioLogado(resposta.usuario);
    }
    return resposta;
}

export async function realizarLogin(credenciais) {
    limparUsuarioLogado();
    const resposta = await requisicaoApi('/auth/login', {
        method: 'POST',
        body: JSON.stringify(credenciais)
    });
    const usuario = resposta?.dados?.usuario || resposta?.usuario;
    if (usuario) {
        salvarUsuarioLogado(usuario);
    }
    return resposta;
}

// O token de pendência vai no cabeçalho X-Pending-Token (requisicaoApi cuida disso).
// Nada de e-mail ou token na URL: a API não aceita mais e-mail como identificação (auditoria A1)
// e URL fica registrada em logs e no histórico do navegador.
export async function consultarPagamentoAnterior() {
    return await requisicaoApi('/pagamentos/consultar-anterior', {
        method: 'GET'
    });
}

export async function cancelarCadastroPendente() {
    return await requisicaoApi('/auth/cancelar-cadastro-pendente', {
        method: 'DELETE'
    });
}

export async function cancelarContaDefinitivamente({ password, ciente_lgpd = true }) {
    return await requisicaoApi('/conta/cancelar', {
        method: 'DELETE',
        body: JSON.stringify({
            password,
            ciente_lgpd: Boolean(ciente_lgpd)
        })
    });
}

export function salvarToken(token) {
    try {
        sessionStorage.removeItem('assinatura_atual_cache');
        sessionStorage.removeItem('assinatura_atualizada_em');
        sessionStorage.removeItem(CHAVE_PERFIL_ATUALIZADO_EM);
    } catch (_) { }
    localStorage.setItem(CHAVE_TOKEN, token);
}

export function obterToken() {
    return localStorage.getItem(CHAVE_TOKEN);
}

export function removerToken() {
    localStorage.removeItem('tipo_acesso');
    localStorage.removeItem(CHAVE_TOKEN);
    limparStartupAtiva();
    limparUsuarioLogado();
}

export function salvarTokenPendencia(token) {
    // Remove qualquer token de autenticação antigo para evitar conflito (Unauthenticated) no header Authorization
    localStorage.removeItem(CHAVE_TOKEN);
    if (token) {
        sessionStorage.setItem(CHAVE_TOKEN_PENDENCIA, token);
        localStorage.setItem(CHAVE_TOKEN_PENDENCIA, token);
    }
}

export function obterTokenPendencia() {
    return sessionStorage.getItem(CHAVE_TOKEN_PENDENCIA) || localStorage.getItem(CHAVE_TOKEN_PENDENCIA);
}

export function salvarEmailPendencia(email) {
    if (email) {
        sessionStorage.setItem(CHAVE_EMAIL_PENDENCIA, email);
        localStorage.setItem(CHAVE_EMAIL_PENDENCIA, email);
    }
}

export function obterEmailPendencia() {
    return sessionStorage.getItem(CHAVE_EMAIL_PENDENCIA) || localStorage.getItem(CHAVE_EMAIL_PENDENCIA) || '';
}

export function salvarAgenciaPendencia(agencia) {
    if (!agencia) return;
    try {
        const serializado = JSON.stringify(agencia);
        sessionStorage.setItem(CHAVE_AGENCIA_PENDENCIA, serializado);
        localStorage.setItem(CHAVE_AGENCIA_PENDENCIA, serializado);
    } catch (_) { }
}

export function obterAgenciaPendencia() {
    try {
        const bruto = sessionStorage.getItem(CHAVE_AGENCIA_PENDENCIA) || localStorage.getItem(CHAVE_AGENCIA_PENDENCIA);
        return bruto ? JSON.parse(bruto) : null;
    } catch (_) {
        return null;
    }
}

export function limparDadosPendencia() {
    sessionStorage.removeItem(CHAVE_TOKEN_PENDENCIA);
    sessionStorage.removeItem(CHAVE_EMAIL_PENDENCIA);
    sessionStorage.removeItem(CHAVE_AGENCIA_PENDENCIA);
    localStorage.removeItem(CHAVE_TOKEN_PENDENCIA);
    localStorage.removeItem(CHAVE_EMAIL_PENDENCIA);
    localStorage.removeItem(CHAVE_AGENCIA_PENDENCIA);
}

export function usuarioEstaAutenticado() {
    return Boolean(obterToken());
}

export function salvarStartupAtiva(id, nome) {
    try {
        const idAnterior = localStorage.getItem(CHAVE_STARTUP_ID);
        if (idAnterior !== String(id)) {
            localStorage.removeItem(`alertas_verificados_em_${id}`);
        }
        localStorage.setItem(CHAVE_STARTUP_ID, String(id));
        localStorage.setItem(CHAVE_STARTUP_NOME, nome);
    } catch (_) { }
}

export function obterStartupAtiva() {
    try {
        const id = localStorage.getItem(CHAVE_STARTUP_ID);
        const nome = localStorage.getItem(CHAVE_STARTUP_NOME);
        if (!id) return null;
        return { id, nome };
    } catch (_) {
        return null;
    }
}

export function limparStartupAtiva() {
    try {
        localStorage.removeItem(CHAVE_STARTUP_ID);
        localStorage.removeItem(CHAVE_STARTUP_NOME);
    } catch (_) { }
}

export function possuiStartupSelecionada() {
    try {
        return Boolean(localStorage.getItem(CHAVE_STARTUP_ID));
    } catch (_) {
        return false;
    }
}

/**
 * Guarda das páginas que dependem de startup (Início, Radar, detalhe do edital,
 * Kanban, Minutas, perfil de visualização da startup).
 * Uso no topo do módulo da página: `await exigirStartupAtiva();`
 * Sem login vai para login.html; sem startup ativa vai para
 * selecionar-startup.html?motivo=sem-startup. Nesses casos a promessa nunca
 * resolve, então o restante do módulo não roda e nenhum dado é carregado.
 *
 * `permitirAdminGlobal: true` libera o Administrador Global, que nunca tem startup:
 * usado só no catálogo (Radar e detalhe do edital), que ele consulta sem startup.
 * Nesse caso a promessa resolve com null.
 */
export function exigirStartupAtiva({ permitirAdminGlobal = false } = {}) {
    const interromper = () => new Promise(() => { });
    if (!usuarioEstaAutenticado()) {
        window.location.replace('login.html');
        return interromper();
    }
    if (permitirAdminGlobal && obterUsuarioLogado()?.perfil_acesso === 'admin_global') {
        return Promise.resolve(null);
    }
    if (!possuiStartupSelecionada()) {
        window.location.replace('selecionar-startup.html?motivo=sem-startup');
        return interromper();
    }
    return Promise.resolve(obterStartupAtiva());
}

export async function solicitarRecuperacaoSenha(email) {
    return await requisicaoApi('/auth/esqueci-senha', {
        method: 'POST',
        body: JSON.stringify({ email })
    });
}

export async function redefinirSenha(dados) {
    return await requisicaoApi('/auth/redefinir-senha', {
        method: 'POST',
        body: JSON.stringify(dados)
    });
}
