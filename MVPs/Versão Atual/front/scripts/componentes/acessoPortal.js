import { abrirArquivos } from './arquivosStartup.js?v=20261218';

const CHAVE_CACHE_STARTUP_PORTAL = 'startup_portal_visualizacao_cache_v1';

export function abrirPaginaPerfilVisualizacao(startup) {
    if (startup) {
        try {
            sessionStorage.setItem(CHAVE_CACHE_STARTUP_PORTAL, JSON.stringify(startup));
        } catch (_) {}
        window.location.href = `perfil-visualizacao-startup.html?id=${encodeURIComponent(startup.id)}`;
        return;
    }
    window.location.href = 'perfil-visualizacao-startup.html';
}

function criarIcone(classe) {
    const i = document.createElement('i');
    i.className = classe;
    i.setAttribute('aria-hidden', 'true');
    return i;
}

/**
 * Rodapé do card da startup: situação do portal do cliente + menu "Opções".
 * O botão tem 44px de altura (alvo de toque) e o menu usa as classes do design system.
 */
export function rodapePortal(startup, podeEditar, editarDados) {
    const rodape = document.createElement('div');
    rodape.className = 'startups-card-rodape';

    const perfil = startup.portal_acesso;
    const estado = document.createElement('span');
    if (perfil?.existe && perfil.ativo) {
        estado.className = 'selo selo-sucesso';
        estado.append(criarIcone('ph-fill ph-circle'), document.createTextNode('Portal do cliente ativo'));
    } else if (perfil?.existe) {
        estado.className = 'selo selo-aviso';
        estado.append(criarIcone('ph ph-pause-circle'), document.createTextNode('Portal do cliente pausado'));
    } else {
        estado.className = 'selo';
        estado.append(criarIcone('ph ph-circle-dashed'), document.createTextNode('Sem portal do cliente'));
    }

    const nome = startup.nome_fantasia || startup.razao_social || 'startup';
    const botaoOpcoes = document.createElement('button');
    botaoOpcoes.type = 'button';
    botaoOpcoes.className = 'btn btn-sm startups-btn-opcoes';
    botaoOpcoes.append(criarIcone('ph ph-dots-three-outline'), Object.assign(document.createElement('span'), { textContent: 'Opções' }));
    botaoOpcoes.setAttribute('aria-label', `Opções de ${nome}`);
    botaoOpcoes.setAttribute('aria-haspopup', 'menu');

    const menu = document.createElement('div');
    menu.className = 'menu startups-menu';
    menu.id = `menu-startup-${startup.id}`;
    menu.setAttribute('role', 'menu');
    menu.popover = 'auto';
    const nativo = typeof menu.showPopover === 'function';
    botaoOpcoes.setAttribute('aria-controls', menu.id);
    botaoOpcoes.setAttribute('aria-expanded', 'false');

    function posicionar() {
        const caixa = botaoOpcoes.getBoundingClientRect();
        menu.style.right = `${Math.max(8, document.documentElement.clientWidth - caixa.right)}px`;
        const abaixo = innerHeight - caixa.bottom >= 200;
        menu.style.top = abaixo ? `${caixa.bottom + 6}px` : 'auto';
        menu.style.bottom = abaixo ? 'auto' : `${innerHeight - caixa.top + 6}px`;
    }

    function fechar() {
        if (nativo) menu.hidePopover();
        else menu.hidden = true;
        botaoOpcoes.setAttribute('aria-expanded', 'false');
    }

    const itens = () => Array.from(menu.querySelectorAll('.menu-item:not(:disabled)'));

    if (nativo) {
        botaoOpcoes.popoverTargetElement = menu;
        menu.addEventListener('beforetoggle', (evento) => {
            const aberto = evento.newState === 'open';
            botaoOpcoes.setAttribute('aria-expanded', String(aberto));
            if (aberto) posicionar();
        });
        menu.addEventListener('toggle', (evento) => {
            if (evento.newState === 'open') itens()[0]?.focus();
        });
    } else {
        menu.hidden = true;
        botaoOpcoes.addEventListener('click', () => {
            if (!menu.hidden) { fechar(); return; }
            posicionar();
            menu.hidden = false;
            botaoOpcoes.setAttribute('aria-expanded', 'true');
            itens()[0]?.focus();
        });
        menu.addEventListener('focusout', (evento) => {
            if (!rodape.contains(evento.relatedTarget)) fechar();
        });
    }

    // Navegação por setas dentro do menu
    menu.addEventListener('keydown', (evento) => {
        const lista = itens();
        const atual = lista.indexOf(document.activeElement);
        if (evento.key === 'ArrowDown') { evento.preventDefault(); lista[(atual + 1) % lista.length]?.focus(); }
        if (evento.key === 'ArrowUp') { evento.preventDefault(); lista[(atual - 1 + lista.length) % lista.length]?.focus(); }
        if (evento.key === 'Escape') { fechar(); botaoOpcoes.focus(); }
    });

    for (const [texto, icone, acao, permitido] of [
        ['Editar dados', 'ph ph-pencil-simple', editarDados, true],
        ['Perfil de visualização do cliente', 'ph ph-eye', () => abrirPaginaPerfilVisualizacao(startup), podeEditar],
        ['Arquivos anexados', 'ph ph-paperclip', () => abrirArquivos(startup), true]
    ]) {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'menu-item';
        item.setAttribute('role', 'menuitem');
        item.append(criarIcone(icone), document.createTextNode(texto));
        item.disabled = !permitido;
        if (!permitido) item.title = 'Você não tem permissão para esta ação';
        item.addEventListener('click', () => { fechar(); botaoOpcoes.focus(); acao(); });
        menu.append(item);
    }

    rodape.append(estado, botaoOpcoes, menu);
    return rodape;
}
