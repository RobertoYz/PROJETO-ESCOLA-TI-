/**
 * Componente Global de Cabeçalho (Seletor Simples de Startup + Notificações Agrupadas + Menu do Usuário)
 * - Seletor de startup limpo: avatar + nome + seta (sem rótulo pequeno e sem caixa dentro de caixa).
 * - Ícone de engrenagem Phosphor (ph-gear) para configurar cada startup.
 * - Notificações com ícone e textos maiores (>= 14px), alertas repetidos agrupados,
 *   separados em "Exige ação" e "Histórico", e toast crítico que nunca cobre o cabeçalho.
 * - Termo "Usuário" no lugar de "Consultor".
 * - Zero emojis, zero !important, zero hex direto (usa tokens.css).
 */
import {
    obterStartupAtiva,
    salvarStartupAtiva,
    obterUsuarioLogado,
    obterPerfilUsuario,
    atualizarPerfilUsuario,
    removerToken,
    usuarioEhTitular,
    usuarioTemPermissao
} from '../servicos/servicoAutenticacao.js?v=20261128';
import { atualizarVisibilidadeSidebarEquipe } from './sidebarGlobal.js?v=20261128';
import { requisicaoApi } from '../servicos/api.js?v=20261128';
import { listarStartupsDaConsultoria } from '../servicos/servicoStartups.js?v=20261128';
import {
    verificarAlertasMatch,
    marcarAlertaComoLido,
    marcarTodosAlertasComoLidos,
    verificarAlertasPrazosCriticos,
    marcarAlertaPrazoComoLido,
    marcarTodosAlertasPrazoComoLidos,
    dispararEmailAlertaPrazo
} from '../servicos/servicoAlertas.js?v=20261128';
import { listarEditais, calcularDiasRestantes } from '../servicos/servicoEditais.js?v=20261128';

const VERSAO_ASSETS = '20261128';

function obterIniciais(nome) {
    const partes = String(nome || 'AN').trim().split(/\s+/).filter(Boolean);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
}

