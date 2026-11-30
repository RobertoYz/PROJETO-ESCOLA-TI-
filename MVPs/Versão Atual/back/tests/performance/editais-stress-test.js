import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

/**
 * Teste de Stress e Alta Concorrência (k6) - Simulação de Perfil de Tráfego para Escala de 1M Acessos
 *
 * Distribuição realista de tráfego em produção:
 *   - 70% Clientes com cache de borda / ETag válido (If-None-Match -> HTTP 304 Not Modified)
 *   - 20% Clientes anônimos / novos acessos buscando listagem completa ou por fonte (Redis Cache Hit)
 *   - 10% Consultores autenticados / filtrando compatibilidade de Match por Startup (Cálculo em memória)
 *
 * Como executar (a partir da pasta MVPs\Versão Atual\back):
 *   ..\..\..\bin\k6.exe run tests/performance/editais-stress-test.js
 */

const errorRate = new Rate('errors');
const duration304 = new Trend('duration_304_ms', true);
const duration200Public = new Trend('duration_200_public_ms', true);
const duration200Match = new Trend('duration_200_match_ms', true);

export const options = {
    scenarios: {
        high_throughput_ramp: {
            executor: 'ramping-vus',
            startVUs: 5,
            stages: [
                { duration: '10s', target: 20 },
                { duration: '20s', target: 50 },
                { duration: '15s', target: 80 },
                { duration: '10s', target: 0 },
            ],
            gracefulRampDown: '5s',
        },
    },
    thresholds: {
        http_req_failed: ['rate<0.05'],
        errors: ['rate<0.05'],
        duration_304_ms: ['p(95)<150'],
        duration_200_public_ms: ['p(95)<300'],
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8000';
const FONTES = ['FINEP', 'FAPESC', 'FAPESP', 'FAPEMIG', 'FAPERJ', 'FAPERGS', 'FAPEMAT', 'FAPEG', 'FAPDF'];

export function setup() {
    const res = http.get(`${BASE_URL}/api/editais`, {
        headers: { Accept: 'application/json' },
    });
    const etag = res.headers['ETag'] || res.headers['Etag'] || '';
    return { etag };
}

export default function (data) {
    const rand = Math.random();

    // 70% das requisições: Revalidação ETag / CDN Edge (HTTP 304)
    if (rand < 0.70 && data.etag) {
        const res = http.get(`${BASE_URL}/api/editais`, {
            headers: {
                Accept: 'application/json',
                'If-None-Match': data.etag,
            },
            tags: { traffic_type: 'edge_etag_304' },
        });

        duration304.add(res.timings.duration);
        const ok = check(res, {
            'status is 304 or 200': (r) => r.status === 304 || r.status === 200,
        });
        errorRate.add(!ok);
        return;
    }

    // 20% das requisições: Consulta pública do catálogo (Todos ou filtrado por Fonte no Redis)
    if (rand < 0.90) {
        const useFilter = Math.random() < 0.5;
        const fonte = FONTES[Math.floor(Math.random() * FONTES.length)];
        const url = useFilter ? `${BASE_URL}/api/editais?fonte=${fonte}` : `${BASE_URL}/api/editais`;

        const res = http.get(url, {
            headers: { Accept: 'application/json' },
            tags: { traffic_type: 'redis_public_200' },
        });

        duration200Public.add(res.timings.duration);
        const ok = check(res, {
            'public 200 OK': (r) => r.status === 200,
        });
        errorRate.add(!ok);
        return;
    }

    // 10% das requisições: Cálculo dinâmico de Match para uma Startup específica (sobre catálogo em cache)
    const startupId = (Math.floor(Math.random() * 5) + 1);
    const res = http.get(`${BASE_URL}/api/editais?startup_id=${startupId}`, {
        headers: { Accept: 'application/json' },
        tags: { traffic_type: 'dynamic_startup_match' },
    });

    duration200Match.add(res.timings.duration);
    const ok = check(res, {
        'startup match 200 OK': (r) => r.status === 200,
    });
    errorRate.add(!ok);

    sleep(0.01);
}
