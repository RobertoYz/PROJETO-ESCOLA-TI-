// Teste de carga do Anjo Nexus com k6 (https://k6.io).
// Simula usuários logados navegando: Radar, Kanban, Minutas, notificações e assinatura.
// Só faz LEITURAS: não cria dados, não gera minuta com IA e não mexe em pagamento.
//
// Uso (com o Docker do projeto rodando), a partir da pasta "MVPs/Versão Atual":
//   docker run --rm -i -e EMAIL=<email> -e SENHA=<senha> grafana/k6 run - < testes-carga/teste-carga.js
//
// Variáveis:
//   EMAIL / SENHA  conta de TESTE com assinatura ativa e pelo menos uma startup (obrigatórias)
//   API            endereço da API (padrão: http://host.docker.internal:8000/api, que é o seu PC visto de dentro do Docker)
//   PERFIL         "leve" (padrão), "medio" ou "pesado"
//
// NUNCA rode contra o site no ar (anjonexus.com.br): é uma hospedagem compartilhada e o teste
// pode derrubar o site ou violar os termos da hospedagem.

import http from 'k6/http';
import { check, sleep, group } from 'k6';

const API = __ENV.API || 'http://host.docker.internal:8000/api';

const PERFIS = {
    // Sobe até 20 usuários simultâneos
    leve: [
        { duration: '30s', target: 10 },
        { duration: '1m', target: 20 },
        { duration: '30s', target: 0 },
    ],
    // Sobe até 100 usuários simultâneos
    medio: [
        { duration: '30s', target: 25 },
        { duration: '1m', target: 50 },
        { duration: '1m', target: 100 },
        { duration: '30s', target: 0 },
    ],
    // Procura o limite: sobe até 300 usuários simultâneos
    pesado: [
        { duration: '1m', target: 100 },
        { duration: '2m', target: 300 },
        { duration: '30s', target: 0 },
    ],
};

export const options = {
    stages: PERFIS[__ENV.PERFIL || 'leve'],
    thresholds: {
        http_req_failed: ['rate<0.01'],     // menos de 1% de erros
        http_req_duration: ['p(95)<800'],   // 95% das respostas em menos de 800 ms
    },
};

// Roda uma vez antes do teste: faz login e escolhe a primeira startup da conta
export function setup() {
    if (!__ENV.EMAIL || !__ENV.SENHA) {
        throw new Error('Informe EMAIL e SENHA de uma conta de teste (-e EMAIL=... -e SENHA=...).');
    }
    const login = http.post(`${API}/auth/login`, JSON.stringify({ email: __ENV.EMAIL, password: __ENV.SENHA }), {
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    });
    const token = login.json('token') || login.json('access_token') || login.json('dados.token');
    if (!token) {
        throw new Error(`Login falhou (HTTP ${login.status}). A conta precisa ter assinatura ativa.`);
    }
    const startups = http.get(`${API}/startups`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } }).json();
    const lista = Array.isArray(startups) ? startups : (startups.data || startups.startups || []);
    if (!lista.length) {
        throw new Error('A conta de teste precisa ter pelo menos uma startup cadastrada.');
    }
    return { token, startupId: lista[0].id };
}

// Cada usuário virtual repete este roteiro, com pausas de "leitura" entre as telas
export default function (dados) {
    const cabecalhos = {
        headers: {
            Authorization: `Bearer ${dados.token}`,
            Accept: 'application/json',
            'X-Startup-Id': String(dados.startupId),
        },
    };
    const ok = (resposta, nome) => check(resposta, { [`${nome}: status 200`]: (r) => r.status === 200 });

    group('Início', () => {
        ok(http.get(`${API}/me`, cabecalhos), 'perfil');
        ok(http.get(`${API}/alertas/contador?startup_id=${dados.startupId}`, cabecalhos), 'contador de alertas');
    });
    sleep(1 + Math.random() * 2);

    group('Radar de Editais', () => {
        ok(http.get(`${API}/editais?page=1&per_page=20&ordenacao=match_desc&startup_id=${dados.startupId}`, cabecalhos), 'lista de editais (página 1)');
    });
    sleep(2 + Math.random() * 3);

    group('Kanban', () => {
        ok(http.get(`${API}/kanban?startup_id=${dados.startupId}`, cabecalhos), 'quadro kanban');
    });
    sleep(1 + Math.random() * 2);

    group('Minutas', () => {
        ok(http.get(`${API}/minutas/consumo`, cabecalhos), 'consumo de minutas');
        ok(http.get(`${API}/minutas?startup_id=${dados.startupId}`, cabecalhos), 'lista de minutas');
    });
    sleep(1 + Math.random() * 2);

    group('Assinatura', () => {
        ok(http.get(`${API}/assinatura/atual`, cabecalhos), 'assinatura atual');
    });
    sleep(1 + Math.random() * 2);
}
