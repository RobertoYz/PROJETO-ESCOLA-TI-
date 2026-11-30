<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\Agencia;
use App\Models\Startup;
use App\Models\Edital;
use App\Models\Minuta;
use App\Models\User;
use App\Models\Plano;
use App\Services\MinutaAiService;
use Illuminate\Foundation\Testing\RefreshDatabase;

class MinutaApiTest extends TestCase
{
    use RefreshDatabase;

    private Agencia $agencia;
    private Startup $startup;
    private Edital $edital;
    private User $usuario;

    protected function setUp(): void
    {
        parent::setUp();

        $plano = Plano::create([
            'nome' => 'Plano Pro',
            'preco' => 297.00
        ]);

        $this->agencia = Agencia::create([
            'nome' => 'Agência de Inovação SC',
            'plano_id' => $plano->id,
            'status_pagamento' => 'ativo'
        ]);

        $this->usuario = User::create([
            'name' => 'Consultor Chefe',
            'email' => 'consultor@agencia.com.br',
            'password' => bcrypt('Senha@12345'),
            'agencia_id' => $this->agencia->id
        ]);

        $this->startup = Startup::create([
            'agencia_id' => $this->agencia->id,
            'cnpj' => '12.345.678/0001-90',
            'razao_social' => 'Startup BioTech Inovacao Ltda',
            'nome_fantasia' => 'BioTech Inovação',
            'nicho_atuacao' => 'Biotecnologia',
            'porte' => 'ME'
        ]);

        $this->edital = Edital::create([
            'title' => 'Programa Centelha SC 2026',
            'fonte' => 'FAPESC',
            'objetivo' => 'Incentivo ao empreendedorismo inovador.',
            'status' => 'active'
        ]);
    }

    /**
     * RF-29: Teste de geração de minuta com IA e auditoria de versão inicial.
     */
    public function test_gerar_minuta_sucesso(): void
    {
        $this->mock(MinutaAiService::class, function ($mock) {
            $mock->shouldReceive('gerarMinuta')->once()->andReturn([
                'modelo_usado' => 'Google Gemini (gemini-2.5-flash)',
                'titulo_projeto' => 'BioTech Inovação - Plataforma de Biossensores',
                'conteudo_formatado' => '## 1. Objeto e Objetivos\nDesenvolvimento de biossensores.',
                'secoes' => [
                    'objeto_objetivos' => 'Desenvolver biossensores rápidos.',
                    'justificativa_problema' => 'Dificuldade de diagnóstico rápido.'
                ]
            ]);
        });

        $payload = [
            'startup_id' => $this->startup->id,
            'edital_id' => $this->edital->id,
            'ideia_projeto' => 'Desenvolver uma nova plataforma de biossensores de alta precisão.'
        ];

        $response = $this->actingAs($this->usuario, 'sanctum')
            ->postJson('/api/minutas/gerar', $payload);

        $response->assertJsonPath('consumo.usadas', 1)->assertStatus(201)
            ->assertJson([
                'sucesso' => true,
                'message' => 'Minuta gerada com sucesso pela Inteligência Artificial.'
            ])
            ->assertJsonStructure([
                'sucesso',
                'message',
                'dados' => [
                    'id',
                    'versao',
                    'titulo_projeto',
                    'conteudo_gerado',
                    'status',
                    'modelo_ia_usado'
                ]
            ]);

        $this->assertDatabaseHas('minutas', [
            'startup_id' => $this->startup->id,
            'edital_id' => $this->edital->id,
            'versao' => 1,
            'titulo_projeto' => 'BioTech Inovação - Plataforma de Biossensores',
            'status' => 'concluido'
        ]);
    }

    /**
     * RF-33: Teste de listagem e filtragem de minutas.
     */
    public function test_listar_minutas_com_filtro(): void
    {
        Minuta::create([
            'startup_id' => $this->startup->id,
            'edital_id' => $this->edital->id,
            'user_id' => $this->usuario->id,
            'versao' => 1,
            'titulo_projeto' => 'Minuta 1',
            'conteudo_gerado' => 'Texto da minuta 1',
            'status' => 'concluido'
        ]);

        $outroEdital = Edital::create([
            'title' => 'Edital FINEP Tecnova',
            'fonte' => 'FINEP',
            'status' => 'active'
        ]);

        Minuta::create([
            'startup_id' => $this->startup->id,
            'edital_id' => $outroEdital->id,
            'user_id' => $this->usuario->id,
            'versao' => 1,
            'titulo_projeto' => 'Minuta 2 Outro Edital',
            'conteudo_gerado' => 'Texto da minuta 2',
            'status' => 'concluido'
        ]);

        $response = $this->actingAs($this->usuario, 'sanctum')->getJson("/api/minutas?edital_id={$this->edital->id}");

        $response->assertStatus(200)
            ->assertJson([
                'sucesso' => true
            ]);

        $dados = $response->json('dados.data');
        $this->assertCount(1, $dados);
        $this->assertEquals('Minuta 1', $dados[0]['titulo_projeto']);
    }

