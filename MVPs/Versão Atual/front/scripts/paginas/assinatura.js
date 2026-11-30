import {
    usuarioEstaAutenticado,
    obterUsuarioLogado,
    usuarioEhTitular
} from '../servicos/servicoAutenticacao.js?v=20261214';
import { requisicaoApi } from '../servicos/api.js?v=20261214';
import { inicializarTema } from '../componentes/tema.js?v=20261214';
import { inicializarSidebarGlobal } from '../componentes/sidebarGlobal.js?v=20261214';
import { inicializarSeletorGlobal } from '../componentes/seletorGlobalStartup.js?v=20261214';

inicializarTema();

if (!usuarioEstaAutenticado()) {
    window.location.href = 'login.html';
}

const usuario = obterUsuarioLogado();
if (usuario?.perfil_acesso === 'admin_global') {
    window.location.replace('admin-dashboard.html');
}

inicializarSidebarGlobal('assinatura');
inicializarSeletorGlobal('container-seletor-global');

const btnVoltar = document.getElementById('btn-voltar-assinatura');
const paramsUrl = new URLSearchParams(window.location.search);
const origemUrl = paramsUrl.get('origem');
if (origemUrl && /^[a-z0-9\-_]+\.html/i.test(origemUrl) && btnVoltar) {
    btnVoltar.href = origemUrl;
}

const feedback = document.getElementById('feedbackMinhaAssinatura');
const btnRenovar = document.getElementById('btnAcaoRenovarAssinaturaPix');
const btnEscolherOutroPlano = document.getElementById('btnAcaoEscolherOutroPlanoAssinatura');
const btnOpcaoPix = document.getElementById('btnOpcaoModalPix');
const btnOpcaoCard = document.getElementById('btnOpcaoModalCard');
const btnConfirmarTroca = document.getElementById('btnConfirmarTrocaFormaPagamento');
const secaoFormaPagamento = document.getElementById('secaoFormaPagamentoAssinatura');

let formaEscolhida = 'PIX';

function formatarDataPtBr(valorIsoOuData) {
    if (!valorIsoOuData) return '--/--/----';
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(String(valorIsoOuData))) {
        return String(valorIsoOuData);
    }
    const data = new Date(valorIsoOuData);
    if (Number.isNaN(data.getTime())) return String(valorIsoOuData);
    return data.toLocaleDateString('pt-BR');
}