function garantirTokensEPhosphor() {
    const head = document.head;
    if (!head) return;

    const folhas = [
        ['phosphor-regular-css', `../vendor/phosphor/regular/style.css?v=${VERSAO_ASSETS}`],
        ['phosphor-fill-css', `../vendor/phosphor/fill/style.css?v=${VERSAO_ASSETS}`],
        ['anjo-tokens-css', `../estilos/tokens.css?v=${VERSAO_ASSETS}`]
    ];

    for (const [id, href] of folhas) {
        const baseHref = href.split('?')[0];
        const jaExiste = document.getElementById(id)
            || [...head.querySelectorAll('link[rel="stylesheet"]')].some(l => (l.getAttribute('href') || '').includes(baseHref));
        if (!jaExiste) {
            const link = document.createElement('link');
            link.id = id;
            link.rel = 'stylesheet';
            link.href = href;
            head.prepend(link);
        }
    }

    const salvo = localStorage.getItem('tema_preferido');
    const escuro = salvo ? salvo === 'dark' : document.body?.classList.contains('dark-mode');
    document.documentElement.setAttribute('data-tema', escuro ? 'escuro' : 'claro');

    // Observa mudanças em body.dark-mode feitas por scripts de páginas legadas
    if (document.body && !document.body.dataset.observandoTema) {
        document.body.dataset.observandoTema = '1';
        const obs = new MutationObserver(() => {
            const isDark = document.body.classList.contains('dark-mode');
            const attr = isDark ? 'escuro' : 'claro';
            if (document.documentElement.getAttribute('data-tema') !== attr) {
                document.documentElement.setAttribute('data-tema', attr);
            }
        });
        obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
}

function injetarEstilosHeaderGlobal() {
    garantirTokensEPhosphor();
    if (document.getElementById('estilos-header-global')) return;

    const style = document.createElement('style');
    style.id = 'estilos-header-global';
    style.textContent = `
        .header-right-group {
            margin-left: auto;
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: var(--esp-3);
        }

        /* ================= SELETOR SIMPLES DE STARTUP ================= */
        /* Avatar + Nome + Seta em um único controle limpo (sem caixa dentro de caixa) */
        .seletor-startup-ancora {
            position: relative;
            min-width: 0;
        }

        .seletor-startup-botao {
            display: inline-flex;
            align-items: center;
            gap: var(--esp-2);
            min-height: var(--controle-md);
            max-width: 100%;
            padding: 0 var(--esp-3);
            border: 1px solid var(--cor-borda-forte);
            border-radius: var(--raio-md);
            background: var(--cor-superficie);
            color: var(--cor-texto);
            font-family: var(--fonte-base);
            font-size: var(--texto-md);
            font-weight: var(--peso-semi);
            cursor: pointer;
            transition: background-color var(--duracao-rapida) var(--curva-padrao),
                        border-color var(--duracao-rapida) var(--curva-padrao);
        }

        .seletor-startup-botao:hover,
        .seletor-startup-ancora.open .seletor-startup-botao {
            background: var(--cor-superficie-2);
            border-color: var(--cor-primaria);
        }

        .avatar-startup-sigla {
            display: inline-grid;
            place-items: center;
            width: 2rem;
            height: 2rem;
            border-radius: var(--raio-sm);
            background: var(--marca-navy);
            color: var(--cor-sobre-primaria);
            font-size: var(--texto-sm);
            font-weight: var(--peso-forte);
            flex-shrink: 0;
        }

        :root[data-tema="escuro"] .avatar-startup-sigla {
            background: var(--cor-primaria-suave-borda);
        }

        .startup-trigger-nome {
            max-width: 220px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .startup-trigger-seta {
            color: var(--cor-texto-2);
            font-size: 1rem;
            transition: transform var(--duracao-rapida) var(--curva-padrao);
        }

        .seletor-startup-ancora.open .startup-trigger-seta {
            transform: rotate(180deg);
        }

        .startup-dropdown-menu {
            position: absolute;
            top: calc(100% + var(--esp-2));
            right: 0;
            z-index: var(--z-menu);
            width: 340px;
            max-width: calc(100vw - 2 * var(--esp-4));
            border: 1px solid var(--cor-borda);
            border-radius: var(--raio-lg);
            background: var(--cor-superficie);
            box-shadow: var(--sombra-lg);
            display: none;
            flex-direction: column;
            overflow: hidden;
        }

        .startup-dropdown-menu.active {
            display: flex;
        }

        .startup-dropdown-header {
            padding: var(--esp-3) var(--esp-4);
            border-bottom: 1px solid var(--cor-borda);
            background: var(--cor-superficie-2);
            color: var(--cor-texto-2);
            font-size: var(--texto-sm);
            font-weight: var(--peso-semi);
        }

        .startup-dropdown-lista {
            max-height: 280px;
            overflow-y: auto;
            overscroll-behavior: contain;
            display: flex;
            flex-direction: column;
            padding: var(--esp-2);
            gap: var(--esp-1);
        }

        .startup-dropdown-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: var(--esp-3);
            padding: var(--esp-2) var(--esp-3);
            border-radius: var(--raio-md);
            cursor: pointer;
            transition: background-color var(--duracao-rapida) var(--curva-padrao);
        }

        .startup-dropdown-item:hover {
            background: var(--cor-superficie-2);
        }

        .startup-dropdown-item.ativa {
            background: var(--cor-primaria-suave);
        }

        .startup-item-info {
            display: flex;
            align-items: center;
            gap: var(--esp-3);
            min-width: 0;
            flex: 1;
        }

        .startup-item-textos {
            display: flex;
            flex-direction: column;
            min-width: 0;
            flex: 1;
        }

        .startup-item-nome {
            font-size: var(--texto-md);
            font-weight: var(--peso-semi);
            color: var(--cor-texto);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .startup-item-status {
            font-size: var(--texto-sm);
            font-weight: var(--peso-semi);
            color: var(--cor-sucesso);
        }

        .btn-engrenagem-startup {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: var(--controle-sm);
            height: var(--controle-sm);
            min-width: var(--controle-sm);
            border: 1px solid var(--cor-borda);
            border-radius: var(--raio-md);
            background: var(--cor-superficie);
            color: var(--cor-texto-2);
            cursor: pointer;
            transition: background-color var(--duracao-rapida) var(--curva-padrao),
                        color var(--duracao-rapida) var(--curva-padrao),
                        border-color var(--duracao-rapida) var(--curva-padrao);
        }

        .btn-engrenagem-startup:hover {
            background: var(--cor-primaria);
            border-color: var(--cor-primaria);
            color: var(--cor-sobre-primaria);
        }

        .btn-engrenagem-startup .ph {
            font-size: 1.15rem;
        }

        .startup-dropdown-criar {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: var(--esp-2);
            min-height: var(--controle-md);
            padding: 0 var(--esp-4);
            border-top: 1px solid var(--cor-borda);
            background: var(--cor-superficie-2);
            color: var(--cor-primaria-texto);
            font-size: var(--texto-md);
            font-weight: var(--peso-semi);
            text-decoration: none;
            transition: background-color var(--duracao-rapida) var(--curva-padrao);
        }

        .startup-dropdown-criar:hover {
            background: var(--cor-primaria-suave);
            text-decoration: none;
        }

        /* ================= CENTRAL DE NOTIFICAÇÕES ================= */
        .alerta-notificacoes-wrapper {
            position: relative;
        }

        .btn-sino-alertas {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: var(--controle-md);
            height: var(--controle-md);
            border: 1px solid var(--cor-borda);
            border-radius: var(--raio-md);
            background: var(--cor-superficie);
            color: var(--cor-texto-2);
            cursor: pointer;
            transition: background-color var(--duracao-rapida) var(--curva-padrao),
                        color var(--duracao-rapida) var(--curva-padrao),
                        border-color var(--duracao-rapida) var(--curva-padrao);
        }

        .btn-sino-alertas:hover {
            background: var(--cor-superficie-2);
            color: var(--cor-texto);
        }

        .btn-sino-alertas .ph {
            font-size: 1.375rem;
        }

        .selo-contador-alertas {
            position: absolute;
            top: -5px;
            right: -5px;
            min-width: 1.375rem;
            height: 1.375rem;
            padding: 0 5px;
            border-radius: var(--raio-pilula);
            background: var(--cor-erro);
            color: var(--cor-texto-inverso);
            font-size: var(--texto-sm);
            font-weight: var(--peso-forte);
            display: none;
            align-items: center;
            justify-content: center;
            line-height: 1;
        }

        .alertas-dropdown-menu {
            position: absolute;
            top: calc(100% + var(--esp-2));
            right: 0;
            z-index: var(--z-menu);
            width: 420px;
            max-width: calc(100vw - 2 * var(--esp-4));
            max-height: 78vh;
            border: 1px solid var(--cor-borda);
            border-radius: var(--raio-lg);
            background: var(--cor-superficie);
            box-shadow: var(--sombra-lg);
            display: none;
            flex-direction: column;
            overflow: hidden;
        }

        .alertas-dropdown-menu.active {
            display: flex;
        }

        .alertas-header-box {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: var(--esp-3);
            padding: var(--esp-4);
            border-bottom: 1px solid var(--cor-borda);
            background: var(--cor-superficie-2);
        }

        .alertas-header-titulo {
            display: inline-flex;
            align-items: center;
            gap: var(--esp-2);
            font-size: var(--texto-md);
            font-weight: var(--peso-forte);
            color: var(--cor-texto);
        }

        .btn-marcar-todos-lidos {
            border: 0;
            background: transparent;
            color: var(--cor-primaria-texto);
            font-size: var(--texto-sm);
            font-weight: var(--peso-semi);
            cursor: pointer;
            padding: var(--esp-1) var(--esp-2);
            border-radius: var(--raio-sm);
        }

        .btn-marcar-todos-lidos:hover {
            background: var(--cor-primaria-suave);
        }

        .alertas-abas-box {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: var(--esp-2);
            padding: var(--esp-2) var(--esp-3);
            border-bottom: 1px solid var(--cor-borda);
            background: var(--cor-superficie);
        }

        .aba-alerta-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: var(--esp-2);
            min-height: var(--controle-sm);
            padding: 0 var(--esp-3);
            border: 1px solid transparent;
            border-radius: var(--raio-md);
            background: transparent;
            color: var(--cor-texto-2);
            font-size: var(--texto-sm);
            font-weight: var(--peso-semi);
            cursor: pointer;
        }

        .aba-alerta-btn:hover {
            background: var(--cor-superficie-2);
            color: var(--cor-texto);
        }

        .aba-alerta-btn.ativa {
            background: var(--cor-primaria-suave);
            border-color: var(--cor-primaria-suave-borda);
            color: var(--cor-primaria-texto);
        }

        .aba-alerta-contador {
            display: inline-grid;
            place-items: center;
            min-width: 1.375rem;
            height: 1.375rem;
            padding: 0 6px;
            border-radius: var(--raio-pilula);
            background: var(--cor-superficie-2);
            color: var(--cor-texto);
            font-size: var(--texto-sm);
            font-weight: var(--peso-forte);
        }

        .aba-alerta-btn.ativa .aba-alerta-contador {
            background: var(--cor-primaria);
            color: var(--cor-sobre-primaria);
        }

        .lista-alertas-dropdown {
            max-height: min(70vh, 640px);
            overflow-y: auto;
            overscroll-behavior: contain;
            padding: var(--esp-3);
            display: flex;
            flex-direction: column;
            gap: var(--esp-3);
        }

        .alerta-item-card {
            display: flex;
            flex-direction: column;
            gap: var(--esp-2);
            padding: var(--esp-4);
            border: 1px solid var(--cor-borda);
            border-left-width: 4px;
            border-radius: var(--raio-md);
            background: var(--cor-superficie);
        }

        .alerta-item-card.critico {
            border-left-color: var(--cor-erro);
        }

        .alerta-item-card.aviso {
            border-left-color: var(--cor-aviso);
        }

        .alerta-item-card.match {
            border-left-color: var(--cor-sucesso);
        }

        .alerta-item-topo {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: var(--esp-2);
            flex-wrap: wrap;
        }

        .alerta-item-badges {
            display: inline-flex;
            align-items: center;
            gap: var(--esp-2);
            flex-wrap: wrap;
        }

        .alerta-item-titulo {
            font-size: var(--texto-md);
            font-weight: var(--peso-forte);
            color: var(--cor-texto);
            line-height: 1.35;
        }

        .alerta-item-mensagem {
            font-size: var(--texto-sm);
            color: var(--cor-texto-2);
            line-height: 1.45;
        }

        .alerta-item-acoes {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: var(--esp-2);
            margin-top: var(--esp-1);
        }

        .alertas-vazio {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: var(--esp-2);
            padding: var(--esp-8) var(--esp-4);
            text-align: center;
            color: var(--cor-texto-2);
            font-size: var(--texto-md);
        }

        .alertas-vazio .ph {
            font-size: 2rem;
            color: var(--cor-texto-3);
        }

        /* Toast CRÍTICO: posicionado embaixo à direita, NUNCA cobrindo o cabeçalho */
        .toast-alerta-critico {
            position: fixed;
            bottom: var(--esp-6);
            right: var(--esp-6);
            top: auto;
            z-index: var(--z-toast);
            width: min(400px, calc(100vw - 2 * var(--esp-4)));
            padding: var(--esp-4);
            border: 1px solid var(--cor-borda-forte);
            border-left: 4px solid var(--cor-erro);
            border-radius: var(--raio-lg);
            background: var(--cor-superficie);
            color: var(--cor-texto);
            box-shadow: var(--sombra-lg);
            display: flex;
            flex-direction: column;
            gap: var(--esp-2);
        }

        /* ================= MENU DO USUÁRIO ================= */
        .user-section-global {
            position: relative;
        }

        .user-trigger-btn {
            display: inline-flex;
            align-items: center;
            gap: var(--esp-3);
            min-height: var(--controle-md);
            padding: 0 var(--esp-3);
            border: 1px solid var(--cor-borda);
            border-radius: var(--raio-md);
            background: var(--cor-superficie);
            color: var(--cor-texto);
            font-family: var(--fonte-base);
            font-size: var(--texto-md);
            font-weight: var(--peso-semi);
            cursor: pointer;
            transition: background-color var(--duracao-rapida) var(--curva-padrao),
                        border-color var(--duracao-rapida) var(--curva-padrao);
        }

        .user-trigger-btn:hover {
            background: var(--cor-superficie-2);
        }

        .user-section-global .user-name {
            max-width: 160px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .user-avatar-box {
            position: relative;
            display: inline-grid;
            place-items: center;
            width: 2rem;
            height: 2rem;
            border-radius: var(--raio-sm);
            background: var(--cor-primaria-suave);
            color: var(--cor-primaria-texto);
            font-size: var(--texto-sm);
            font-weight: var(--peso-forte);
        }

        .badge-alerta-assinatura-dot {
            position: absolute;
            top: -3px;
            right: -3px;
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: var(--cor-aviso);
            border: 2px solid var(--cor-superficie);
            display: none;
        }

        .badge-alerta-assinatura-dot.visivel {
            display: block;
        }

        .user-dropdown-global {
            position: absolute;
            top: calc(100% + var(--esp-2));
            right: 0;
            z-index: var(--z-menu);
            min-width: 230px;
            padding: var(--esp-2);
            border: 1px solid var(--cor-borda);
            border-radius: var(--raio-lg);
            background: var(--cor-superficie);
            box-shadow: var(--sombra-lg);
            display: none;
            flex-direction: column;
            gap: var(--esp-1);
        }

        .user-dropdown-global.active {
            display: flex;
        }

        .user-dropdown-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: var(--esp-3);
            min-height: var(--controle-md);
            padding: 0 var(--esp-3);
            border: 0;
            border-radius: var(--raio-md);
            background: transparent;
            color: var(--cor-texto);
            font-size: var(--texto-md);
            font-weight: var(--peso-medio);
            text-align: left;
            text-decoration: none;
            cursor: pointer;
            width: 100%;
        }

        .user-dropdown-item:hover {
            background: var(--cor-superficie-2);
            text-decoration: none;
        }

        .user-dropdown-item-info {
            display: inline-flex;
            align-items: center;
            gap: var(--esp-3);
        }

        .user-dropdown-item .ph {
            color: var(--cor-texto-2);
            font-size: 1.2rem;
        }

        .user-dropdown-item.logoff-item,
        .user-dropdown-item.logoff-item .ph {
            color: var(--cor-erro);
        }

        .user-dropdown-item.logoff-item:hover {
            background: var(--cor-erro-suave);
        }

        .badge-alerta-assinatura-pill {
            display: none;
            padding: 2px var(--esp-2);
            border-radius: var(--raio-pilula);
            background: var(--cor-aviso-suave);
            border: 1px solid var(--cor-aviso-borda);
            color: var(--cor-aviso);
            font-size: var(--texto-sm);
            font-weight: var(--peso-forte);
        }

        .badge-alerta-assinatura-pill.visivel {
            display: inline-flex;
        }

        /* ================= MODAIS AUXILIARES ================= */
        .modal-global-overlay {
            position: fixed;
            inset: 0;
            z-index: var(--z-modal);
            display: none;
            align-items: center;
            justify-content: center;
            padding: var(--esp-4);
            background: var(--cor-veu);
            backdrop-filter: blur(6px);
            -webkit-backdrop-filter: blur(6px);
        }

        .modal-global-overlay.active {
            display: flex;
        }

        .modal-global-card {
            width: min(560px, 100%);
            max-height: 88vh;
            overflow-y: auto;
            overscroll-behavior: contain;
            padding: var(--esp-6);
            border: 1px solid var(--cor-borda);
            border-radius: var(--raio-xl);
            background: var(--cor-superficie);
            color: var(--cor-texto);
            box-shadow: var(--sombra-lg);
            display: flex;
            flex-direction: column;
            gap: var(--esp-5);
        }

        .modal-global-header {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: var(--esp-4);
        }

        .modal-global-title {
            font-size: var(--texto-xl);
            font-weight: var(--peso-forte);
            color: var(--cor-texto);
        }

        .modal-global-subtitle {
            font-size: var(--texto-sm);
            color: var(--cor-texto-2);
            margin-top: var(--esp-1);
        }

        @media (max-width: 900px) {
            body:not(.is-capacitor) .top-navbar {
                min-height: 0;
            }

            body:not(.is-capacitor) .top-navbar > * {
                margin-top: calc(env(safe-area-inset-top, 0px) - 28px);
            }
        }

        @media (max-width: 768px) {
            .startup-trigger-nome {
                max-width: 120px;
            }

            .user-section-global .user-name {
                display: none;
            }

            .alertas-dropdown-menu,
            .startup-dropdown-menu {
                position: fixed;
                top: 4.5rem;
                left: var(--esp-3);
                right: var(--esp-3);
                width: auto;
            }

            .toast-alerta-critico {
                bottom: var(--esp-4);
                left: var(--esp-4);
                right: var(--esp-4);
                width: auto;
            }
        }
    `;
    document.head.appendChild(style);
}

/**
 * Agrupa alertas repetidos pelo mesmo edital_id (ou título + tipo),
 * evitando poluição visual na lista de notificações.
 */
function agruparAlertasRepetidos(lista) {
    const mapa = new Map();
    for (const item of lista) {
        const titulo = item.edital?.title || item.titulo || 'Alerta';
        const chave = item.edital_id
            ? `${item._tipo}_edital_${item.edital_id}`
            : `${item._tipo}_${titulo.toLowerCase().trim()}`;

        if (!mapa.has(chave)) {
            mapa.set(chave, {
                ...item,
                _idsAgrupados: [item.id],
                _ocorrencias: 1
            });
        } else {
            const existente = mapa.get(chave);
            existente._ocorrencias += 1;
            if (item.id && !existente._idsAgrupados.includes(item.id)) {
                existente._idsAgrupados.push(item.id);
            }
            if (!item.lido) {
                existente.lido = false;
            }
        }
    }
    return [...mapa.values()];
}

export function exibirModalLimiteStartups(detalhes = {}) {
    injetarEstilosHeaderGlobal();

    let overlay = document.getElementById('modalLimiteStartupsOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'modalLimiteStartupsOverlay';
        overlay.className = 'modal-global-overlay';
        overlay.innerHTML = `
            <div class="modal-global-card" role="dialog" aria-modal="true" aria-labelledby="tituloModalLimiteStartups">
                <div class="modal-global-header">
                    <div>
                        <h2 class="modal-global-title" id="tituloModalLimiteStartups">Limite de startups atingido</h2>
                        <p class="modal-global-subtitle">Sua conta atingiu a capacidade contratada no plano atual.</p>
                    </div>
                    <button type="button" class="btn btn-fantasma btn-icone" id="btnFecharModalLimiteStartups" aria-label="Fechar">
                        <i class="ph ph-x" aria-hidden="true"></i>
                    </button>
                </div>

                <div id="corpoMensagemLimiteStartups" class="alerta alerta-aviso"></div>

                <p class="texto-apoio">
                    Para cadastrar uma nova startup, faça upgrade em <strong>Minha Assinatura</strong> ou exclua uma startup existente em <strong>Minhas Startups</strong>.
                </p>

                <div class="linha-entre">
                    <button type="button" class="btn btn-fantasma" id="btnFecharRodapeLimiteStartups">Voltar</button>
                    <button type="button" class="btn btn-primario" id="btnAbrirAssinaturaDeLimiteStartups">
                        <i class="ph ph-credit-card" aria-hidden="true"></i> Abrir Minha Assinatura
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        const fechar = () => overlay.classList.remove('active');
        document.getElementById('btnFecharModalLimiteStartups')?.addEventListener('click', fechar);
        document.getElementById('btnFecharRodapeLimiteStartups')?.addEventListener('click', fechar);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) fechar(); });
        document.getElementById('btnAbrirAssinaturaDeLimiteStartups')?.addEventListener('click', () => {
            fechar();
            abrirModalMinhaAssinatura();
        });
    }

    const atual = detalhes.atual ?? detalhes.startups_atual ?? 0;
    const limite = detalhes.limite ?? detalhes.startups_limite ?? 0;
    const plano = detalhes.plano_atual || detalhes.plano_nome || 'Atual';
    const corpo = document.getElementById('corpoMensagemLimiteStartups');
    if (corpo) {
        corpo.replaceChildren();
        const icone = document.createElement('i');
        icone.className = 'ph-fill ph-warning';
        icone.setAttribute('aria-hidden', 'true');
        const texto = document.createElement('p');
        texto.textContent = detalhes.message || `Você já possui ${atual} de ${limite} startups cadastradas no plano ${plano}.`;
        corpo.append(icone, texto);
    }

    overlay.classList.add('active');
}

function formatarDataPtBr(valorIsoOuData) {
    if (!valorIsoOuData) return '--/--/----';
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(String(valorIsoOuData))) return String(valorIsoOuData);
    const data = new Date(valorIsoOuData);
    if (Number.isNaN(data.getTime())) return String(valorIsoOuData);
    return data.toLocaleDateString('pt-BR');
}

function formatarMoedaBrl(valor) {
    const numero = Number(valor ?? 0);
    if (Number.isNaN(numero)) return 'R$ 0,00';
    return numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function aplicarAlertaProativoAssinatura(dados) {
    const dotAvatar = document.getElementById('badgeAlertaAssinaturaAvatar');
    const pillMenu = document.getElementById('badgeAlertaAssinaturaMenu');
    const exibir = Boolean(dados?.exibir_alerta_assinatura);

    if (!exibir) {
        dotAvatar?.classList.remove('visivel');
        pillMenu?.classList.remove('visivel');
        return;
    }

    const dias = Number(dados?.dias_restantes ?? 0);
    const emCarencia = Boolean(dados?.em_carencia);
    let texto = 'Renovar';
    if (emCarencia) texto = 'Vencida';
    else if (dias === 0) texto = 'Vence hoje';
    else if (dias > 0) texto = `${dias}d`;

    dotAvatar?.classList.add('visivel');
    if (pillMenu) {
        pillMenu.textContent = texto;
        pillMenu.classList.add('visivel');
    }
}

export function abrirModalEditarPerfil() {
    injetarEstilosHeaderGlobal();
    let overlay = document.getElementById('modalEditarPerfilConsultorOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'modalEditarPerfilConsultorOverlay';
        overlay.className = 'modal-global-overlay';
        overlay.innerHTML = `
            <div class="modal-global-card" role="dialog" aria-modal="true" aria-labelledby="tituloModalPerfilUsuario">
                <div class="modal-global-header">
                    <div>
                        <h2 class="modal-global-title" id="tituloModalPerfilUsuario">Perfil do Usuário</h2>
                        <p class="modal-global-subtitle">Atualize seu nome, e-mail e senha de acesso.</p>
                    </div>
                    <button type="button" class="btn btn-fantasma btn-icone" id="btnFecharModalPerfilConsultor" aria-label="Fechar">
                        <i class="ph ph-x" aria-hidden="true"></i>
                    </button>
                </div>

                <form id="formEditarPerfilConsultor" class="formulario" novalidate>
                    <div class="campo">
                        <label class="campo-rotulo" for="inputPerfilConsultorNome">Nome do usuário <span class="campo-obrigatorio" aria-hidden="true">*</span></label>
                        <input class="entrada" type="text" id="inputPerfilConsultorNome" placeholder="Seu nome completo…" required>
                        <p class="campo-erro" id="erroPerfilNome"></p>
                    </div>
                    <div class="campo">
                        <label class="campo-rotulo" for="inputPerfilConsultorEmail">E-mail <span class="campo-obrigatorio" aria-hidden="true">*</span></label>
                        <input class="entrada" type="email" id="inputPerfilConsultorEmail" placeholder="usuario@empresa.com…" required>
                        <p class="campo-erro" id="erroPerfilEmail"></p>
                    </div>
                    <div class="campo">
                        <label class="campo-rotulo" for="inputPerfilConsultorSenha">Nova senha <span class="campo-opcional">(opcional)</span></label>
                        <input class="entrada" type="password" id="inputPerfilConsultorSenha" placeholder="Deixe em branco para manter a senha atual…">
                        <p class="campo-erro" id="erroPerfilSenha"></p>
                    </div>
                    <div id="feedbackPerfilConsultor" class="alerta" hidden></div>
                    <div class="linha-entre">
                        <button type="button" class="btn btn-fantasma" id="btnCancelarPerfilConsultor">Cancelar</button>
                        <button type="submit" class="btn btn-primario" id="btnSalvarPerfilConsultor">Salvar alterações</button>
                    </div>
                </form>
            </div>
        `;
        document.body.appendChild(overlay);

        const fechar = () => overlay.classList.remove('active');
        document.getElementById('btnFecharModalPerfilConsultor')?.addEventListener('click', fechar);
        document.getElementById('btnCancelarPerfilConsultor')?.addEventListener('click', fechar);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) fechar(); });

        document.getElementById('formEditarPerfilConsultor')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const inputNome = document.getElementById('inputPerfilConsultorNome');
            const inputEmail = document.getElementById('inputPerfilConsultorEmail');
            const inputSenha = document.getElementById('inputPerfilConsultorSenha');
            const erroNome = document.getElementById('erroPerfilNome');
            const erroEmail = document.getElementById('erroPerfilEmail');
            const erroSenha = document.getElementById('erroPerfilSenha');
            const feedback = document.getElementById('feedbackPerfilConsultor');
            const btnSalvar = document.getElementById('btnSalvarPerfilConsultor');

            erroNome.textContent = '';
            erroEmail.textContent = '';
            erroSenha.textContent = '';
            inputNome.removeAttribute('aria-invalid');
            inputEmail.removeAttribute('aria-invalid');
            inputSenha.removeAttribute('aria-invalid');
            feedback.hidden = true;

            const nome = inputNome.value.trim();
            const email = inputEmail.value.trim();
            const senha = inputSenha.value;

            let primeiroInvalido = null;
            if (!nome) {
                erroNome.textContent = 'Informe o nome do usuário.';
                inputNome.setAttribute('aria-invalid', 'true');
                primeiroInvalido ??= inputNome;
            }
            if (!email) {
                erroEmail.textContent = 'Informe o e-mail de cadastro.';
                inputEmail.setAttribute('aria-invalid', 'true');
                primeiroInvalido ??= inputEmail;
            }
            if (senha && senha.length < 8) {
                erroSenha.textContent = 'A nova senha deve ter no mínimo 8 caracteres.';
                inputSenha.setAttribute('aria-invalid', 'true');
                primeiroInvalido ??= inputSenha;
            }
            if (primeiroInvalido) {
                primeiroInvalido.focus();
                return;
            }

            btnSalvar.disabled = true;
            btnSalvar.textContent = 'Salvando…';
            try {
                const payload = { name: nome, email };
                if (senha) payload.password = senha;
                await atualizarPerfilUsuario(payload);
                const nomeHeaderEl = document.getElementById('headerUserName');
                if (nomeHeaderEl) nomeHeaderEl.textContent = nome;
                fechar();
            } catch (err) {
                feedback.className = 'alerta alerta-erro';
                feedback.textContent = err.message || 'Erro ao atualizar perfil.';
                feedback.hidden = false;
            } finally {
                btnSalvar.disabled = false;
                btnSalvar.textContent = 'Salvar alterações';
            }
        });
    }

    const usuario = obterUsuarioLogado() || {};
    const inputNome = document.getElementById('inputPerfilConsultorNome');
    const inputEmail = document.getElementById('inputPerfilConsultorEmail');
    const inputSenha = document.getElementById('inputPerfilConsultorSenha');
    if (inputNome) inputNome.value = usuario.name || '';
    if (inputEmail) inputEmail.value = usuario.email || '';
    if (inputSenha) inputSenha.value = '';
    overlay.classList.add('active');
}

export async function abrirModalMinhaAssinatura() {
    injetarEstilosHeaderGlobal();
    let overlay = document.getElementById('modalMinhaAssinaturaOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'modalMinhaAssinaturaOverlay';
        overlay.className = 'modal-global-overlay';
        overlay.innerHTML = `
            <div class="modal-global-card" role="dialog" aria-modal="true" aria-labelledby="tituloModalMinhaAssinatura">
                <div class="modal-global-header">
                    <div>
                        <h2 class="modal-global-title" id="tituloModalMinhaAssinatura">Minha Assinatura</h2>
                        <p class="modal-global-subtitle">Detalhes do plano atual, vencimento e limites.</p>
                    </div>
                    <button type="button" class="btn btn-fantasma btn-icone" id="btnFecharModalMinhaAssinatura" aria-label="Fechar">
                        <i class="ph ph-x" aria-hidden="true"></i>
                    </button>
                </div>

                <div class="cartao pilha-sm">
                    <div class="linha-entre">
                        <strong id="assinaturaPlanoNome">Carregando…</strong>
                        <span class="selo selo-sucesso" id="assinaturaStatusBadge">Ativa</span>
                    </div>
                    <div class="texto-apoio" id="assinaturaPlanoPreco">R$ --,--/mês</div>
                    <div class="texto-discreto">Vencimento: <strong id="assinaturaDataVencimento">--/--/----</strong></div>
                    <div class="texto-discreto">Startups: <strong id="assinaturaUsoStartups">0 / 0</strong> · Equipe: <strong id="assinaturaUsoMembros">0 / 0</strong></div>
                </div>

                <div id="feedbackMinhaAssinatura" class="alerta alerta-erro" hidden></div>

                <div class="linha-entre">
                    <button type="button" class="btn btn-fantasma" id="btnFecharRodapeAssinatura">Fechar</button>
                    <a href="selecionar-plano.html?modo=troca" class="btn btn-primario">Escolher outro plano</a>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
        const fechar = () => overlay.classList.remove('active');
        document.getElementById('btnFecharModalMinhaAssinatura')?.addEventListener('click', fechar);
        document.getElementById('btnFecharRodapeAssinatura')?.addEventListener('click', fechar);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) fechar(); });
    }

    overlay.classList.add('active');
    try {
        const dados = await requisicaoApi('/assinatura/atual', { method: 'GET' });
        const plano = dados?.plano || {};
        const uso = dados?.uso_atual || {};
        const elNome = document.getElementById('assinaturaPlanoNome');
        const elPreco = document.getElementById('assinaturaPlanoPreco');
        const elVenc = document.getElementById('assinaturaDataVencimento');
        const elSt = document.getElementById('assinaturaUsoStartups');
        const elEq = document.getElementById('assinaturaUsoMembros');
        if (elNome) elNome.textContent = plano.nome || 'Plano Anjo Nexus';
        if (elPreco) elPreco.textContent = plano.preco_formatado ? `R$ ${plano.preco_formatado}/mês` : `${formatarMoedaBrl(plano.preco)}/mês`;
        if (elVenc) elVenc.textContent = dados?.data_vencimento_formatada || formatarDataPtBr(dados?.assinatura_expira_em);
        if (elSt) elSt.textContent = `${uso.startups_cadastradas ?? 0} / ${plano.limite_startups ?? '--'}`;
        if (elEq) elEq.textContent = `${uso.membros_equipe ?? 1} / ${plano.limite_membros ?? '--'}`;
    } catch (erro) {
        const fb = document.getElementById('feedbackMinhaAssinatura');
        if (fb) {
            fb.textContent = erro.message || 'Não foi possível carregar os dados da assinatura.';
            fb.hidden = false;
        }
    }
}