    /**
     * RF-30 & RF-34: Atualização cria nova versão filha (imutabilidade histórica).
     */
    public function test_atualizar_minuta_cria_versao_filha_auditavel(): void
    {
        $minutaV1 = Minuta::create([
            'startup_id' => $this->startup->id,
            'edital_id' => $this->edital->id,
            'user_id' => $this->usuario->id,
            'versao' => 1,
            'titulo_projeto' => 'Projeto Original V1',
            'ideia_projeto' => 'Ideia inicial da startup.',
            'conteudo_gerado' => 'Texto original V1',
            'status' => 'concluido'
        ]);

        $payload = [
            'titulo_projeto' => 'Projeto Atualizado V2',
            'conteudo_gerado' => 'Texto com revisões e correções feitas pelo consultor humano.',
            'secoes_estruturadas' => [
                'objeto_objetivos' => 'Objetivo refinado.'
            ]
        ];

        $response = $this->actingAs($this->usuario, 'sanctum')
            ->putJson("/api/minutas/{$minutaV1->id}", $payload);

        $response->assertStatus(200)
            ->assertJson([
                'sucesso' => true,
                'message' => 'Proposta atualizada com sucesso para a versão v2.'
            ]);

        // A versão original 1 permanece intacta no banco
        $this->assertDatabaseHas('minutas', [
            'id' => $minutaV1->id,
            'versao' => 1,
            'titulo_projeto' => 'Projeto Original V1'
        ]);

        // Uma nova versão 2 é criada apontando para parent_minuta_id
        $this->assertDatabaseHas('minutas', [
            'parent_minuta_id' => $minutaV1->id,
            'versao' => 2,
            'titulo_projeto' => 'Projeto Atualizado V2',
            'status' => 'revisado'
        ]);
    }

    /**
     * RF-32: Teste de exportação da proposta em formato .docx.
     */
    public function test_exportar_minuta_docx_gera_download(): void
    {
        $minuta = Minuta::create([
            'startup_id' => $this->startup->id,
            'edital_id' => $this->edital->id,
            'user_id' => $this->usuario->id,
            'versao' => 1,
            'titulo_projeto' => 'Proposta Docx Export',
            'ideia_projeto' => 'Ideia para exportação docx.',
            'conteudo_gerado' => 'Texto completo do projeto de fomento.',
            'secoes_estruturadas' => [
                'objeto_objetivos' => 'Objetivo de teste exportação.',
                'metodologia_plano_trabalho' => 'Metodologia ágil e entregáveis.'
            ],
            'status' => 'concluido'
        ]);

        $response = $this->actingAs($this->usuario, 'sanctum')->get("/api/minutas/{$minuta->id}/exportar-docx");

        $response->assertStatus(200);
        $this->assertTrue(
            str_contains($response->headers->get('content-type'), 'vnd.openxmlformats-officedocument.wordprocessingml.document') ||
            str_contains($response->headers->get('content-type'), 'octet-stream')
        );
    }

    /**
     * EDTAN-250: Teste de consulta do consumo de minutas do plano.
     */
    public function test_consulta_consumo_minutas_retorna_cota_do_plano(): void
    {
        $plano = $this->agencia->plano;
        $plano->update(['limite_minutas_ia' => 10]);

        $response = $this->actingAs($this->usuario, 'sanctum')
            ->getJson("/api/minutas/consumo?startup_id={$this->startup->id}");

        $response->assertStatus(200)
            ->assertJsonPath('sucesso', true)
            ->assertJsonPath('dados.limite', 10)
            ->assertJsonPath('dados.usadas', 0)
            ->assertJsonPath('dados.disponiveis', 10)
            ->assertJsonPath('dados.atingiu_limite', false);
    }

