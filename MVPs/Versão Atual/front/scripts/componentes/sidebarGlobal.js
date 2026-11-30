import { obterUsuarioLogado, usuarioEhTitular, usuarioTemPermissao, removerToken } from '../servicos/servicoAutenticacao.js?v=20261212';

const VERSAO_ASSETS = '20261212';

function garantirDependenciasDesignSystem() {
    const head = document.head;
    if (!head) return;

    const folhas = [
        ['phosphor-regular-css', `../vendor/phosphor/regular/style.css?v=${VERSAO_ASSETS}`],
        ['phosphor-fill-css', `../vendor/phosphor/fill/style.css?v=${VERSAO_ASSETS}`],
        ['anjo-tokens-css', `../estilos/tokens.css?v=${VERSAO_ASSETS}`],
        ['anjo-layout-sidebar-css', `../estilos/layout.css?v=${VERSAO_ASSETS}`]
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
            head.appendChild(link);
        }
    }

    // Sincroniza data-tema com body.dark-mode em páginas antigas
    if (!document.documentElement.hasAttribute('data-tema')) {
        const salvo = localStorage.getItem('tema_preferido');
        const escuro = salvo ? salvo === 'dark' : document.body?.classList.contains('dark-mode');
        document.documentElement.setAttribute('data-tema', escuro ? 'escuro' : 'claro');
    }
}

/**
 * Componente Sidebar Global
 * - Inicia FECHADA (recolhida, .collapsed) por padrão no desktop, abrindo só quando o usuário clicar.
 * - Usa exclusivamente ícones Phosphor (zero emojis) e o logo oficial da marca.
 */
export function inicializarSidebarGlobal(paginaAtiva = 'inicio') {
    garantirDependenciasDesignSystem();

    const sidebarEl = document.getElementById('sidebar');
    if (!sidebarEl) return;

    // A barra lateral sempre começa recolhida no desktop
    sidebarEl.classList.add('collapsed');

    const usuario = obterUsuarioLogado();
    const ehAdminGlobal = usuario?.perfil_acesso === 'admin_global';

    if (ehAdminGlobal) {
        const paginasRestritasAdmin = ['kanban', 'startups', 'equipe', 'minutas'];
        if (paginasRestritasAdmin.includes(paginaAtiva)) {
            window.location.replace('admin-dashboard.html');
            return;
        }

        sidebarEl.innerHTML = `
            <div class="sidebar-header">
                <a class="sidebar-logo" href="admin-dashboard.html" title="AnjoNexus">
                    <img class="logo-claro" src="../imagens/logo-marca.png" alt="AnjoNexus" width="48" height="28">
                    <img class="logo-escuro" src="../imagens/logo-marca-escuro.png" alt="AnjoNexus" width="48" height="28">
                    <span class="sidebar-logo-texto">AnjoNexus</span>
                </a>
                <button class="sidebar-toggle-btn toggle-btn" id="toggleSidebar" type="button" aria-expanded="false" aria-label="Expandir menu lateral" title="Expandir menu lateral">
                    <i class="ph ph-sidebar-simple" aria-hidden="true"></i>
                </button>
            </div>
            <div class="sidebar-admin-badge">Super Admin Global</div>

            <nav class="nav-menu" aria-label="Navegação principal">
                <a href="admin-dashboard.html" class="nav-item" data-pagina="admin" title="Painel de Governança" aria-label="Painel de Governança">
                    <i class="ph ph-shield-check" aria-hidden="true"></i>
                    <span class="nav-text">Painel de Governança</span>
                </a>
                <a href="busca-editais.html" class="nav-item" data-pagina="busca" title="Catálogo de Editais" aria-label="Catálogo de Editais">
                    <i class="ph ph-crosshair" aria-hidden="true"></i>
                    <span class="nav-text">Catálogo de Editais</span>
                </a>
            </nav>

            <div class="sidebar-footer">
                <a href="login.html" id="btnSidebarSair" class="nav-item nav-item-sair" title="Sair da conta" aria-label="Sair da conta">
                    <i class="ph ph-sign-out" aria-hidden="true"></i>
                    <span class="nav-text">Sair da conta</span>
                </a>
            </div>
        `;

        configurarComportamentoSidebar(sidebarEl, paginaAtiva);
        return;
    }

    const podeGerenciarEquipe = usuarioEhTitular(usuario) || usuarioTemPermissao('equipe.gerenciar', usuario);

    sidebarEl.innerHTML = `
        <div class="sidebar-header">
            <a class="sidebar-logo" href="inicio.html" title="AnjoNexus — Início">
                <img class="logo-claro" src="../imagens/logo-marca.png" alt="AnjoNexus" width="48" height="28">
                <img class="logo-escuro" src="../imagens/logo-marca-escuro.png" alt="AnjoNexus" width="48" height="28">
                <span class="sidebar-logo-texto">AnjoNexus</span>
            </a>
            <button class="sidebar-toggle-btn toggle-btn" id="toggleSidebar" type="button" aria-expanded="false" aria-label="Expandir menu lateral" title="Expandir menu lateral">
                <i class="ph ph-sidebar-simple" aria-hidden="true"></i>
            </button>
        </div>

        <nav class="nav-menu" aria-label="Navegação principal">
            <a href="inicio.html" class="nav-item" data-pagina="inicio" title="Início" aria-label="Início">
                <i class="ph ph-house" aria-hidden="true"></i>
                <span class="nav-text">Início</span>
            </a>

            <a href="busca-editais.html" class="nav-item" data-pagina="busca" title="Radar de Editais" aria-label="Radar de Editais">
                <i class="ph ph-crosshair" aria-hidden="true"></i>
                <span class="nav-text">Radar de Editais</span>
            </a>

            <a href="kanban.html" class="nav-item" data-pagina="kanban" title="Pipeline Kanban" aria-label="Pipeline Kanban">
                <i class="ph ph-kanban" aria-hidden="true"></i>
                <span class="nav-text">Pipeline Kanban</span>
            </a>

            <a href="minutas.html" class="nav-item" data-pagina="minutas" title="Minutas" aria-label="Minutas">
                <i class="ph ph-file-text" aria-hidden="true"></i>
                <span class="nav-text">Minutas</span>
            </a>

            <a href="minhas-startups.html" class="nav-item" data-pagina="startups" title="Minhas Startups" aria-label="Minhas Startups">
                <i class="ph ph-buildings" aria-hidden="true"></i>
                <span class="nav-text">Minhas Startups</span>
            </a>

            <a href="equipe.html" id="navItemSidebarEquipe" class="nav-item" data-pagina="equipe" title="Equipe" aria-label="Equipe">
                <i class="ph ph-users-three" aria-hidden="true"></i>
                <span class="nav-text">Equipe</span>
            </a>

            <a href="baixar-app.html" class="nav-item" data-pagina="mobile" title="App Mobile Android" aria-label="App Mobile Android">
                <i class="ph ph-device-mobile" aria-hidden="true"></i>
                <span class="nav-text">App Mobile</span>
                <span class="nav-badge">APK</span>
            </a>
        </nav>

        <div class="sidebar-footer">
            <a href="login.html" id="btnSidebarSair" class="nav-item nav-item-sair" title="Sair da conta" aria-label="Sair da conta">
                <i class="ph ph-sign-out" aria-hidden="true"></i>
                <span class="nav-text">Sair da conta</span>
            </a>
        </div>
    `;

    sidebarEl.querySelector('#navItemSidebarEquipe').style.display = podeGerenciarEquipe ? 'flex' : 'none';
    configurarComportamentoSidebar(sidebarEl, paginaAtiva);
}

