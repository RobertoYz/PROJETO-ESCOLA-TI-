/**
 * Componente Central de Alertas de Prazos Críticos (EDTAN-171 / Módulo 8)
 * Sem emojis: utiliza exclusivamente ícones Phosphor e variáveis de tokens.css.
 */

import { URL_BASE_API } from '../servicos/api.js?v=20261202';
import { notificacaoMobile } from './notificacaoMobile.js?v=20261202';

class CentralPrazosService {
    constructor() {
        this.dadosAlertas = { resumo: {}, alertas: [] };
        this.intervalo = null;
    }

    async carregarAlertas() {
        try {
            const startupAtiva = JSON.parse(localStorage.getItem('startup_ativa') || 'null');
            const headers = { Accept: 'application/json' };
            const token = localStorage.getItem('token_autenticacao');
            if (token) headers.Authorization = `Bearer ${token}`;
            if (startupAtiva && startupAtiva.id) headers['X-Startup-Id'] = startupAtiva.id;

            const res = await fetch(`${URL_BASE_API}/prazos/alertas`, { headers });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            this.dadosAlertas = data;
            this.atualizarBadgeSino();
            return data;
        } catch (e) {
            return { resumo: {}, alertas: [] };
        }
    }

    atualizarBadgeSino() {
        const badge = document.getElementById('badgePrazosCriticos');
        const sino = document.getElementById('btnSinoPrazos');
        if (!badge || !sino) return;

        const resumo = this.dadosAlertas.resumo || {};
        const urgentes = (resumo.criticos_24h || 0) + (resumo.alerta_72h || 0);

        if (urgentes > 0) {
            badge.textContent = String(urgentes);
            badge.style.display = 'inline-flex';
            sino.classList.add('alerta-pulsante');
        } else if (resumo.moderados_7d > 0) {
            badge.textContent = String(resumo.moderados_7d);
            badge.style.display = 'inline-flex';
            sino.classList.remove('alerta-pulsante');
        } else {
            badge.style.display = 'none';
            sino.classList.remove('alerta-pulsante');
        }
    }

