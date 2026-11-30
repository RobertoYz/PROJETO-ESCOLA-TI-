import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';

/**
 * Teste de Baseline e Revalidação de Cache (k6) - Rota GET /api/editais
 *
 * Como executar (a partir da pasta MVPs\Versão Atual\back):
 *   ..\..\..\bin\k6.exe run tests/performance/editais-smoke-baseline.js
 *   ..\..\..\bin\k6.exe run -e BASE_URL=http://localhost:8000 tests/performance/editais-smoke-baseline.js
 */

const latencyFullJson = new Trend('latency_full_json_ms', true);
const latencyEtag304 = new Trend('latency_etag_304_ms', true);
const latencyFiltered = new Trend('latency_filtered_fonte_ms', true);
const cacheHitRate = new Rate('cache_hit_rate');
const totalRequests = new Counter('total_editais_requests');

export const options = {
    scenarios: {
        baseline_concurrent: {
            executor: 'constant-vus',
            vus: __ENV.VUS ? parseInt(__ENV.VUS, 10) : 20,
            duration: __ENV.DURATION || '15s',
        },
    },
    thresholds: {
        http_req_failed: ['rate<0.01'],
        http_req_duration: ['p(95)<250', 'p(99)<500'],
        latency_etag_304_ms: ['p(95)<100'],
        cache_hit_rate: ['rate>0.95'],
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8000';
const FONTES = ['FINEP', 'FAPESC', 'FAPESP', 'FAPEMIG', 'FAPEG', 'FAPDF'];
let cachedEtag = null;

export function setup() {
    // Pré-aquece o catálogo base e os filtros de fontes no cache antes da rampa de VUs concorrentes
    const res = http.get(`${BASE_URL}/api/editais`, { headers: { Accept: 'application/json' } });
    for (const f of FONTES) {
        http.get(`${BASE_URL}/api/editais?fonte=${f}`, { headers: { Accept: 'application/json' } });
    }
    return {
        etag: res.headers['ETag'] || res.headers['Etag'] || null,
    };
}

export default function (data) {
    if (!cachedEtag && data && data.etag) {
        cachedEtag = data.etag;
    }
    // 1. Consulta pública completa (aquecida no Redis / Cache em memória)
    const resAll = http.get(`${BASE_URL}/api/editais`, {
        headers: { Accept: 'application/json' },
        tags: { endpoint: 'editais_all' },
    });

    totalRequests.add(1);
    latencyFullJson.add(resAll.timings.duration);

    const isCacheHit = Boolean(resAll.headers['X-Cache-Hit']);
    cacheHitRate.add(isCacheHit);

    check(resAll, {
        'GET /api/editais status 200': (r) => r.status === 200,
        'GET /api/editais retorna array JSON': (r) => r.body && r.body.startsWith('['),
        'GET /api/editais possui header ETag': (r) => Boolean(r.headers['ETag'] || r.headers['Etag']),
        'GET /api/editais possui X-Cache-Hit': (r) => Boolean(r.headers['X-Cache-Hit']),
    });

    const etag = resAll.headers['ETag'] || resAll.headers['Etag'];
    if (etag) {
        cachedEtag = etag;
    }

    // 2. Revalidação ultra-rápida com If-None-Match (ETag -> HTTP 304 Not Modified sem trafegar payload)
    if (cachedEtag) {
        const res304 = http.get(`${BASE_URL}/api/editais`, {
            headers: {
                Accept: 'application/json',
                'If-None-Match': cachedEtag,
            },
            tags: { endpoint: 'editais_etag_304' },
        });

        totalRequests.add(1);
        latencyEtag304.add(res304.timings.duration);
        cacheHitRate.add(res304.status === 304);

        check(res304, {
            'GET /api/editais (If-None-Match) status 304': (r) => r.status === 304,
            'GET /api/editais (304) body vazio (economia de banda)': (r) => !r.body || r.body.length === 0,
        });
    }

    // 3. Consulta filtrada por agência de fomento (índice + cache dedicado por fonte)
    const fonte = FONTES[Math.floor(Math.random() * FONTES.length)];

    const resFonte = http.get(`${BASE_URL}/api/editais?fonte=${fonte}`, {
        headers: { Accept: 'application/json' },
        tags: { endpoint: 'editais_filtered' },
    });

    totalRequests.add(1);
    latencyFiltered.add(resFonte.timings.duration);
    cacheHitRate.add(Boolean(resFonte.headers['X-Cache-Hit']));

    check(resFonte, {
        'GET /api/editais?fonte=* status 200': (r) => r.status === 200,
    });

    sleep(0.05);
}
