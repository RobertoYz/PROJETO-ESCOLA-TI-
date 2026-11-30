import { requisicaoApi } from '../servicos/api.js';
import { removerToken } from '../servicos/servicoAutenticacao.js';
import { calcularDiasRestantes } from '../servicos/servicoEditais.js';

const mensagem = document.getElementById('mensagem');

function dataLocal(valor) {
    if (!valor) return '—';
    return valor.slice(0, 10).split('-').reverse().join('/');
}

function normalizarEtapa(etapa) {
    if (!etapa) return 'a_fazer';
    const s = etapa.toLowerCase().trim().replace(/[\s-]/g, '_');
    if (s.includes('andamento') || s.includes('prepar') || s.includes('desenvolvimento')) return 'em_andamento';
    if (s.includes('submet') || s.includes('envia') || s.includes('revisao')) return 'submetido';
    if (s.includes('aprov') || s.includes('conclui') || s.includes('ganho') || s.includes('homolog')) return 'aprovado';
    return 'a_fazer';
}

function obterIniciais(nome) {
    if (!nome) return 'ST';
    const partes = nome.trim().split(/\s+/);
    if (partes.length >= 2) {
        return (partes[0][0] + partes[1][0]).toUpperCase();
    }
    return nome.slice(0, 2).toUpperCase();
}

function criarKpiCard(titulo, valor, iconSvg, destaqueClasse = '') {
    const card = document.createElement('div');
    card.className = `kpi-card ${destaqueClasse}`;
    card.innerHTML = `
        <div class="kpi-icon ${destaqueClasse ? 'kpi-icon-stage' : ''}">
            ${iconSvg}
        </div>
        <div class="kpi-content">
            <span class="kpi-label">${titulo}</span>
            <span class="kpi-value">${valor}</span>
        </div>
    `;
    return card;
}

function renderizarCardProcesso(processo) {
    const card = document.createElement('article');
    card.className = 'portal-process-card';

    // Cálculo do Prazo e Urgência
    let prazoHtml = '';
    if (processo.prazo) {
        const prazoFmt = dataLocal(processo.prazo);
        const diasRestantes = calcularDiasRestantes(prazoFmt);

        let chipClasse = 'prazo-chip';
        let textoPrazo = `${prazoFmt}`;

        if (diasRestantes < 0) {
            chipClasse += ' prazo-urgente';
            textoPrazo = `Encerrado (${prazoFmt})`;
        } else if (diasRestantes === 0) {
            chipClasse += ' prazo-urgente';
            textoPrazo = `Vence Hoje!`;
        } else if (diasRestantes <= 7) {
            chipClasse += ' prazo-urgente';
            textoPrazo = `${diasRestantes}d restantes (${prazoFmt})`;
        } else {
            textoPrazo = `${diasRestantes} dias (${prazoFmt})`;
        }

        prazoHtml = `
            <span class="${chipClasse}">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 14 14"></polyline>
                </svg>
                ${textoPrazo}
            </span>
        `;
    }

    const editalRef = (processo.edital && processo.edital !== processo.titulo)
        ? `<div class="edital-origem" title="${processo.edital}">
             <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
             <span>${processo.edital}</span>
           </div>`
        : '';

    const descricaoHtml = processo.descricao
        ? `<p class="processo-card-desc">${processo.descricao}</p>`
        : '';

    card.innerHTML = `
        <div class="card-tags-row">
            <span class="badge-fase">${processo.etapa || 'Em Processo'}</span>
            ${prazoHtml}
        </div>
        <h4 class="processo-card-title">${processo.titulo}</h4>
        ${editalRef}
        ${descricaoHtml}
        <div class="card-meta-footer">
            <span class="card-data-atualizacao">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
                Atualizado em ${dataLocal(processo.atualizado_em)}
            </span>
        </div>
    `;

    return card;
}