    renderizarPainelAlertas() {
        let container = document.getElementById('modalPrazosCriticos');
        if (!container) {
            container = document.createElement('div');
            container.id = 'modalPrazosCriticos';
            container.className = 'modal-global-overlay';
            document.body.appendChild(container);
        }

        const resumo = this.dadosAlertas.resumo || {};
        const itens = this.dadosAlertas.alertas || [];

        container.innerHTML = `
            <div class="modal-global-card" role="dialog" aria-modal="true" aria-labelledby="tituloCentralPrazos">
                <div class="modal-global-header">
                    <div>
                        <h3 class="modal-global-title" id="tituloCentralPrazos">Alertas de Prazos Críticos</h3>
                        <p class="modal-global-subtitle">Acompanhamento de vencimentos do Kanban</p>
                    </div>
                    <button id="btnFecharModalPrazos" type="button" class="btn btn-fantasma btn-icone" aria-label="Fechar">
                        <i class="ph ph-x" aria-hidden="true"></i>
                    </button>
                </div>

                <div class="linha-entre">
                    <span class="selo selo-erro">Até 24h: <strong></strong></span>
                    <span class="selo selo-aviso">Até 72h: <strong></strong></span>
                    <span class="selo">Até 7 dias: <strong></strong></span>
                </div>

                <div class="pilha lista-prazos"></div>

                <div class="linha-entre">
                    <button id="btnAtivarNotificacoesMobile" type="button" class="btn btn-sm">
                        <i class="ph ph-device-mobile" aria-hidden="true"></i>
                        <span>Notificações no celular</span>
                    </button>
                    <button id="btnAtualizarPrazos" type="button" class="btn btn-primario btn-sm">Atualizar</button>
                </div>
            </div>
        `;

        const contadores = container.querySelectorAll('.linha-entre > .selo strong');
        ['criticos_24h', 'alerta_72h', 'moderados_7d'].forEach((chave, i) => {
            contadores[i].textContent = resumo[chave] || 0;
        });
        const lista = container.querySelector('.lista-prazos');
        if (!itens.length) {
            lista.innerHTML = `
                <div class="estado">
                    <div class="estado-icone"><i class="ph ph-check-circle" aria-hidden="true"></i></div>
                    <p class="estado-titulo">Nenhum prazo crítico pendente</p>
                    <p class="estado-texto">Todas as oportunidades ativas estão com prazos confortáveis.</p>
                </div>
            `;
        }
        for (const item of itens) {
            const crit = item.criticidade || {};
            let classeSelo = 'selo-primario';
            let icone = 'ph-calendar-blank';

            if (crit.status === 'critico_24h') {
                classeSelo = 'selo-erro';
                icone = 'ph-warning-circle';
            } else if (crit.status === 'alerta_72h' || crit.status === 'moderado_7dias') {
                classeSelo = 'selo-aviso';
                icone = 'ph-clock-countdown';
            }
            const card = document.createElement('div');
            card.className = 'cartao pilha-sm';
            card.innerHTML = `
                        <div class="linha-entre">
                            <span class="selo">
                                <i class="ph" aria-hidden="true"></i>
                                <span></span>
                            </span>
                            <span class="selo"></span>
                        </div>
                        <strong class="cartao-titulo"></strong>
                        <div class="linha-entre texto-discreto">
                            <span><i class="ph ph-buildings" aria-hidden="true"></i> </span>
                            <span>Encerramento: <strong></strong></span>
                        </div>
                        <div class="linha" style="justify-content: flex-end;">
                            <a class="btn btn-primario btn-sm" href="kanban.html?card_id=">
                                <span>Ver no Kanban</span>
                                <i class="ph ph-arrow-right" aria-hidden="true"></i>
                            </a>
                        </div>
                    `;
            const selos = card.querySelectorAll('.selo');
            selos[0].classList.add(classeSelo);
            selos[0].querySelector('i').classList.add(icone);
            selos[0].querySelector('span').textContent = crit.rotulo || 'Atenção ao prazo';
            selos[1].textContent = item.coluna_nome || '';
            card.querySelector('.cartao-titulo').textContent = item.card_titulo || '';
            card.querySelector('.texto-discreto span').append(item.startup_name || 'Startup');
            card.querySelector('.texto-discreto strong').textContent = crit.data_formatada || '--';
            card.querySelector('a').href = 'kanban.html?card_id=' + encodeURIComponent(item.card_id);
            lista.append(card);
        }

        document.getElementById('btnAtivarNotificacoesMobile')?.addEventListener('click', async () => {
            await notificacaoMobile.solicitarPermissao();
        });

        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            notificacaoMobile.atualizarStatusVisual(true);
        }

        document.getElementById('btnFecharModalPrazos')?.addEventListener('click', () => {
            container.classList.remove('active');
        });

        document.getElementById('btnAtualizarPrazos')?.addEventListener('click', async () => {
            const btn = document.getElementById('btnAtualizarPrazos');
            if (btn) btn.textContent = 'Atualizando…';
            await this.carregarAlertas();
            this.renderizarPainelAlertas();
            container.classList.add('active');
        });

        container.addEventListener('click', (e) => {
            if (e.target === container) container.classList.remove('active');
        });
    }

    abrirModal() {
        this.renderizarPainelAlertas();
        const container = document.getElementById('modalPrazosCriticos');
        container?.classList.add('active');
    }

    iniciar() {
        this.carregarAlertas();
        notificacaoMobile.inicializar();
        if (this.intervalo) clearInterval(this.intervalo);
        this.intervalo = setInterval(() => this.carregarAlertas(), 120000);
    }
}

export const centralPrazos = new CentralPrazosService();