    /**
     * EDTAN-250: Bloqueio de geração de minutas quando limite do plano é atingido para controle de custos de IA.
     */
    public function test_bloqueio_geracao_minuta_quando_limite_do_plano_atingido(): void
    {
        // Define o limite do plano como 2 minutas
        $plano = $this->agencia->plano;
        $plano->update(['limite_minutas_ia' => 2]);

        // Simula 2 minutas já geradas neste mês
        Minuta::create([
            'startup_id' => $this->startup->id,
            'edital_id' => $this->edital->id,
            'user_id' => $this->usuario->id,
            'versao' => 1,
            'titulo_projeto' => 'Minuta 1',
            'ideia_projeto' => 'Ideia 1',
            'conteudo_gerado' => 'Conteudo 1',
            'status' => 'concluido'
        ]);

        Minuta::create([
            'startup_id' => $this->startup->id,
            'edital_id' => $this->edital->id,
            'user_id' => $this->usuario->id,
            'versao' => 2,
            'titulo_projeto' => 'Minuta 2',
            'ideia_projeto' => 'Ideia 2',
            'conteudo_gerado' => 'Conteudo 2',
            'status' => 'concluido'
        ]);

        // Tenta gerar a 3ª minuta
        $payload = [
            'startup_id' => $this->startup->id,
            'edital_id' => $this->edital->id,
            'ideia_projeto' => 'Tentativa de minuta alem do limite do plano.'
        ];

        // O MinutaAiService NÃO deve ser chamado (evitando custos com IA externa)
        $this->mock(MinutaAiService::class, function ($mock) {
            $mock->shouldNotReceive('gerarMinuta');
        });

        $response = $this->actingAs($this->usuario, 'sanctum')
            ->postJson('/api/minutas/gerar', $payload);

        $response->assertStatus(403)
            ->assertJsonPath('sucesso', false)
            ->assertJsonPath('codigo', 'LIMITE_MINUTAS_ATINGIDO')
            ->assertJsonPath('consumo.atingiu_limite', true)
            ->assertJsonPath('consumo.usadas', 2)
            ->assertJsonPath('consumo.limite', 2);
    }

    public function test_fluxo_de_versoes_preserva_credito_e_reaponta_filhas(): void
    {
        $v1 = Minuta::create(['startup_id' => $this->startup->id, 'edital_id' => $this->edital->id, 'conteudo_gerado' => 'Original']);
        $this->actingAs($this->usuario, 'sanctum');
        $url = '/api/minutas/'.$v1->id;
        $this->deleteJson($url)->assertConflict();
        $v2 = $this->putJson($url, ['conteudo_gerado' => 'Revisão A'])->assertOk()->assertJsonPath('dados.versao', 2)->json('dados.id');
        $this->putJson($url, ['conteudo_gerado' => 'Revisão B'])->assertOk()->assertJsonPath('dados.versao', 3);
        $this->getJson('/api/minutas/consumo')->assertJsonPath('dados.usadas', 1);
        $this->deleteJson($url)->assertNoContent();
        $this->assertSoftDeleted($v1);
        $this->assertNull(Minuta::findOrFail($v2)->parent_minuta_id);
        $this->getJson('/api/minutas/consumo')->assertJsonPath('dados.usadas', 1);
        $this->getJson('/api/assinatura/atual')->assertJsonPath('creditos_minutas.usadas', 1);
    }

    public function test_minutas_exigem_autenticacao(): void
    {
        $this->getJson('/api/minutas/1')->assertUnauthorized();
        $this->postJson('/api/ia/match-editais')->assertUnauthorized();
    }

    public function test_minuta_de_outra_agencia_nao_e_visivel(): void
    {
        $minuta = Minuta::create(['startup_id' => $this->startup->id, 'edital_id' => $this->edital->id, 'conteudo_gerado' => 'Restrito']);
        $outra = Agencia::create(['nome' => 'Outra', 'plano_id' => $this->agencia->plano_id, 'status_pagamento' => 'ativo']);
        $this->usuario->update(['agencia_id' => $outra->id]);
        $this->actingAs($this->usuario->fresh(), 'sanctum');
        $url = '/api/minutas/'.$minuta->id;
        $this->getJson('/api/minutas')->assertJsonCount(0, 'dados.data');
        $this->getJson($url)->assertNotFound();
        $this->putJson($url, ['conteudo_gerado' => 'Alterado'])->assertNotFound();
        $this->deleteJson($url)->assertNotFound();
        $this->getJson($url.'/exportar-docx')->assertNotFound();
        $this->getJson($url.'/exportar-pdf')->assertNotFound();
    }
}
