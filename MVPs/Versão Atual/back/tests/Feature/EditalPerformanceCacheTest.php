<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\Edital;
use App\Models\Startup;
use App\Models\Agencia;
use App\Models\Plano;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

class EditalPerformanceCacheTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Edital::create([
            'external_id' => 'perf_finep_1',
            'title' => 'Edital FINEP Subvenção Econômica IA e Big Data 2026',
            'fonte' => 'FINEP',
            'regiao' => 'Nacional',
            'status' => 'active',
            'max_budget' => 5000000.00,
            'deadline' => '2027-06-30 23:59:00',
            'publico' => 'Startup / Empresa',
            'conteudo_completo' => str_repeat('Texto pesado de PDF com 100 paginas sobre inovacao tecnologica. ', 80),
        ]);

        Edital::create([
            'external_id' => 'perf_fapesc_2',
            'title' => 'Edital FAPESC Centelha Santa Catarina',
            'fonte' => 'FAPESC',
            'regiao' => 'Santa Catarina (SC)',
            'status' => 'active',
            'max_budget' => 120000.00,
            'deadline' => '2027-05-15 18:00:00',
            'objetivo' => 'Fomentar startups em fase inicial em SC.',
            'publico' => 'Startup',
        ]);
    }

    /**
     * Garante que ao salvar um edital sem objetivo mas com conteudo_completo,
     * o resumo de 1500 caracteres é pré-computado na coluna objetivo.
     */
    public function test_edital_pre_computa_objetivo_a_partir_do_conteudo_completo_no_save(): void
    {
        $edital = Edital::where('external_id', 'perf_finep_1')->firstOrFail();

        $this->assertNotEmpty($edital->objetivo);
        $this->assertLessThanOrEqual(1503, mb_strlen($edital->objetivo));
        $this->assertStringEndsWith('...', $edital->objetivo);
    }

    /**
     * Garante que a rota pública retorna headers de cache (ETag, Cache-Control, X-Cache-Hit)
     * e responde HTTP 304 Not Modified quando If-None-Match coincide.
     */
    public function test_rota_publica_retorna_etag_e_responde_304_not_modified(): void
    {
        $res1 = $this->getJson('/api/editais');
        $res1->assertStatus(200);
        $res1->assertHeader('X-Cache-Hit', 'REDIS-PUBLIC');

        $etag = $res1->headers->get('ETag');
        $this->assertNotEmpty($etag);

        // Segunda requisição enviando If-None-Match deve retornar 304 sem tocar no banco
        DB::enableQueryLog();
        DB::flushQueryLog();

        $res304 = $this->withHeaders(['If-None-Match' => $etag])->getJson('/api/editais');
        $res304->assertStatus(304);
        $res304->assertHeader('X-Cache-Hit', 'ETAG-304');
        $this->assertCount(0, DB::getQueryLog(), 'Requisição 304 com ETag válido deve executar ZERO queries no banco.');
    }

    /**
     * Garante que chamadas subsequentes à rota /api/editais servem direto do cache com 0 queries SQL.
     */
    public function test_segunda_chamada_publica_executa_zero_queries_no_mysql(): void
    {
        // 1ª chamada aquece o cache
        $this->getJson('/api/editais')->assertStatus(200);

        // 2ª chamada deve vir 100% da memória (0 queries no banco)
        DB::enableQueryLog();
        DB::flushQueryLog();

        $res2 = $this->getJson('/api/editais');
        $res2->assertStatus(200);
        $this->assertCount(2, $res2->json());
        $this->assertCount(0, DB::getQueryLog(), 'Catálogo em cache deve executar ZERO queries SQL na tabela editals.');
    }

    /**
     * Garante que criar ou atualizar um edital invalida automaticamente o cache e rotaciona o ETag.
     */
    public function test_atualizar_edital_invalida_cache_e_rotaciona_etag_automaticamente(): void
    {
        $res1 = $this->getJson('/api/editais');
        $etagAntes = $res1->headers->get('ETag');
        $this->assertCount(2, $res1->json());

        // Cria novo edital -> dispara booted() saved -> bumpCatalogCacheVersion()
        Edital::create([
            'external_id' => 'perf_fapesp_3',
            'title' => 'Edital PIPE FAPESP Fase 1',
            'fonte' => 'FAPESP',
            'status' => 'active',
        ]);

        $res2 = $this->getJson('/api/editais');
        $res2->assertStatus(200);
        $etagDepois = $res2->headers->get('ETag');

        $this->assertNotEquals($etagAntes, $etagDepois, 'O ETag deve mudar imediatamente após criar/atualizar um edital.');
        $this->assertCount(3, $res2->json());
    }

    /**
     * Garante que o cálculo de Match otimizado por startup funciona usando o catálogo em cache.
     */
    public function test_calculo_de_match_por_startup_usa_catalogo_cacheado_sem_consultar_editals(): void
    {
        $plano = Plano::create(['nome' => 'Pro', 'preco' => 199]);
        $agencia = Agencia::create(['nome' => 'Agência Match', 'plano_id' => $plano->id, 'status_pagamento' => 'ativo']);
        $user = User::create([
            'name' => 'Consultor Match',
            'email' => 'match@anjo.com.br',
            'password' => bcrypt('Senha@123'),
            'agencia_id' => $agencia->id,
        ]);
        $startup = Startup::create([
            'agencia_id' => $agencia->id,
            'cnpj' => '12.345.678/0001-99',
            'razao_social' => 'IA Big Data Soluções Ltda',
            'nome_fantasia' => 'DataIA SC',
            'nicho_atuacao' => 'Inteligência Artificial e Big Data',
            'pitch' => 'Plataforma de IA e Big Data para inovação',
            'porte' => 'Startup',
            'estado' => 'SC',
        ]);

        // Aquece o catálogo base
        $this->getJson('/api/editais')->assertStatus(200);

        DB::enableQueryLog();
        DB::flushQueryLog();

        $res = $this->actingAs($user, 'sanctum')
            ->getJson("/api/editais?startup_id={$startup->id}");

        $res->assertStatus(200);
        $res->assertHeader('X-Cache-Hit', 'REDIS-CATALOG');

        $dados = collect($res->json());
        $editalFinep = $dados->firstWhere('org', 'FINEP');
        $this->assertNotNull($editalFinep);
        $this->assertGreaterThanOrEqual(75, $editalFinep['match']);

        // Verifica que nenhuma query bateu na tabela `editals`
        $queriesEditals = collect(DB::getQueryLog())->filter(fn ($q) => str_contains($q['query'], 'editals'));
        $this->assertCount(0, $queriesEditals, 'A tabela editals não deve ser consultada quando o catálogo está em cache.');
    }
}
