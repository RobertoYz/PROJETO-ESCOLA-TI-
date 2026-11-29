import { inicializarTema } from '../componentes/tema.js?v=20261212';
import { inicializarTopoPublico } from '../componentes/topoPublico.js?v=20261212';

inicializarTema();
inicializarTopoPublico();

// Quem já está logado vai direto para o painel pelo botão da versão web
const btnTestarWebMobile = document.getElementById('btnTestarWebMobile');
if (btnTestarWebMobile && localStorage.getItem('token_autenticacao')) {
    btnTestarWebMobile.href = 'inicio.html';
    btnTestarWebMobile.textContent = 'Acessar plataforma';
}

const mobileUrl = `${window.location.origin}/paginas/login.html`;
const qrImg = document.getElementById('qrCodeImg');
if (qrImg) {
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(mobileUrl)}`;
}
