import {
    usuarioEstaAutenticado,
    obterUsuarioLogado,
    removerToken
} from '../servicos/servicoAutenticacao.js?v=20261201';
import { criarNovaStartup, consultarDadosCnpj } from '../servicos/servicoStartups.js?v=20261201';
import { exibirModalLimiteStartups } from '../componentes/seletorGlobalStartup.js?v=20261201';
import { inicializarTema } from '../componentes/tema.js?v=20261201';

inicializarTema();

if (!usuarioEstaAutenticado()) {
    window.location.href = 'login.html';
}

const usuarioLogado = obterUsuarioLogado();
if (usuarioLogado?.perfil_acesso === 'admin_global') {
    window.location.replace('admin-dashboard.html');
}

const el = (id) => document.getElementById(id);

// Volta para onde o usuário veio (Minhas Startups ou a escolha de startup do 1º acesso)
const veioDeMinhasStartups = document.referrer.includes('minhas-startups.html');
const destinoVoltar = veioDeMinhasStartups ? 'minhas-startups.html' : 'selecionar-startup.html';
el('linkVoltarCadastro').href = destinoVoltar;
el('linkCancelarCadastro').href = destinoVoltar;
if (veioDeMinhasStartups) el('linkVoltarCadastro').querySelector('span').textContent = 'Voltar para Minhas Startups';

if (usuarioLogado && (usuarioLogado.name || usuarioLogado.email)) {
    el('nome-consultor-topbar').textContent = usuarioLogado.name || usuarioLogado.email;
    el('consultor-identificacao').hidden = false;
}

el('botao-sair-sessao').addEventListener('click', () => {
    removerToken();
    window.location.href = 'login.html';
});

const formulario = el('formulario-cadastro-startup');
const divMensagemErro = el('mensagem-erro');
const botaoConfirmar = el('botao-confirmar');
const campoCnpj = el('campo-cnpj');
const campoRazao = el('campo-razao-social');
const botaoBuscarCnpj = el('botao-buscar-cnpj');
const avisoStatusCnpj = el('aviso-status-cnpj');

let ultimoCnpjBuscado = '';

function criarIcone(classe) {
    const i = document.createElement('i');
    i.className = classe;
    i.setAttribute('aria-hidden', 'true');
    return i;
}

