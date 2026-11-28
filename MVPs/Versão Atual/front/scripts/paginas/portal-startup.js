import { requisicaoApi } from '../servicos/api.js?v=20261202';
import { removerToken } from '../servicos/servicoAutenticacao.js?v=20261202';
import { calcularDiasRestantes } from '../servicos/servicoEditais.js?v=20261202';
import { inicializarTema } from '../componentes/tema.js?v=20261202';

inicializarTema();

const el = (id) => document.getElementById(id);

function criarElemento(tag, classe, texto) {
    const no = document.createElement(tag);
    if (classe) no.className = classe;
    if (texto !== undefined && texto !== null) no.textContent = texto;
    return no;
}

function criarIcone(classe) {
    const i = document.createElement('i');
    i.className = classe;
    i.setAttribute('aria-hidden', 'true');
    return i;
}

function dataLocal(valor) {
    return String(valor || '').slice(0, 10).split('-').reverse().join('/');
}

function exibirErro(mensagem) {
    const alerta = el('mensagemErro');
    alerta.replaceChildren(criarIcone('ph-fill ph-warning-circle'), criarElemento('span', null, mensagem));
    alerta.hidden = false;
}

function criarMetrica(rotulo, valor) {
    const bloco = criarElemento('div', 'metrica-bloco');
    bloco.append(criarElemento('span', 'metrica-rotulo', rotulo), criarElemento('span', 'metrica-valor', String(valor)));
    return bloco;
}

function criarProcesso(processo) {
    const card = criarElemento('article', 'cartao portal-processo');
    card.append(criarElemento('span', 'selo selo-primario', processo.etapa || 'Sem etapa'));
    card.append(criarElemento('h3', 'portal-processo-titulo', processo.titulo || 'Processo'));
    if (processo.edital && processo.edital !== processo.titulo) {
        card.append(criarElemento('p', 'texto-apoio', processo.edital));
    }
    if (processo.descricao) {
        card.append(criarElemento('p', 'portal-processo-texto', processo.descricao));
    }

    const rodape = criarElemento('div', 'portal-processo-rodape');
    if (processo.prazo) {
        const prazo = dataLocal(processo.prazo);
        const dias = calcularDiasRestantes(prazo);
        const urgente = dias !== null && dias >= 0 && dias <= 7;
        const encerrado = dias !== null && dias < 0;
        const selo = criarElemento('span', `selo ${encerrado ? 'selo-erro' : (urgente ? 'selo-aviso' : '')}`);
        selo.append(criarIcone('ph ph-calendar-blank'), criarElemento('span', null, `Prazo ${prazo}${urgente ? ` · ${dias} dia(s)` : ''}`));
        rodape.append(selo);
    }
    if (processo.atualizado_em) {
        rodape.append(criarElemento('small', 'texto-apoio', `Atualizado em ${dataLocal(processo.atualizado_em)}`));
    }
    card.append(rodape);
    return card;
}

function renderizarCarregamento() {
    el('processos').replaceChildren(...Array.from({ length: 2 }, () => {
        const card = criarElemento('div', 'cartao portal-processo');
        card.setAttribute('aria-hidden', 'true');
        card.append(criarElemento('div', 'esqueleto esqueleto-titulo'), criarElemento('div', 'esqueleto esqueleto-linha'));
        return card;
    }));
}

async function carregar() {
    renderizarCarregamento();
    const container = el('processos');
    try {
        const { startup, agencia, resumo, processos } = await requisicaoApi('/portal/acompanhamento');
        el('nome').textContent = startup?.nome || 'Acompanhamento';
        document.title = `${startup?.nome || 'Acompanhamento'} — Anjo Nexus`;
        el('agencia').textContent = agencia?.nome
            ? `Acompanhe aqui o andamento dos editais da sua empresa, conduzidos por ${agencia.nome}.`
            : 'Acompanhe aqui o andamento dos editais da sua empresa.';

        const metricas = [criarMetrica('Total de processos', resumo?.total_processos ?? processos.length)];
        Object.entries(resumo?.por_etapa || {}).forEach(([etapa, total]) => metricas.push(criarMetrica(etapa, total)));
        el('resumo').replaceChildren(...metricas);

        container.removeAttribute('aria-busy');
        if (!processos.length) {
            const vazio = criarElemento('div', 'estado');
            const icone = criarElemento('div', 'estado-icone');
            icone.append(criarIcone('ph ph-kanban'));
            vazio.append(icone, criarElemento('p', 'estado-titulo', 'Nenhum processo ainda'), criarElemento('p', 'estado-texto', 'Quando a equipe vincular um edital à sua empresa, ele aparece aqui.'));
            container.replaceChildren(vazio);
            return;
        }
        container.replaceChildren(...processos.map(criarProcesso));
    } catch (erro) {
        container.removeAttribute('aria-busy');
        container.replaceChildren();
        el('agencia').textContent = '';
        exibirErro(erro.message || 'Não foi possível carregar o acompanhamento.');
    }
}

el('sair').addEventListener('click', async () => {
    const botao = el('sair');
    botao.disabled = true;
    try {
        await requisicaoApi('/auth/logout', { method: 'POST' });
    } catch (erro) {
        if (erro.status !== 401) {
            exibirErro('Não foi possível sair agora. Tente novamente.');
            botao.disabled = false;
            return;
        }
    }
    removerToken();
    location.replace('login.html');
});

carregar();