async function carregar() {
    try {
        const { startup, agencia, resumo, processos } = await requisicaoApi('/portal/acompanhamento');

        // Preenche Meta da Startup
        const elNome = document.getElementById('nome');
        const elAgencia = document.getElementById('agencia');
        const elAvatar = document.getElementById('avatarStartup');

        if (elNome) elNome.textContent = startup.nome || 'Minha Startup';
        if (elAgencia) elAgencia.textContent = 'Assessoria por ' + (agencia.nome || 'Consultoria Parceira');
        if (elAvatar) elAvatar.textContent = obterIniciais(startup.nome);

        // Renderiza Grid de KPIs
        const containerResumo = document.getElementById('resumo');
        if (containerResumo) {
            containerResumo.innerHTML = '';

            const iconTotal = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/><path d="M14 9h5"/><path d="M14 15h5"/></svg>`;
            const iconAndamento = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>`;
            const iconSubmetido = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>`;
            const iconAprovado = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;

            containerResumo.append(
                criarKpiCard('Total de Processos', resumo.total_processos || 0, iconTotal, 'kpi-total'),
                criarKpiCard('Em Preparação', resumo.por_etapa?.['Em andamento'] || resumo.por_etapa?.['em_andamento'] || 0, iconAndamento),
                criarKpiCard('Submetidos', resumo.por_etapa?.['Submetido'] || resumo.por_etapa?.['submetido'] || 0, iconSubmetido),
                criarKpiCard('Aprovados / Ganhos', resumo.por_etapa?.['Aprovado'] || resumo.por_etapa?.['aprovado'] || 0, iconAprovado)
            );
        }

        // Distribui os processos nas Colunas do Kanban
        const contadores = { a_fazer: 0, em_andamento: 0, submetido: 0, aprovado: 0 };
        const containers = {
            a_fazer: document.getElementById('cards-a_fazer'),
            em_andamento: document.getElementById('cards-em_andamento'),
            submetido: document.getElementById('cards-submetido'),
            aprovado: document.getElementById('cards-aprovado')
        };

        // Limpa colunas
        Object.values(containers).forEach(c => { if (c) c.innerHTML = ''; });

        if (!processos || processos.length === 0) {
            mensagem.style.display = 'block';
            mensagem.textContent = 'Nenhum processo vinculado à sua startup no momento. Assim que a consultoria registrar novos editais, eles aparecerão aqui.';
        } else {
            mensagem.style.display = 'none';

            processos.forEach(proc => {
                const etapaKey = normalizarEtapa(proc.etapa);
                if (containers[etapaKey]) {
                    containers[etapaKey].appendChild(renderizarCardProcesso(proc));
                    contadores[etapaKey]++;
                } else if (containers.a_fazer) {
                    containers.a_fazer.appendChild(renderizarCardProcesso(proc));
                    contadores.a_fazer++;
                }
            });

            // Atualiza contadores dos headers das colunas
            for (const [chave, qtd] of Object.entries(contadores)) {
                const elBadge = document.getElementById(`count-${chave}`);
                if (elBadge) elBadge.textContent = qtd;

                const coluna = containers[chave];
                if (coluna && qtd === 0) {
                    coluna.innerHTML = `<div style="text-align:center;padding:1.5rem 1rem;color:#64748b;font-size:0.85rem;border:1px dashed rgba(255,255,255,0.06);border-radius:10px;">Nenhum processo nesta fase</div>`;
                }
            }
        }
    } catch (erro) {
        mensagem.style.display = 'block';
        mensagem.textContent = 'Erro ao carregar dados do portal: ' + erro.message;
    }
}

function configurarTabsMobile() {
    const tabs = document.querySelectorAll('.mobile-tab-btn');
    const board = document.getElementById('kanbanBoard');
    if (!tabs.length || !board) return;

    tabs.forEach(btn => {
        btn.addEventListener('click', () => {
            const etapa = btn.dataset.target;
            const targetCol = document.querySelector(`.kanban-readonly-column[data-etapa="${etapa}"]`);
            if (targetCol) {
                targetCol.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
            }
            tabs.forEach(t => t.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    let scrollTimeout;
    board.addEventListener('scroll', () => {
        clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(() => {
            const boardRect = board.getBoundingClientRect();
            const cols = document.querySelectorAll('.kanban-readonly-column');
            let colMaisProxima = null;
            let menorDistancia = Infinity;

            cols.forEach(col => {
                const rect = col.getBoundingClientRect();
                const distancia = Math.abs(rect.left - boardRect.left);
                if (distancia < menorDistancia) {
                    menorDistancia = distancia;
                    colMaisProxima = col;
                }
            });

            if (colMaisProxima) {
                const etapa = colMaisProxima.dataset.etapa;
                tabs.forEach(t => {
                    t.classList.toggle('active', t.dataset.target === etapa);
                });
            }
        }, 60);
    }, { passive: true });
}

document.getElementById('sair')?.addEventListener('click', async () => {
    try {
        await requisicaoApi('/auth/logout', { method: 'POST' });
    } catch (erro) {
        if (erro.status !== 401) {
            console.warn('Erro ao deslogar no backend:', erro);
        }
    }
    removerToken();
    location.replace('login.html');
});

carregar();
configurarTabsMobile();