function exibirErroGeral(mensagem) {
    divMensagemErro.replaceChildren(criarIcone('ph-fill ph-warning-circle'), Object.assign(document.createElement('span'), { textContent: mensagem }));
    divMensagemErro.hidden = false;
    divMensagemErro.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function definirErroCampo(campo, idErro, mensagem) {
    el(idErro).textContent = mensagem || '';
    if (mensagem) campo.setAttribute('aria-invalid', 'true');
    else campo.removeAttribute('aria-invalid');
}

function exibirAvisoCnpj(mensagem, tipo) {
    avisoStatusCnpj.className = `alerta ${tipo === 'sucesso' ? 'alerta-sucesso' : 'alerta-info'}`;
    avisoStatusCnpj.replaceChildren(
        criarIcone(tipo === 'sucesso' ? 'ph-fill ph-check-circle' : 'ph ph-spinner-gap'),
        Object.assign(document.createElement('span'), { textContent: mensagem })
    );
    avisoStatusCnpj.hidden = false;
}

function formatarCnpj(valor) {
    const d = valor.replace(/\D/g, '').slice(0, 14);
    if (d.length <= 2) return d;
    if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
    if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
    if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

function formatarCep(valor) {
    const d = valor.replace(/\D/g, '').slice(0, 8);
    return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`;
}

campoCnpj.addEventListener('input', (e) => {
    e.target.value = formatarCnpj(e.target.value);
    definirErroCampo(campoCnpj, 'erro-cnpj', '');
    const digitos = e.target.value.replace(/\D/g, '');
    if (digitos.length === 14 && digitos !== ultimoCnpjBuscado) {
        realizarBuscaCnpj(digitos);
    }
});

el('campo-cep').addEventListener('input', (e) => {
    e.target.value = formatarCep(e.target.value);
});

campoRazao.addEventListener('input', () => {
    if (campoRazao.value.trim()) definirErroCampo(campoRazao, 'erro-razao-social', '');
});

botaoBuscarCnpj.addEventListener('click', () => {
    const digitos = campoCnpj.value.replace(/\D/g, '');
    if (digitos.length !== 14) {
        definirErroCampo(campoCnpj, 'erro-cnpj', 'Digite os 14 números do CNPJ antes de buscar.');
        campoCnpj.focus();
        return;
    }
    realizarBuscaCnpj(digitos);
});

async function realizarBuscaCnpj(cnpj) {
    ultimoCnpjBuscado = cnpj;
    divMensagemErro.hidden = true;
    exibirAvisoCnpj('Consultando a Receita Federal…', 'info');
    botaoBuscarCnpj.disabled = true;
    botaoBuscarCnpj.setAttribute('aria-busy', 'true');

    try {
        const resposta = await consultarDadosCnpj(cnpj);
        const dados = resposta.dados || resposta;
        const preencher = (id, valor) => { if (valor) el(id).value = valor; };

        preencher('campo-razao-social', dados.razao_social);
        preencher('campo-nome-fantasia', dados.nome_fantasia);
        preencher('campo-data-abertura', dados.data_abertura);
        preencher('campo-porte', dados.porte);
        preencher('campo-regime-tributario', dados.regime_tributario);
        preencher('campo-nicho-atuacao', dados.nicho_atuacao);

        const end = dados.endereco || {};
        preencher('campo-cep', end.cep);
        preencher('campo-logradouro', end.logradouro);
        preencher('campo-numero', end.numero);
        preencher('campo-bairro', end.bairro);
        preencher('campo-cidade', end.cidade);
        preencher('campo-estado', end.estado);

        if (dados.razao_social) definirErroCampo(campoRazao, 'erro-razao-social', '');
        exibirAvisoCnpj(`Dados de "${dados.razao_social || 'empresa'}" preenchidos. Confira e complete o perfil de inovação.`, 'sucesso');
        el('campo-pitch').focus({ preventScroll: true });
    } catch (erro) {
        avisoStatusCnpj.hidden = true;
        definirErroCampo(campoCnpj, 'erro-cnpj', `Não foi possível buscar os dados: ${erro.message}. Você pode preencher manualmente.`);
    } finally {
        botaoBuscarCnpj.disabled = false;
        botaoBuscarCnpj.removeAttribute('aria-busy');
    }
}

formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    divMensagemErro.hidden = true;
    definirErroCampo(campoCnpj, 'erro-cnpj', '');
    definirErroCampo(campoRazao, 'erro-razao-social', '');

    const cnpj = campoCnpj.value.trim();
    const razaoSocial = campoRazao.value.trim();
    let primeiroErro = null;

    if (!cnpj) {
        definirErroCampo(campoCnpj, 'erro-cnpj', 'Informe o CNPJ.');
        primeiroErro = campoCnpj;
    } else if (cnpj.replace(/\D/g, '').length !== 14) {
        definirErroCampo(campoCnpj, 'erro-cnpj', 'O CNPJ precisa ter 14 números.');
        primeiroErro = campoCnpj;
    }
    if (!razaoSocial) {
        definirErroCampo(campoRazao, 'erro-razao-social', 'Informe a razão social.');
        primeiroErro = primeiroErro || campoRazao;
    }
    if (primeiroErro) {
        primeiroErro.focus();
        return;
    }

    const valor = (id) => el(id).value.trim() || null;
    const dadosStartup = {
        cnpj,
        razao_social: razaoSocial,
        nome_fantasia: valor('campo-nome-fantasia'),
        data_abertura: el('campo-data-abertura').value || null,
        cep: valor('campo-cep'),
        logradouro: valor('campo-logradouro'),
        numero: valor('campo-numero'),
        bairro: valor('campo-bairro'),
        cidade: valor('campo-cidade'),
        estado: el('campo-estado').value.trim().toUpperCase() || null,
        porte: valor('campo-porte'),
        regime_tributario: valor('campo-regime-tributario'),
        nicho_atuacao: valor('campo-nicho-atuacao'),
        pitch: valor('campo-pitch')
    };

    const rotulo = botaoConfirmar.querySelector('span');
    botaoConfirmar.disabled = true;
    botaoConfirmar.setAttribute('aria-busy', 'true');
    rotulo.textContent = 'Cadastrando…';

    try {
        await criarNovaStartup(dadosStartup);
        window.location.href = destinoVoltar;
    } catch (erro) {
        const codigoErro = erro?.dados?.code || erro?.dados?.codigo;
        if (erro?.status === 403 && codigoErro === 'LIMITE_STARTUPS_ATINGIDO') {
            exibirModalLimiteStartups(erro.dados || { message: erro.message });
        }
        exibirErroGeral(erro.message || 'Erro ao cadastrar a startup.');
        botaoConfirmar.disabled = false;
        botaoConfirmar.removeAttribute('aria-busy');
        rotulo.textContent = 'Cadastrar startup';
    }
});
