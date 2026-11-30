import { requisicaoApi } from '../servicos/api.js?v=20261213';
import { baixarAnexo, excluirAnexo } from '../servicos/arquivosKanban.js?v=20261213';

const dialogo = document.getElementById('dialogoArquivos');
const aviso = document.getElementById('avisoArquivos');
const resumo = document.getElementById('resumoArquivos');
const lista = document.getElementById('listaArquivos');
let versao = 0;
dialogo?.addEventListener('close', () => ++versao);

function botao(texto, icone, classe, acao, atual) {
    const elemento = document.createElement('button');
    elemento.type = 'button';
    elemento.className = classe;
    const i = document.createElement('i');
    i.className = icone;
    i.setAttribute('aria-hidden', 'true');
    const rotulo = document.createElement('span');
    rotulo.textContent = texto;
    elemento.append(i, rotulo);
    elemento.addEventListener('click', async () => {
        elemento.disabled = true;
        elemento.setAttribute('aria-busy', 'true');
        try {
            await acao();
        } catch (erro) {
            if (atual === versao && erro.name !== 'AbortError') aviso.textContent = erro.message;
        } finally {
            elemento.disabled = false;
            elemento.removeAttribute('aria-busy');
        }
    });
    return elemento;
}

export async function abrirArquivos(startup) {
    if (!dialogo) return;
    const atual = ++versao;
    document.getElementById('tituloArquivos').textContent = `Arquivos de ${startup.nome_fantasia || startup.razao_social}`;
    lista.replaceChildren();
    resumo.textContent = '';
    aviso.textContent = 'Carregando arquivos…';
    aviso.hidden = false;
    if (!dialogo.open) dialogo.showModal();
    try {
        const dados = await requisicaoApi(`/startups/${startup.id}/arquivos`);
        if (atual !== versao) return;
        resumo.textContent = `${dados.usado_mb.toLocaleString('pt-BR')} MB em ${dados.total_arquivos} arquivo(s)`;
        aviso.textContent = dados.total_arquivos ? '' : 'Esta startup ainda não tem arquivos anexados nos cards do Kanban.';
        aviso.hidden = !aviso.textContent;
        for (const arquivo of dados.arquivos) {
            const item = document.createElement('li');
            item.className = 'startups-arquivo';
            const textos = document.createElement('div');
            textos.className = 'startups-arquivo-textos';
            const nome = document.createElement('strong');
            nome.textContent = arquivo.nome_arquivo;
            const detalhes = document.createElement('span');
            detalhes.className = 'texto-apoio';
            detalhes.textContent = [arquivo.card_titulo, arquivo.etapa_nome, `${arquivo.tamanho_mb.toLocaleString('pt-BR')} MB`].filter(Boolean).join(' · ');
            textos.append(nome, detalhes);

            const acoes = document.createElement('div');
            acoes.className = 'linha';
            acoes.append(botao('Baixar', 'ph ph-download-simple', 'btn btn-sm', () => baixarAnexo(arquivo.id, arquivo.nome_arquivo), atual));
            if (dados.pode_excluir) {
                acoes.append(botao('Excluir', 'ph ph-trash', 'btn btn-sm btn-perigo-contorno', async () => {
                    // eslint-disable-next-line no-alert
                    if (!window.confirm(`Excluir permanentemente ${arquivo.nome_arquivo}?`)) return;
                    await excluirAnexo(arquivo.id);
                    if (atual === versao) await abrirArquivos(startup);
                }, atual));
            }
            item.append(textos, acoes);
            lista.append(item);
        }
    } catch (erro) {
        if (atual === versao) aviso.textContent = erro.message;
    }
}
