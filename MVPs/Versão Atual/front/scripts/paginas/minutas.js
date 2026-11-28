import {
    usuarioEstaAutenticado,
    possuiStartupSelecionada,
    obterUsuarioLogado
} from '../servicos/servicoAutenticacao.js?v=20261128';
import { inicializarTema } from '../componentes/tema.js?v=20261128';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261128';
import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261128';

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

inicializarSidebarGlobal('minutas');
inicializarSeletorGlobal('container-seletor-global');
