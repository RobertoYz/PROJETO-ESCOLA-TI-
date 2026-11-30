import { inicializarTema } from '../componentes/tema.js?v=20261215';
import { buscarPlanos } from '../servicos/servicoPlanos.js?v=20261215';
import { inicializarTopoPublico } from '../componentes/topoPublico.js?v=20261215';

inicializarTema();

const ehCapacitorApp =
    window.Capacitor !== undefined ||
    window.location.protocol === 'capacitor:' ||
    (window.location.hostname === 'localhost' && window.location.protocol === 'https:') ||
    (navigator.userAgent && (navigator.userAgent.includes('wv') || navigator.userAgent.includes('Capacitor')));

if (ehCapacitorApp) {
    window.location.replace('paginas/login.html');
}

inicializarTopoPublico({ prefixoPaginas: 'paginas/' });
const topbar = document.getElementById('topbar');

// Seção de planos: quem já tem conta vai para a própria assinatura
if (localStorage.getItem('token_autenticacao')) {
    document.querySelectorAll('[data-plano-acao]').forEach((link) => {
        link.textContent = 'Ver minha assinatura';
        link.setAttribute('href', 'paginas/assinatura.html');
    });
}

// Os cartões já vêm com os valores do PlanoSeeder; se a API responder, usa os valores atuais
function formatarPrecoPlano(valor) {
    return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarArmazenamento(mb) {
    const n = Number(mb);
    return n >= 1024 ? `${Math.round(n / 1024)} GB` : `${n} MB`;
}

function textoPlural(qtd, singular, plural) {
    return Number(qtd) === 1 ? singular : plural;
}

async function atualizarPlanosDaApi() {
    let planos = null;
    try {
        const resposta = await buscarPlanos();
        planos = Array.isArray(resposta) ? resposta : (resposta?.dados || resposta?.data || null);
    } catch (_) {
        return;
    }
    if (!Array.isArray(planos)) return;

    planos.forEach((plano) => {
        const cartao = document.querySelector(`[data-plano-id="${CSS.escape(String(plano.id))}"]`);
        if (!cartao) return;
        const definir = (seletor, texto) => {
            const el = cartao.querySelector(seletor);
            if (el && texto) el.textContent = texto;
        };
        const preco = plano.preco ?? plano.preco_mensal;
        const membros = plano.limite_membros_equipe ?? plano.limite_usuarios;

        if (plano.nome) definir('[data-plano-nome]', plano.nome);
        if (preco !== undefined && preco !== null) definir('[data-plano-preco]', formatarPrecoPlano(preco));
        if (plano.limite_startups) {
            definir('[data-plano-startups]', `Até ${plano.limite_startups} ${textoPlural(plano.limite_startups, 'startup', 'startups')}`);
        }
        if (membros === null) {
            definir('[data-plano-membros]', 'Usuários ilimitados');
        } else if (membros) {
            definir('[data-plano-membros]', Number(membros) === 1 ? '1 usuário (o titular)' : `Até ${membros} usuários`);
        }
        if (plano.limite_minutas_ia) {
            definir('[data-plano-minutas]', `Até ${plano.limite_minutas_ia} ${textoPlural(plano.limite_minutas_ia, 'minuta', 'minutas')} por IA por mês`);
        }
        if (plano.limite_armazenamento_mb) {
            definir('[data-plano-armazenamento]', `${formatarArmazenamento(plano.limite_armazenamento_mb)} de arquivos no Kanban`);
        }
    });
}

if (document.getElementById('planos')) {
    atualizarPlanosDaApi();
}

const tabs = Array.from(document.querySelectorAll('[data-app-tab]'));
const panels = Array.from(document.querySelectorAll('[data-app-panel]'));

function ativarTela(tabAlvo) {
    const chave = tabAlvo.getAttribute('data-app-tab');

    tabs.forEach((tab) => {
        const selecionada = tab === tabAlvo;
        tab.setAttribute('aria-selected', String(selecionada));
        tab.setAttribute('tabindex', selecionada ? '0' : '-1');
    });

    panels.forEach((panel) => {
        panel.hidden = panel.getAttribute('data-app-panel') !== chave;
    });
}

tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => ativarTela(tab));
    tab.addEventListener('keydown', (evento) => {
        if (evento.key !== 'ArrowRight' && evento.key !== 'ArrowLeft') return;
        evento.preventDefault();
        const proximo = evento.key === 'ArrowRight'
            ? (index + 1) % tabs.length
            : (index - 1 + tabs.length) % tabs.length;
        tabs[proximo].focus();
        ativarTela(tabs[proximo]);
    });
});

// A marca grande do topo e o logo do cabeçalho não aparecem juntos: o logo do cabeçalho
// fica escondido enquanto a marca grande está visível e surge quando ela sai da tela.
// Sem JavaScript (ou sem IntersectionObserver), o logo do cabeçalho fica sempre visível.
const marcaHero = document.querySelector('.hero-marca');
if (topbar && marcaHero && 'IntersectionObserver' in window) {
    const alturaTopo = parseFloat(getComputedStyle(document.body).getPropertyValue('--altura-topbar')) || 92;
    const observador = new IntersectionObserver(([entrada]) => {
        topbar.classList.toggle('topbar-marca-oculta', entrada.isIntersecting);
    }, { rootMargin: `-${alturaTopo}px 0px 0px 0px` });
    observador.observe(marcaHero);
}
