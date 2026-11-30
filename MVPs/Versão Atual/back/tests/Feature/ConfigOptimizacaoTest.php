<?php

namespace Tests\Feature;

use App\Models\Agencia;
use App\Models\Edital;
use App\Models\Plano;
use App\Models\Startup;
use App\Models\User;
use App\Services\MinutaAiService;
use Database\Seeders\AdminGlobalSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ConfigOptimizacaoTest extends TestCase
{
    use RefreshDatabase;

    public function test_minuta_ai_service_utiliza_chaves_do_config_com_rotatividade(): void
    {
        config(['services.ia.gemini_keys' => 'chave-a,chave-b']);

        Http::fake([
            'https://generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                ['text' => json_encode([
                                    'titulo_projeto' => 'Projeto Teste IA',
                                    'secoes' => ['resumo_executivo' => 'Conteúdo de teste gerado pela IA.']
                                ])]
                            ]
                        ]
                    ]
                ]
            ], 200),
        ]);

        $plano = Plano::create(['nome' => 'Plano Teste', 'preco' => 100.00]);
        $agencia = Agencia::create(['nome' => 'Agencia Teste', 'plano_id' => $plano->id]);
        $startup = Startup::create([
            'agencia_id' => $agencia->id,
            'cnpj' => '11.222.333/0001-44',
            'razao_social' => 'Startup IA Ltda',
            'nome_fantasia' => 'Startup IA',
        ]);
        $edital = Edital::create([
            'title' => 'Edital IA 2026',
            'fonte' => 'FINEP',
            'status' => 'active',
        ]);

        $service = app(MinutaAiService::class);
        $resultado = $service->gerarMinuta($startup, $edital, 'Ideia inovadora de IA');

        $this->assertNotNull($resultado);
        $this->assertEquals('Projeto Teste IA', $resultado['titulo_projeto']);

        Http::assertSent(function ($request) {
            $url = $request->url();
            return str_contains($url, 'key=chave-a') || str_contains($url, 'key=chave-b');
        });
    }

    public function test_admin_global_seeder_utiliza_valores_do_config(): void
    {
        config([
            'admin.email' => 'custom_admin@anjonexus.com.br',
            'admin.password' => 'SenhaDeTeste@123',
        ]);

        Artisan::call('db:seed', ['--class' => AdminGlobalSeeder::class]);

        $admin = User::where('email', 'custom_admin@anjonexus.com.br')->first();

        $this->assertNotNull($admin);
        $this->assertEquals('Administrador Global Nexus', $admin->name);
        $this->assertEquals('admin_global', $admin->perfil_acesso);
        $this->assertTrue(Hash::check('SenhaDeTeste@123', $admin->password));
    }
}