function formatarMoedaBrl(valor) {
    const numero = Number(valor ?? 0);
    if (Number.isNaN(numero)) return 'R$ 0,00';
    return numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function exibirFeedback(mensagem, tipo = 'sucesso') {
    if (!feedback) return;
    feedback.className = `alerta ${tipo === 'erro' ? 'alerta-erro' : 'alerta-sucesso'}`;
    feedback.replaceChildren();
    const icone = document.createElement('i');
    icone.className = tipo === 'erro' ? 'ph-fill ph-warning-circle' : 'ph-fill ph-check-circle';
    icone.setAttribute('aria-hidden', 'true');
    const texto = document.createElement('span');
    texto.textContent = mensagem;
    feedback.append(icone, texto);
    feedback.hidden = false;
}

function ocultarFeedback() {
    if (!feedback) return;
    feedback.hidden = true;
    feedback.replaceChildren();
}

function selecionarForma(forma) {
    formaEscolhida = forma === 'CARD' ? 'CARD' : 'PIX';
    const ehPix = formaEscolhida === 'PIX';
    if (btnOpcaoPix) {
        btnOpcaoPix.classList.toggle('selecionado', ehPix);
        btnOpcaoPix.setAttribute('aria-pressed', String(ehPix));
    }
    if (btnOpcaoCard) {
        btnOpcaoCard.classList.toggle('selecionado', !ehPix);
        btnOpcaoCard.setAttribute('aria-pressed', String(!ehPix));
    }
}

btnOpcaoPix?.addEventListener('click', () => selecionarForma('PIX'));
btnOpcaoCard?.addEventListener('click', () => selecionarForma('CARD'));

function atualizarBarraProgresso(elBarra, usado, limite) {
    if (!elBarra) return;
    const lim = Number(limite || 0);
    const uso = Number(usado || 0);
    const pct = lim > 0 ? Math.min(100, Math.round((uso / lim) * 100)) : 0;
    elBarra.style.width = `${pct}%`;
    elBarra.classList.toggle('critico', pct >= 100);
    elBarra.classList.toggle('atencao', pct >= 80 && pct < 100);
}

function preencherConsumoPlano(armazenamento, creditos) {
    const painel = document.getElementById('detalheConsumoPlano');
    if (!painel) return;
    painel.replaceChildren();
    if (!armazenamento && !creditos) return;

    const mb = (valor) => Number(valor ?? 0).toLocaleString('pt-BR');

    if (creditos) {
        const item = document.createElement('div');
        item.className = 'consumo-item';
        const topo = document.createElement('div');
        topo.className = 'linha-entre';
        const rotulo = document.createElement('span');
        rotulo.textContent = 'Créditos de Minutas (IA)';
        const valor = document.createElement('strong');
        valor.textContent = `${creditos.usadas ?? 0} / ${creditos.limite ?? 0} no mês`;
        topo.append(rotulo, valor);

        const trilho = document.createElement('div');
        trilho.className = 'barra-progresso-trilho';
        const barra = document.createElement('div');
        barra.className = 'barra-progresso-preenchimento';
        atualizarBarraProgresso(barra, creditos.usadas, creditos.limite);
        trilho.appendChild(barra);
        item.append(topo, trilho);
        painel.appendChild(item);
    }

    if (armazenamento) {
        const item = document.createElement('div');
        item.className = 'consumo-item';
        const topo = document.createElement('div');
        topo.className = 'linha-entre';
        const rotulo = document.createElement('span');
        rotulo.textContent = 'Armazenamento no Kanban';
        const valor = document.createElement('strong');
        valor.textContent = `${mb(armazenamento.usado_mb)} MB / ${mb(armazenamento.limite_mb)} MB`;
        topo.append(rotulo, valor);

        const trilho = document.createElement('div');
        trilho.className = 'barra-progresso-trilho';
        const barra = document.createElement('div');
        barra.className = 'barra-progresso-preenchimento';
        atualizarBarraProgresso(barra, armazenamento.usado_bytes, armazenamento.limite_bytes);
        trilho.appendChild(barra);

        const nota = document.createElement('p');
        nota.className = 'texto-discreto';
        nota.textContent = `Máximo de ${armazenamento.limite_arquivo_mb ?? 10} MB por arquivo.`;
        item.append(topo, trilho, nota);

        if (armazenamento.acima_do_limite) {
            const alertaCota = document.createElement('div');
            alertaCota.className = 'alerta alerta-aviso';
            alertaCota.textContent = 'Cota excedida. Os arquivos existentes estão preservados, mas novos uploads ficam pausados até liberar espaço ou ampliar o plano.';
            item.appendChild(alertaCota);
        }

        painel.appendChild(item);
    }
}

function preencherDadosAssinatura(dados) {
    preencherConsumoPlano(dados?.armazenamento, dados?.creditos_minutas);

    const plano = dados?.plano || { nome: 'Plano Standard', preco: 49.90, limite_startups: 2, limite_membros_equipe: 1 };
    const uso = dados?.uso_atual || { startups_cadastradas: 1, membros_equipe: 1 };
    const diasRestantes = Number(dados?.dias_restantes ?? 25);
    const podeRenovar = Boolean(dados?.pode_renovar);
    const cobrancaAberta = Boolean(dados?.cobranca_aberta);
    const emCarencia = Boolean(dados?.em_carencia);
    const statusPagamento = dados?.status_pagamento || 'ativo';
    const formaPagamento = (dados?.forma_pagamento || 'PIX').toUpperCase();
    const formaPagamentoLabel = dados?.forma_pagamento_label || (formaPagamento === 'CARD' ? 'Cartão de Crédito' : 'PIX');
    const dataVencimentoFmt = dados?.data_vencimento_formatada || dados?.assinatura_expira_em_formatada || formatarDataPtBr(dados?.assinatura_expira_em);
    const dataRepeticaoFmt = dados?.data_repeticao_formatada || dataVencimentoFmt;
    const dataLiberacaoFmt = dados?.data_liberacao_renovacao_formatada || dados?.data_liberacao_renovacao || '--/--/----';
    const perfilAcesso = dados?.perfil_acesso || obterUsuarioLogado()?.perfil_acesso || 'consultor_admin';
    const ehOwner = usuarioEhTitular() || perfilAcesso === 'consultor_admin';

    const elNome = document.getElementById('assinaturaPlanoNome');
    const elPreco = document.getElementById('assinaturaPlanoPreco');
    const elMetodo = document.getElementById('assinaturaFormaPagamentoBadge');
    const elStatus = document.getElementById('assinaturaStatusBadge');
    const elVencimento = document.getElementById('assinaturaDataVencimento');
    const elRepeticao = document.getElementById('assinaturaDataRepeticao');
    const elUsoStartups = document.getElementById('assinaturaUsoStartups');
    const elUsoMembros = document.getElementById('assinaturaUsoMembros');
    const barraStartups = document.getElementById('barraUsoStartups');
    const barraMembros = document.getElementById('barraUsoMembros');
    const elAviso = document.getElementById('assinaturaAvisoRenovacao');
    const avisoDowngrade = document.getElementById('avisoDowngrade');
    const resumoDowngrade = document.getElementById('resumoDowngrade');

    if (btnEscolherOutroPlano) {
        btnEscolherOutroPlano.style.display = ehOwner ? 'inline-flex' : 'none';
    }
    if (secaoFormaPagamento) {
        secaoFormaPagamento.style.display = ehOwner ? '' : 'none';
    }

    if (avisoDowngrade && resumoDowngrade) {
        avisoDowngrade.hidden = !dados?.plano_agendado;
        resumoDowngrade.textContent = dados?.plano_agendado
            ? `Plano ${dados.plano_agendado.nome} agendado para entrar em vigor em ${dataVencimentoFmt}.`
            : '';
    }

    if (elNome) elNome.textContent = plano.nome || 'Plano Anjo Nexus';
    if (elPreco) {
        elPreco.textContent = plano.preco_formatado
            ? `R$ ${plano.preco_formatado}/mês`
            : `${formatarMoedaBrl(plano.preco)}/mês`;
    }

    if (elMetodo) {
        elMetodo.textContent = formaPagamentoLabel;
    }
    selecionarForma(formaPagamento);

    if (elStatus) {
        if (emCarencia) {
            elStatus.textContent = 'Em carência (2 dias)';
            elStatus.className = 'selo selo-aviso';
        } else if (statusPagamento !== 'ativo' || (dados?.assinatura_expira_em && diasRestantes <= 0 && !dados?.assinatura_ativa)) {
            elStatus.textContent = 'Vencida';
            elStatus.className = 'selo selo-erro';
        } else if (diasRestantes <= 5) {
            elStatus.textContent = 'Próxima do vencimento';
            elStatus.className = 'selo selo-aviso';
        } else {
            elStatus.textContent = 'Ativa';
            elStatus.className = 'selo selo-sucesso';
        }
    }

    if (elVencimento) {
        elVencimento.textContent = dataVencimentoFmt || '--/--/----';
    }
    if (elRepeticao) {
        elRepeticao.textContent = dataRepeticaoFmt || '--/--/----';
    }

    const startupsUsadas = uso.startups_cadastradas ?? 0;
    const startupsLimite = plano.limite_startups ?? 2;
    const membrosUsados = uso.membros_equipe ?? 1;
    const membrosLimite = plano.limite_membros_equipe ?? plano.limite_membros ?? 1;

    if (elUsoStartups) elUsoStartups.textContent = `${startupsUsadas} / ${startupsLimite}`;
    if (elUsoMembros) elUsoMembros.textContent = `${membrosUsados} / ${membrosLimite}`;
    atualizarBarraProgresso(barraStartups, startupsUsadas, startupsLimite);
    atualizarBarraProgresso(barraMembros, membrosUsados, membrosLimite);

    if (btnRenovar) {
        btnRenovar.dataset.perfilAcesso = perfilAcesso;
        btnRenovar.dataset.formaPagamento = formaPagamento;

        if (!podeRenovar) {
            btnRenovar.disabled = true;
            btnRenovar.innerHTML = '<i class="ph ph-arrows-clockwise" aria-hidden="true"></i><span></span>';
            btnRenovar.lastElementChild.textContent = `Renovar assinatura (${formaPagamentoLabel})`;
            if (elAviso) {
                elAviso.className = 'alerta';
                elAviso.textContent = `A geração do próximo pagamento será liberada 5 dias antes do vencimento (em ${dataLiberacaoFmt}).`;
                elAviso.hidden = false;
            }
        } else {
            btnRenovar.disabled = false;
            const rotuloBotao = cobrancaAberta
                ? `Abrir pagamento pendente (${formaPagamentoLabel})`
                : `Renovar assinatura (${formaPagamentoLabel})`;
            btnRenovar.innerHTML = '<i class="ph ph-arrows-clockwise" aria-hidden="true"></i><span></span>';
            btnRenovar.lastElementChild.textContent = rotuloBotao;
            if (elAviso) {
                if (emCarencia) {
                    elAviso.className = 'alerta alerta-aviso';
                    elAviso.textContent = 'Sua assinatura está no período de carência de 2 dias. Regularize o pagamento ou atualize sua forma de pagamento para evitar a pausa da conta.';
                } else if (cobrancaAberta) {
                    elAviso.className = 'alerta';
                    elAviso.textContent = 'Você possui uma cobrança aberta dentro da validade de 60 minutos. Clique em Renovar para concluir o pagamento (+30 dias acumulativos).';
                } else {
                    elAviso.className = 'alerta alerta-sucesso';
                    elAviso.textContent = 'Renovação liberada! Ao confirmar o pagamento, serão somados +30 dias ao seu ciclo atual sem perda dos dias restantes.';
                }
                elAviso.hidden = false;
            }
        }
    }
}

async function carregarAssinatura() {
    ocultarFeedback();
    try {
        const dados = await requisicaoApi('/assinatura/atual', { method: 'GET' });
        preencherDadosAssinatura(dados);
    } catch (erro) {
        // Preenche estado padrão legível mesmo em ambiente offline e exibe aviso
        preencherDadosAssinatura({
            plano: { nome: 'Plano Standard', preco: 49.90, limite_startups: 2, limite_membros_equipe: 1 },
            uso_atual: { startups_cadastradas: 1, membros_equipe: 1 },
            forma_pagamento: 'PIX',
            status_pagamento: 'ativo',
            dias_restantes: 24,
            pode_renovar: false,
            data_vencimento_formatada: '22/12/2026',
            data_liberacao_renovacao_formatada: '17/12/2026'
        });
        if (erro.status && erro.status !== 404) {
            exibirFeedback(erro.message || 'Não foi possível carregar os dados da assinatura.', 'erro');
        }
    }
}

document.getElementById('cancelarDowngrade')?.addEventListener('click', async (evento) => {
    const botao = evento.currentTarget;
    botao.disabled = true;
    ocultarFeedback();
    try {
        await requisicaoApi('/assinatura/downgrade-agendado', { method: 'DELETE' });
        exibirFeedback('Downgrade agendado cancelado com sucesso!', 'sucesso');
        await carregarAssinatura();
    } catch (erro) {
        exibirFeedback(erro.message || 'Não foi possível cancelar o downgrade agendado.', 'erro');
    } finally {
        botao.disabled = false;
    }
});

btnConfirmarTroca?.addEventListener('click', async () => {
    if (btnConfirmarTroca.disabled) return;
    ocultarFeedback();

    btnConfirmarTroca.disabled = true;
    btnConfirmarTroca.setAttribute('aria-busy', 'true');

    try {
        const resposta = await requisicaoApi('/assinatura/atualizar-forma-pagamento', {
            method: 'POST',
            body: JSON.stringify({
                forma_pagamento: formaEscolhida
            })
        });

        exibirFeedback(resposta?.message || 'Forma de pagamento atualizada com sucesso!', 'sucesso');
        await carregarAssinatura();

        if (resposta?.url_checkout) {
            const novaJanela = window.open(resposta.url_checkout, '_blank');
            if (!novaJanela) {
                window.location.href = resposta.url_checkout;
            }
        }
    } catch (erro) {
        exibirFeedback(erro.message || 'Não foi possível atualizar a forma de pagamento.', 'erro');
    } finally {
        btnConfirmarTroca.disabled = false;
        btnConfirmarTroca.removeAttribute('aria-busy');
    }
});

btnRenovar?.addEventListener('click', async () => {
    if (btnRenovar.disabled) return;
    ocultarFeedback();

    const usuarioAtual = obterUsuarioLogado();
    const perfilAcesso = btnRenovar.dataset.perfilAcesso || usuarioAtual?.perfil_acesso || 'consultor_admin';
    const formaAtual = btnRenovar.dataset.formaPagamento || formaEscolhida || 'PIX';

    if (perfilAcesso === 'consultor_padrao') {
        exibirFeedback('Apenas o titular da conta pode gerar uma cobrança de renovação da assinatura.', 'erro');
        return;
    }

    btnRenovar.disabled = true;
    btnRenovar.setAttribute('aria-busy', 'true');

    try {
        const resposta = await requisicaoApi('/assinatura/renovar', {
            method: 'POST',
            body: JSON.stringify({ forma_pagamento: formaAtual })
        });

        const urlCheckout = resposta?.url_checkout;
        if (urlCheckout) {
            exibirFeedback(resposta?.message || 'Cobrança pronta! Redirecionando para o pagamento…', 'sucesso');
            const novaJanela = window.open(urlCheckout, '_blank');
            if (!novaJanela) {
                window.location.href = urlCheckout;
            }
        } else {
            throw new Error('Não foi possível obter o link de pagamento.');
        }
    } catch (erro) {
        exibirFeedback(erro.message || 'Erro ao gerar cobrança de renovação.', 'erro');
    } finally {
        btnRenovar.disabled = false;
        btnRenovar.removeAttribute('aria-busy');
    }
});

carregarAssinatura();