function configurarComportamentoSidebar(sidebarEl, paginaAtiva) {
    for (const link of sidebarEl.querySelectorAll('[data-pagina]')) {
        link.classList.toggle('active', link.dataset.pagina === (paginaAtiva === 'radar' ? 'busca' : paginaAtiva));
    }
    let backdrop = document.getElementById('sidebarBackdrop');
    if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'sidebarBackdrop';
        backdrop.className = 'sidebar-backdrop';
        document.body.appendChild(backdrop);
    }

    const btnSair = sidebarEl.querySelector('#btnSidebarSair');
    if (btnSair) {
        btnSair.addEventListener('click', () => {
            removerToken();
        });
    }

    const atualizarAcessibilidadeToggle = (botao) => {
        if (!botao) return;
        const recolhida = sidebarEl.classList.contains('collapsed');
        const rotulo = recolhida ? 'Expandir menu lateral' : 'Recolher menu lateral';
        botao.setAttribute('aria-expanded', String(!recolhida));
        botao.setAttribute('aria-label', rotulo);
        botao.title = rotulo;
    };

    const fecharMenuMobile = () => {
        sidebarEl.classList.remove('mobile-open');
        backdrop.classList.remove('active');
    };

    const abrirOuAlternarMenuMobile = () => {
        const isOpen = sidebarEl.classList.toggle('mobile-open');
        backdrop.classList.toggle('active', isOpen);
    };

    const toggleBtn = document.getElementById('toggleSidebar');
    if (toggleBtn) {
        atualizarAcessibilidadeToggle(toggleBtn);
        toggleBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (window.innerWidth <= 900) {
                abrirOuAlternarMenuMobile();
            } else {
                sidebarEl.classList.toggle('collapsed');
                atualizarAcessibilidadeToggle(toggleBtn);
            }
        });
    }

    if (window.Capacitor || window.location.protocol === 'capacitor:' || (window.location.hostname === 'localhost' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent))) {
        document.body.classList.add('is-capacitor');
    }

    const btnMobileMenu = document.getElementById('btnMobileMenu') || document.getElementById('mobileMenuBtn');
    if (btnMobileMenu) {
        btnMobileMenu.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            abrirOuAlternarMenuMobile();
        };
    }

    backdrop.onclick = fecharMenuMobile;

    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 900 && sidebarEl.classList.contains('mobile-open')) {
            if (!sidebarEl.contains(e.target) && e.target !== toggleBtn && (!btnMobileMenu || !btnMobileMenu.contains(e.target))) {
                fecharMenuMobile();
            }
        }
    });
}

export function atualizarVisibilidadeSidebarEquipe(usuario = null) {
    const itemEquipe = document.getElementById('navItemSidebarEquipe');
    if (!itemEquipe) return;
    const u = usuario || obterUsuarioLogado();
    const visivel = usuarioEhTitular(u) || usuarioTemPermissao('equipe.gerenciar', u);
    itemEquipe.style.display = visivel ? 'flex' : 'none';
}
