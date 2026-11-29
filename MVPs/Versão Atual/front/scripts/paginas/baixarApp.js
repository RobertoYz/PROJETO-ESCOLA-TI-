import { inicializarTema } from '../componentes/tema.js?v=20261206';

inicializarTema();

// Atualiza a URL do QR Code e ajusta links conforme o estado de autenticação

const token = localStorage.getItem('token_autenticacao');
const navLink = document.getElementById('linkNavTopo');
const brandLogo = document.getElementById('linkBrandLogo');
const btnTestarWebMobile = document.getElementById('btnTestarWebMobile');

if (token) {
    if (navLink) {
        navLink.href = 'busca-editais.html';
        navLink.textContent = 'Ver editais';
    }
    if (brandLogo) {
        brandLogo.href = 'busca-editais.html';
    }
    if (btnTestarWebMobile) {
        btnTestarWebMobile.href = 'busca-editais.html';
        btnTestarWebMobile.textContent = 'Acessar plataforma';
    }
} else {
    if (navLink) {
        navLink.href = 'login.html';
        navLink.textContent = 'Entrar';
    }
    if (brandLogo) {
        brandLogo.href = 'login.html';
    }
    if (btnTestarWebMobile) {
        btnTestarWebMobile.href = 'login.html';
    }
}

const mobileUrl = `${window.location.origin}/paginas/login.html`;
const qrImg = document.getElementById('qrCodeImg');
if (qrImg) {
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(mobileUrl)}`;
}