export async function inicializarSeletorGlobal(containerId, options = {}) {
    injetarEstilosHeaderGlobal();

    const container = document.getElementById(containerId);
    if (!container) return;

    const usuarioLogadoAdm = obterUsuarioLogado();
    if (usuarioLogadoAdm?.perfil_acesso === 'admin_global') {
        container.className = 'header-right-group';
        container.innerHTML = `
            <div class="linha">
                <span class="selo selo-aviso">
                    <i class="ph ph-shield-check" aria-hidden="true"></i>
                    <span>${usuarioLogadoAdm.name || 'Admin'} · Super Admin</span>
                </span>
                <a href="admin-dashboard.html" class="btn btn-primario btn-sm">
                    <i class="ph ph-gauge" aria-hidden="true"></i> Painel ADM
                </a>
            </div>
        `;
        return;
    }

    let startupAtiva = obterStartupAtiva();
    if (!startupAtiva) {
        startupAtiva = { id: '1', nome: 'Startup Piloto' };
        salvarStartupAtiva('1', 'Startup Piloto');
    }

    const siglaInicial = obterIniciais(startupAtiva.nome);
    const usuarioLocal = obterUsuarioLogado();
    const nomeInicialUsuario = usuarioLocal?.name || 'Usuário';
    const iniciaisUsuario = obterIniciais(nomeInicialUsuario);
    const ehTitular = usuarioEhTitular(usuarioLocal);

    container.className = 'header-right-group';
    container.innerHTML = `
        <!-- Seletor simples de Startup: Avatar + Nome + Seta (sem rótulo pequeno e sem caixa dentro de caixa) -->
        <div class="seletor-startup-ancora" id="seletorStartupWrapper">
            <button type="button" class="seletor-startup-botao" id="startupTriggerBox" aria-haspopup="menu" aria-expanded="false" aria-label="Selecionar startup assessorada">
                <span id="avatar-startup-sigla" class="avatar-startup-sigla" aria-hidden="true">${siglaInicial}</span>
                <span class="startup-trigger-nome" id="startupTriggerNome">${startupAtiva.nome}</span>
                <i class="ph ph-caret-down startup-trigger-seta" aria-hidden="true"></i>
            </button>

            <div class="startup-dropdown-menu" id="startupDropdownMenu" role="menu" aria-label="Startups assessoradas">
                <div class="startup-dropdown-header">Trocar ou configurar startup</div>
                <div class="startup-dropdown-lista" id="startupDropdownLista"></div>
                <a href="cadastrar-startup.html" class="startup-dropdown-criar" id="btnHeaderCriarStartup">
                    <i class="ph ph-plus" aria-hidden="true"></i>
                    <span>Nova startup</span>
                </a>
            </div>
        </div>

        <!-- Central de Notificações: ícone e textos maiores, alertas agrupados, Exige ação vs Histórico -->
        <div class="alerta-notificacoes-wrapper" id="alertaNotificacoesWrapper">
            <button id="btnSinoAlertas" class="btn-sino-alertas" type="button" aria-haspopup="dialog" aria-expanded="false" aria-label="Notificações" title="Notificações">
                <i class="ph ph-bell" aria-hidden="true"></i>
                <span id="badgeContadorAlertas" class="selo-contador-alertas">0</span>
            </button>

            <div class="alertas-dropdown-menu" id="alertasDropdownMenu" role="region" aria-label="Notificações">
                <div class="alertas-header-box">
                    <span class="alertas-header-titulo">
                        <i class="ph ph-bell" aria-hidden="true"></i>
                        Notificações
                    </span>
                    <button id="btnMarcarTodosLidos" class="btn-marcar-todos-lidos" type="button">Marcar tudo como lido</button>
                </div>

                <div id="abasFiltroAlertas" class="alertas-abas-box" role="tablist" aria-label="Filtro de notificações">
                    <button class="aba-alerta-btn ativa" data-aba="acao" role="tab" aria-selected="true" type="button">
                        <span>Exige ação</span>
                        <span class="aba-alerta-contador" id="contadorAbaAcao">0</span>
                    </button>
                    <button class="aba-alerta-btn" data-aba="historico" role="tab" aria-selected="false" type="button">
                        <span>Histórico</span>
                        <span class="aba-alerta-contador" id="contadorAbaHistorico">0</span>
                    </button>
                </div>

                <div id="listaAlertasDropdown" class="lista-alertas-dropdown"></div>
            </div>
        </div>

        <!-- Menu do Usuário (sem o termo Consultor) -->
        <div class="user-section-global" id="userMenuBtn">
            <button type="button" class="user-trigger-btn" aria-haspopup="menu" aria-expanded="false" aria-label="Menu do usuário">
                <span class="user-avatar-box" aria-hidden="true">
                    <span id="headerUserIniciais">${iniciaisUsuario}</span>
                    <span id="badgeAlertaAssinaturaAvatar" class="badge-alerta-assinatura-dot"></span>
                </span>
                <span class="user-name" id="headerUserName">${nomeInicialUsuario}</span>
                <i class="ph ph-caret-down startup-trigger-seta" aria-hidden="true"></i>
            </button>

            <div class="user-dropdown-global" id="mainDropdown" role="menu">
                <button type="button" class="user-dropdown-item" id="btnMenuEditarPerfil" role="menuitem">
                    <span class="user-dropdown-item-info">
                        <i class="ph ph-user-circle" aria-hidden="true"></i>
                        <span>Meu Perfil</span>
                    </span>
                </button>
                <button type="button" class="user-dropdown-item" id="btnMenuVisualizarAssinatura" role="menuitem" style="display: ${ehTitular ? 'flex' : 'none'};">
                    <span class="user-dropdown-item-info">
                        <i class="ph ph-credit-card" aria-hidden="true"></i>
                        <span>Minha Assinatura</span>
                    </span>
                    <span id="badgeAlertaAssinaturaMenu" class="badge-alerta-assinatura-pill"></span>
                </button>
                <button type="button" class="user-dropdown-item logoff-item" id="btnMenuLogoff" role="menuitem">
                    <span class="user-dropdown-item-info">
                        <i class="ph ph-sign-out" aria-hidden="true"></i>
                        <span>Sair da conta</span>
                    </span>
                </button>
            </div>
        </div>
    `;

    const seletorWrapper = document.getElementById('seletorStartupWrapper');
    const startupTriggerBox = document.getElementById('startupTriggerBox');
    const startupDropdownMenu = document.getElementById('startupDropdownMenu');
    const startupDropdownLista = document.getElementById('startupDropdownLista');
    const startupTriggerNome = document.getElementById('startupTriggerNome');
    const avatarSigla = document.getElementById('avatar-startup-sigla');

    const userMenuBtn = document.getElementById('userMenuBtn');
    const userTriggerBtn = userMenuBtn?.querySelector('.user-trigger-btn');
    const mainDropdown = document.getElementById('mainDropdown');
    const btnEditarPerfil = document.getElementById('btnMenuEditarPerfil');
    const btnVisualizarAssinatura = document.getElementById('btnMenuVisualizarAssinatura');
    const btnLogoff = document.getElementById('btnMenuLogoff');

    const btnSinoAlertas = document.getElementById('btnSinoAlertas');
    const badgeContador = document.getElementById('badgeContadorAlertas');
    const alertasDropdown = document.getElementById('alertasDropdownMenu');
    const listaAlertasDropdown = document.getElementById('listaAlertasDropdown');
    const btnMarcarTodosLidos = document.getElementById('btnMarcarTodosLidos');
    const abasFiltroAlertas = document.querySelectorAll('.aba-alerta-btn');

    const fecharDropdownStartups = () => {
        startupDropdownMenu?.classList.remove('active');
        seletorWrapper?.classList.remove('open');
        startupTriggerBox?.setAttribute('aria-expanded', 'false');
    };

    const fecharMenuUsuario = () => {
        mainDropdown?.classList.remove('active');
        userTriggerBtn?.setAttribute('aria-expanded', 'false');
    };

    const fecharDropdownAlertas = () => {
        alertasDropdown?.classList.remove('active');
        btnSinoAlertas?.setAttribute('aria-expanded', 'false');
    };

    startupTriggerBox?.addEventListener('click', (e) => {
        e.stopPropagation();
        const abriu = startupDropdownMenu.classList.toggle('active');
        seletorWrapper.classList.toggle('open', abriu);
        startupTriggerBox.setAttribute('aria-expanded', String(abriu));
        if (abriu) {
            fecharMenuUsuario();
            fecharDropdownAlertas();
        }
    });

    userTriggerBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const abriu = mainDropdown.classList.toggle('active');
        userTriggerBtn.setAttribute('aria-expanded', String(abriu));
        if (abriu) {
            fecharDropdownStartups();
            fecharDropdownAlertas();
        }
    });

    document.addEventListener('click', (e) => {
        if (userMenuBtn && !userMenuBtn.contains(e.target)) fecharMenuUsuario();
        if (seletorWrapper && !seletorWrapper.contains(e.target)) fecharDropdownStartups();
        if (!e.target.closest('#alertaNotificacoesWrapper') && !e.target.closest('#anjo-toast-notificacao')) {
            fecharDropdownAlertas();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            fecharDropdownStartups();
            fecharMenuUsuario();
            fecharDropdownAlertas();
        }
    });

    btnEditarPerfil?.addEventListener('click', (e) => {
        e.stopPropagation();
        fecharMenuUsuario();
        abrirModalEditarPerfil();
    });

    btnVisualizarAssinatura?.addEventListener('click', (e) => {
        e.stopPropagation();
        fecharMenuUsuario();
        abrirModalMinhaAssinatura();
    });

    btnLogoff?.addEventListener('click', (e) => {
        e.stopPropagation();
        removerToken();
        window.location.href = 'login.html';
    });

    obterPerfilUsuario().then(async (usuarioApi) => {
        if (usuarioApi && usuarioApi.name) {
            const nomeHeaderEl = document.getElementById('headerUserName');
            const iniciaisHeaderEl = document.getElementById('headerUserIniciais');
            if (nomeHeaderEl) nomeHeaderEl.textContent = usuarioApi.name;
            if (iniciaisHeaderEl) iniciaisHeaderEl.textContent = obterIniciais(usuarioApi.name);
        }
        const ehOwner = usuarioEhTitular(usuarioApi || usuarioLocal);
        if (btnVisualizarAssinatura) {
            btnVisualizarAssinatura.style.display = ehOwner ? 'flex' : 'none';
        }
        const btnCriar = document.getElementById('btnHeaderCriarStartup');
        if (btnCriar) {
            btnCriar.style.display = usuarioTemPermissao('startups.criar_editar', usuarioApi || usuarioLocal) ? 'flex' : 'none';
        }
        atualizarVisibilidadeSidebarEquipe(usuarioApi || usuarioLocal);

        if (ehOwner) {
            try {
                const dadosAssinatura = await requisicaoApi('/assinatura/atual', { method: 'GET' });
                aplicarAlertaProativoAssinatura(dadosAssinatura);
            } catch (_) {}
        }
    });

    function renderizarItensDropdown(listaStartups) {
        if (!startupDropdownLista) return;
        startupDropdownLista.replaceChildren();

        const ativaAtual = obterStartupAtiva() || startupAtiva;

        listaStartups.forEach((st) => {
            const nomeExibicao = st.nome_fantasia || st.razao_social || st.nome || 'Startup';
            const ehAtiva = String(st.id) === String(ativaAtual.id);

            const itemEl = document.createElement('div');
            itemEl.className = `startup-dropdown-item ${ehAtiva ? 'ativa' : ''}`;
            itemEl.setAttribute('role', 'menuitem');

            const infoEl = document.createElement('div');
            infoEl.className = 'startup-item-info';

            const miniAvatar = document.createElement('span');
            miniAvatar.className = 'avatar-startup-sigla';
            miniAvatar.setAttribute('aria-hidden', 'true');
            miniAvatar.textContent = obterIniciais(nomeExibicao);

            const textosEl = document.createElement('div');
            textosEl.className = 'startup-item-textos';

            const nomeSpan = document.createElement('span');
            nomeSpan.className = 'startup-item-nome';
            nomeSpan.textContent = nomeExibicao;
            textosEl.appendChild(nomeSpan);

            if (ehAtiva) {
                const statusSpan = document.createElement('span');
                statusSpan.className = 'startup-item-status';
                statusSpan.textContent = 'Selecionada';
                textosEl.appendChild(statusSpan);
            }

            infoEl.append(miniAvatar, textosEl);

            // Ícone de engrenagem de verdade (Phosphor ph-gear)
            const btnGear = document.createElement('button');
            btnGear.type = 'button';
            btnGear.className = 'btn-engrenagem-startup';
            btnGear.title = `Configurar ${nomeExibicao}`;
            btnGear.setAttribute('aria-label', `Configurar ${nomeExibicao}`);
            const iconeGear = document.createElement('i');
            iconeGear.className = 'ph ph-gear';
            iconeGear.setAttribute('aria-hidden', 'true');
            btnGear.appendChild(iconeGear);

            btnGear.addEventListener('click', (e) => {
                e.stopPropagation();
                fecharDropdownStartups();
                salvarStartupAtiva(st.id, nomeExibicao);
                window.location.href = `minhas-startups.html?id=${encodeURIComponent(st.id)}`;
            });

            itemEl.addEventListener('click', (e) => {
                if (e.target.closest('.btn-engrenagem-startup')) return;
                e.stopPropagation();
                salvarStartupAtiva(st.id, nomeExibicao);
                startupAtiva = { id: String(st.id), nome: nomeExibicao };
                if (startupTriggerNome) startupTriggerNome.textContent = nomeExibicao;
                if (avatarSigla) avatarSigla.textContent = obterIniciais(nomeExibicao);
                fecharDropdownStartups();
                renderizarItensDropdown(listaStartups);

                if (options.onTrocarStartup) {
                    options.onTrocarStartup(st.id, nomeExibicao);
                } else {
                    window.location.reload();
                }
            });

            itemEl.append(infoEl, btnGear);
            startupDropdownLista.appendChild(itemEl);
        });
    }

    let cotaHeaderStartups = null;
    const btnHeaderCriarStartup = document.getElementById('btnHeaderCriarStartup');
    btnHeaderCriarStartup?.addEventListener('click', (e) => {
        if (cotaHeaderStartups && cotaHeaderStartups.pode_criar_startup === false) {
            e.preventDefault();
            e.stopPropagation();
            fecharDropdownStartups();
            exibirModalLimiteStartups(cotaHeaderStartups);
        }
    });

    renderizarItensDropdown([{ id: startupAtiva.id, nome_fantasia: startupAtiva.nome }]);

    try {
        const startups = await listarStartupsDaConsultoria();
        if (Array.isArray(startups) && startups.length > 0) {
            if (startups[0]?.cota) cotaHeaderStartups = startups[0].cota;
            const encontrada = startups.find(st => String(st.id) === String(startupAtiva.id)) || startups[0];
            if (encontrada) {
                const nomeEncontrado = encontrada.nome_fantasia || encontrada.razao_social;
                salvarStartupAtiva(encontrada.id, nomeEncontrado);
                startupAtiva = { id: String(encontrada.id), nome: nomeEncontrado };
                if (startupTriggerNome) startupTriggerNome.textContent = nomeEncontrado;
                if (avatarSigla) avatarSigla.textContent = obterIniciais(nomeEncontrado);
            }
            renderizarItensDropdown(startups);
        }
    } catch (_) {}

    // =========================================================================
    // CENTRAL DE NOTIFICAÇÕES AGRUPADAS ("Exige ação" vs "Histórico")
    // =========================================================================
    let alertasMatch = [];
    let alertasPrazos = [];
    let abaAtiva = 'acao'; // 'acao' | 'historico'

    function exibirPopUpNotificacao(alerta, opcoes = {}) {
        if (!alerta) return;

        const antigo = document.getElementById('anjo-toast-notificacao');
        if (antigo) antigo.remove();

        const ehPrazo = alerta._tipo === 'prazos' || alerta.dias_restantes !== undefined;
        const tagTexto = ehPrazo
            ? (alerta.nivel_urgencia === 'critico' ? `Prazo crítico · ${alerta.dias_restantes}d` : `Prazo · ${alerta.dias_restantes}d`)
            : `${alerta.score_match || 80}% compatível`;

        const titulo = alerta.edital?.title || alerta.titulo || 'Alerta de edital';
        const editalId = alerta.edital_id;
        const mensagem = alerta.mensagem || 'Confira os requisitos e o prazo deste edital.';

        const toast = document.createElement('div');
        toast.id = 'anjo-toast-notificacao';
        toast.className = 'toast-alerta-critico';
        toast.setAttribute('role', 'status');

        const topo = document.createElement('div');
        topo.className = 'linha-entre';

        const selo = document.createElement('span');
        selo.className = `selo ${ehPrazo ? 'selo-erro' : 'selo-sucesso'}`;
        const iconeSelo = document.createElement('i');
        iconeSelo.className = `ph ${ehPrazo ? 'ph-clock-countdown' : 'ph-sparkle'}`;
        iconeSelo.setAttribute('aria-hidden', 'true');
        const txtSelo = document.createElement('span');
        txtSelo.textContent = tagTexto;
        selo.append(iconeSelo, txtSelo);

        const btnFecharToast = document.createElement('button');
        btnFecharToast.type = 'button';
        btnFecharToast.className = 'btn btn-fantasma btn-icone';
        btnFecharToast.setAttribute('aria-label', 'Fechar alerta');
        const iconeX = document.createElement('i');
        iconeX.className = 'ph ph-x';
        iconeX.setAttribute('aria-hidden', 'true');
        btnFecharToast.appendChild(iconeX);

        topo.append(selo, btnFecharToast);

        const tituloEl = document.createElement('div');
        tituloEl.className = 'alerta-item-titulo';
        tituloEl.textContent = titulo;

        const msgEl = document.createElement('div');
        msgEl.className = 'alerta-item-mensagem';
        msgEl.textContent = mensagem;

        const acoes = document.createElement('div');
        acoes.className = 'alerta-item-acoes';

        const btnDispensar = document.createElement('button');
        btnDispensar.type = 'button';
        btnDispensar.className = 'btn btn-fantasma btn-sm';
        btnDispensar.textContent = 'Dispensar';

        const btnVer = document.createElement('button');
        btnVer.type = 'button';
        btnVer.className = 'btn btn-primario btn-sm';
        btnVer.textContent = 'Ver no Radar';

        acoes.append(btnDispensar, btnVer);
        toast.append(topo, tituloEl, msgEl, acoes);
        document.body.appendChild(toast);

        const fechar = () => {
            sessionStorage.setItem('anjo_popup_silenciado_sessao', '1');
            if (alerta.id) {
                localStorage.setItem(`anjo_notif_dispensada_${alerta._tipo}_${alerta.id}`, '1');
            }
            toast.remove();
        };

        const dispensarEFechar = () => {
            if (alerta.id && !String(alerta.id).startsWith('fallback_')) {
                if (ehPrazo) marcarAlertaPrazoComoLido(alerta.id);
                else marcarAlertaComoLido(alerta.id);
            }
            fechar();
        };

        btnFecharToast.addEventListener('click', dispensarEFechar);
        btnDispensar.addEventListener('click', dispensarEFechar);
        btnVer.addEventListener('click', () => {
            fechar();
            if (editalId) {
                if (window.selectEdital) window.selectEdital(editalId);
                else window.location.href = `busca-editais.html?edital_id=${editalId}`;
            }
        });

        if (!opcoes.persistente) {
            setTimeout(() => {
                if (document.getElementById('anjo-toast-notificacao') === toast) fechar();
            }, 8000);
        }
    }

    function renderizarCentralAlertas() {
        if (!badgeContador || !listaAlertasDropdown) return;

        const todosAgrupados = agruparAlertasRepetidos([...alertasPrazos, ...alertasMatch]);
        const exigeAcao = todosAgrupados.filter(a => !a.lido);
        const historico = todosAgrupados.filter(a => Boolean(a.lido));

        const contadorAcaoEl = document.getElementById('contadorAbaAcao');
        const contadorHistEl = document.getElementById('contadorAbaHistorico');
        if (contadorAcaoEl) contadorAcaoEl.textContent = String(exigeAcao.length);
        if (contadorHistEl) contadorHistEl.textContent = String(historico.length);

        if (exigeAcao.length > 0) {
            badgeContador.textContent = exigeAcao.length > 9 ? '9+' : String(exigeAcao.length);
            badgeContador.style.display = 'inline-flex';
        } else {
            badgeContador.style.display = 'none';
        }

        const listaExibida = abaAtiva === 'historico' ? historico : exigeAcao;
        listaAlertasDropdown.replaceChildren();

        if (listaExibida.length === 0) {
            const vazio = document.createElement('div');
            vazio.className = 'alertas-vazio';
            const icone = document.createElement('i');
            icone.className = abaAtiva === 'historico' ? 'ph ph-clock-counter-clockwise' : 'ph ph-check-circle';
            icone.setAttribute('aria-hidden', 'true');
            const texto = document.createElement('p');
            texto.textContent = abaAtiva === 'historico'
                ? 'Nenhuma notificação no histórico.'
                : 'Tudo em dia! Nenhum alerta exige sua ação agora.';
            vazio.append(icone, texto);
            listaAlertasDropdown.appendChild(vazio);
            return;
        }

        listaExibida.forEach((alerta) => {
            const ehPrazo = alerta._tipo === 'prazos';
            const cardEl = document.createElement('div');
            let classeBorda = 'match';
            let classeSelo = 'selo-sucesso';
            let iconeSeloNome = 'ph-sparkle';
            let textoSelo = `${alerta.score_match || 80}% compatível`;

            if (ehPrazo) {
                if (alerta.nivel_urgencia === 'critico') {
                    classeBorda = 'critico';
                    classeSelo = 'selo-erro';
                    iconeSeloNome = 'ph-warning-circle';
                    textoSelo = `Prazo crítico · ${alerta.dias_restantes}d`;
                } else {
                    classeBorda = 'aviso';
                    classeSelo = 'selo-aviso';
                    iconeSeloNome = 'ph-clock-countdown';
                    textoSelo = `Prazo · ${alerta.dias_restantes}d`;
                }
            }

            cardEl.className = `alerta-item-card ${classeBorda}`;

            const topo = document.createElement('div');
            topo.className = 'alerta-item-topo';

            const badgesWrap = document.createElement('div');
            badgesWrap.className = 'alerta-item-badges';

            const selo = document.createElement('span');
            selo.className = `selo ${classeSelo}`;
            const iconeSelo = document.createElement('i');
            iconeSelo.className = `ph ${iconeSeloNome}`;
            iconeSelo.setAttribute('aria-hidden', 'true');
            const txtSelo = document.createElement('span');
            txtSelo.textContent = textoSelo;
            selo.append(iconeSelo, txtSelo);
            badgesWrap.appendChild(selo);

            if (alerta._ocorrencias > 1) {
                const seloAgrupado = document.createElement('span');
                seloAgrupado.className = 'selo';
                seloAgrupado.textContent = `${alerta._ocorrencias} alertas`;
                badgesWrap.appendChild(seloAgrupado);
            }

            topo.appendChild(badgesWrap);

            if (!alerta.lido) {
                const btnLido = document.createElement('button');
                btnLido.type = 'button';
                btnLido.className = 'btn btn-fantasma btn-sm';
                btnLido.innerHTML = '<i class="ph ph-check" aria-hidden="true"></i><span>Arquivar</span>';
                btnLido.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    for (const id of alerta._idsAgrupados) {
                        if (id && !String(id).startsWith('fallback_')) {
                            try {
                                if (ehPrazo) await marcarAlertaPrazoComoLido(id);
                                else await marcarAlertaComoLido(id);
                            } catch (_) {}
                        }
                        const alvo = (ehPrazo ? alertasPrazos : alertasMatch).find(x => x.id === id);
                        if (alvo) alvo.lido = true;
                    }
                    renderizarCentralAlertas();
                });
                topo.appendChild(btnLido);
            }

            const tituloEl = document.createElement('div');
            tituloEl.className = 'alerta-item-titulo';
            tituloEl.textContent = alerta.edital?.title || alerta.titulo || 'Edital';

            const msgEl = document.createElement('div');
            msgEl.className = 'alerta-item-mensagem';
            msgEl.textContent = alerta.mensagem || '';

            const acoes = document.createElement('div');
            acoes.className = 'alerta-item-acoes';

            if (ehPrazo && !String(alerta.id).startsWith('fallback_')) {
                const btnEmail = document.createElement('button');
                btnEmail.type = 'button';
                btnEmail.className = 'btn btn-sm';
                btnEmail.innerHTML = '<i class="ph ph-envelope-simple" aria-hidden="true"></i><span>Enviar e-mail</span>';
                btnEmail.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    btnEmail.disabled = true;
                    btnEmail.textContent = 'Enviando…';
                    try {
                        const res = await dispararEmailAlertaPrazo(alerta.id);
                        btnEmail.textContent = res?.sucesso ? 'Enviado' : 'Falha';
                    } catch (_) {
                        btnEmail.textContent = 'Erro';
                    }
                });
                acoes.appendChild(btnEmail);
            }

            const btnVer = document.createElement('button');
            btnVer.type = 'button';
            btnVer.className = 'btn btn-primario btn-sm';
            btnVer.innerHTML = '<span>Abrir edital</span><i class="ph ph-arrow-right" aria-hidden="true"></i>';
            btnVer.addEventListener('click', (e) => {
                e.stopPropagation();
                fecharDropdownAlertas();
                const editalId = alerta.edital_id;
                if (window.selectEdital && editalId) window.selectEdital(editalId);
                else if (editalId) window.location.href = `busca-editais.html?edital_id=${editalId}`;
                else window.location.href = 'busca-editais.html';
            });
            acoes.appendChild(btnVer);

            cardEl.append(topo, tituloEl, msgEl, acoes);
            listaAlertasDropdown.appendChild(cardEl);
        });
    }

    abasFiltroAlertas.forEach((btn) => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            abasFiltroAlertas.forEach((b) => {
                b.classList.remove('ativa');
                b.setAttribute('aria-selected', 'false');
            });
            btn.classList.add('ativa');
            btn.setAttribute('aria-selected', 'true');
            abaAtiva = btn.dataset.aba || 'acao';
            renderizarCentralAlertas();
        });
    });

    btnSinoAlertas?.addEventListener('click', (e) => {
        e.stopPropagation();
        fecharDropdownStartups();
        fecharMenuUsuario();
        const abriu = alertasDropdown.classList.toggle('active');
        btnSinoAlertas.setAttribute('aria-expanded', String(abriu));
    });

    btnMarcarTodosLidos?.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
            await Promise.allSettled([
                marcarTodosAlertasComoLidos(startupAtiva.id),
                marcarTodosAlertasPrazoComoLidos(startupAtiva.id)
            ]);
        } catch (_) {}
        alertasMatch.forEach(a => { a.lido = true; });
        alertasPrazos.forEach(a => { a.lido = true; });
        renderizarCentralAlertas();
    });

    async function atualizarTodosAlertas(stId) {
        if (!stId) return;
        try {
            const [resMatch, resPrazos] = await Promise.allSettled([
                verificarAlertasMatch(stId),
                verificarAlertasPrazosCriticos(stId, 15)
            ]);

            if (resMatch.status === 'fulfilled' && resMatch.value?.sucesso) {
                alertasMatch = (resMatch.value.dados || []).map(a => ({ ...a, _tipo: 'match' }));
            }
            if (resPrazos.status === 'fulfilled' && resPrazos.value?.sucesso) {
                alertasPrazos = (resPrazos.value.dados || []).map(a => ({ ...a, _tipo: 'prazos' }));
            }

            if (alertasMatch.length === 0 && alertasPrazos.length === 0) {
                try {
                    const cacheLocal = JSON.parse(localStorage.getItem('alertas_cache_local') || 'null');
                    if (cacheLocal) {
                        alertasPrazos = (cacheLocal.prazos || []).map(a => ({ ...a, _tipo: 'prazos' }));
                        alertasMatch = (cacheLocal.match || []).map(a => ({ ...a, _tipo: 'match' }));
                    }
                } catch (_) {}
            }

            if (alertasMatch.length === 0 && alertasPrazos.length === 0) {
                try {
                    const editais = await listarEditais({ startupId: stId });
                    if (Array.isArray(editais) && editais.length > 0) {
                        const calculados = [];
                        editais.forEach((ed) => {
                            const dias = calcularDiasRestantes(ed.deadline);
                            if (dias !== null && dias >= 0 && dias <= 15) {
                                const nivel = dias <= 3 ? 'critico' : (dias <= 7 ? 'urgente' : 'atencao');
                                calculados.push({
                                    id: `fallback_prazo_${ed.id}`,
                                    edital_id: ed.id,
                                    _tipo: 'prazos',
                                    nivel_urgencia: nivel,
                                    dias_restantes: dias,
                                    titulo: ed.name || ed.title,
                                    mensagem: dias === 0
                                        ? `O edital encerra hoje (${ed.deadline}). Conclua sua submissão.`
                                        : `Faltam ${dias} dias para o encerramento das inscrições (${ed.deadline}).`,
                                    lido: false,
                                    edital: { title: ed.name || ed.title }
                                });
                            }
                        });
                        calculados.sort((a, b) => a.dias_restantes - b.dias_restantes);
                        alertasPrazos = calculados.slice(0, 10);
                    }
                } catch (_) {}
            }

            renderizarCentralAlertas();

            const alertaMaisCritico = alertasPrazos.find(a => !a.lido && a.nivel_urgencia === 'critico');
            if (alertaMaisCritico && !sessionStorage.getItem('anjo_popup_silenciado_sessao')) {
                const chaveDispensado = `anjo_notif_dispensada_${alertaMaisCritico._tipo}_${alertaMaisCritico.id}`;
                const chaveSessao = `anjo_notif_visto_${alertaMaisCritico._tipo}_${alertaMaisCritico.id}`;
                if (!localStorage.getItem(chaveDispensado) && !sessionStorage.getItem(chaveSessao)) {
                    sessionStorage.setItem(chaveSessao, '1');
                    setTimeout(() => exibirPopUpNotificacao(alertaMaisCritico), 1200);
                }
            }
        } catch (_) {
            renderizarCentralAlertas();
        }
    }

    atualizarTodosAlertas(startupAtiva.id);
}
