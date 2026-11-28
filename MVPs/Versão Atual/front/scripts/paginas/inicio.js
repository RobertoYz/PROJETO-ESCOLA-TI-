import {
    usuarioEstaAutenticado,
    possuiStartupSelecionada,
    obterStartupAtiva,
    obterUsuarioLogado,
    usuarioEhTitular,
    usuarioTemPermissao
} from '../servicos/servicoAutenticacao.js?v=20261128';
import { inicializarTema } from '../componentes/tema.js?v=20261128';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261128';
import {
    inicializarSeletorGlobal,
    abrirModalEditarPerfil,
    abrirModalMinhaAssinatura
} from '../componentes/seletorGlobalStartup.js?v=20261128';

inicializarTema();

if (!usuarioEstaAutenticado()) {
    window.location.href = 'login.html';
} else if (!possuiStartupSelecionada()) {
    window.location.href = 'selecionar-startup.html';
}

const usuario = obterUsuarioLogado();
if (usuario?.perfil_acesso === 'admin_global') {
    window.location.replace('admin-dashboard.html');
}

inicializarSidebarGlobal('inicio');

function atualizarContextoTela() {
    const startupAtiva = obterStartupAtiva();
    const elementoTextoStartup = document.getElementById('texto-startup-ativa');
    if (startupAtiva && elementoTextoStartup) {
        elementoTextoStartup.textContent = `Startup assessorada: ${startupAtiva.nome}`;
    }

    const u = obterUsuarioLogado();
    const tituloBoasVindas = document.getElementById('titulo-boas-vindas');
    if (u?.name && tituloBoasVindas) {
        const primeiroNome = u.name.trim().split(/\s+/)[0];
        tituloBoasVindas.textContent = `Olá, ${primeiroNome}`;
    }

    const atalhoEquipe = document.getElementById('botao-equipe');
    if (atalhoEquipe) {
        const podeEquipe = usuarioEhTitular(u) || usuarioTemPermissao('equipe.gerenciar', u);
        atalhoEquipe.style.display = podeEquipe ? '' : 'none';
    }

    const atalhoAssinatura = document.getElementById('botao-assinatura');
    if (atalhoAssinatura) {
        atalhoAssinatura.style.display = usuarioEhTitular(u) ? '' : 'none';
    }
}

atualizarContextoTela();

inicializarSeletorGlobal('container-seletor-global', {
    onTrocarStartup: () => {
        atualizarContextoTela();
    }
});

document.getElementById('botao-perfil')?.addEventListener('click', (e) => {
    e.preventDefault();
    abrirModalEditarPerfil();
});

document.getElementById('botao-assinatura')?.addEventListener('click', (e) => {
    e.preventDefault();
    abrirModalMinhaAssinatura();
});
