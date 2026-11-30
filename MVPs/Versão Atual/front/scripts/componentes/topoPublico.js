/*
 * Cabeçalho das páginas públicas (página inicial e página do app Android).
 * Estilos: estilos/topo-publico.css.
 *
 * - Abre e fecha o menu do celular (#btnMenuMobile).
 * - Para quem já está logado, "Entrar" vira "Acessar painel" e "Criar conta" some.
 *
 * `prefixoPaginas`: caminho até a pasta paginas/ a partir da página atual
 * ('paginas/' na raiz do site, '' dentro de paginas/).
 */
export function inicializarTopoPublico({ prefixoPaginas = '' } = {}) {
    const topbar = document.getElementById('topbar');
    const btnMenu = document.getElementById('btnMenuMobile');

    if (topbar && btnMenu) {
        const fecharMenu = () => {
            topbar.classList.remove('menu-open');
            btnMenu.setAttribute('aria-expanded', 'false');
        };

        btnMenu.addEventListener('click', () => {
            const aberto = topbar.classList.toggle('menu-open');
            btnMenu.setAttribute('aria-expanded', String(aberto));
        });

        topbar.querySelectorAll('.nav-list a').forEach((link) => link.addEventListener('click', fecharMenu));
        document.addEventListener('keydown', (evento) => {
            if (evento.key === 'Escape' && topbar.classList.contains('menu-open')) {
                fecharMenu();
                btnMenu.focus();
            }
        });
    }

    if (localStorage.getItem('token_autenticacao')) {
        document.querySelectorAll('[data-auth-entrar]').forEach((link) => {
            link.textContent = 'Acessar painel';
            link.setAttribute('href', `${prefixoPaginas}inicio.html`);
        });

        document.querySelectorAll('[data-auth-cadastro]').forEach((link) => {
            (link.closest('.nav-mobile-item') || link).hidden = true;
        });
    }
}
