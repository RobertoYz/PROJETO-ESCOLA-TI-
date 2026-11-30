<?php

namespace Tests\Feature;

use App\Models\Agencia;
use App\Models\Edital;
use App\Models\Minuta;
use App\Models\Plano;
use App\Models\Startup;
use App\Models\User;
use App\Services\MinutaAiService;
use Database\Seeders\PlanoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CotasMinutasPlanoTest extends TestCase
{
    use RefreshDatabase;

    public function test_plano_seeder_define_cotas_corretas_5_25_70(): void
    {
        $this->seed(PlanoSeeder::class);

        $standard = Plano::findOrFail(1);
        $pro = Plano::findOrFail(2);
        $enterprise = Plano::findOrFail(3);

        $this->assertSame('Standard', $standard->nome);
        $this->assertSame(5, $standard->limite_minutas_ia);

        $this->assertSame('Pro', $pro->nome);
        $this->assertSame(25, $pro->limite_minutas_ia);

        $this->assertSame('Enterprise', $enterprise->nome);
        $this->assertSame(70, $enterprise->limite_minutas_ia);
    }

    public function test_plano_standard_bloqueia_sexta_minuta_com_limite_minutas_atingido(): void
    {
        $this->seed(PlanoSeeder::class);

        $agencia = Agencia::create([
            'nome' => 'Consultoria Teste Cotas',
            'plano_id' => 1, // Standard: 5 minutas IA
            'forma_pagamento' => 'PIX',
            'status_pagamento' => 'ativo',
            'assinatura_expira_em' => now()->addDays(20),
        ]);

        $usuario = User::create([
            'name' => 'Consultor Cotas',
            'email' => 'cotas@anjo.com.br',
            'password' => Hash::make('Senha@123456'),
            'agencia_id' => $agencia->id,
            'perfil_acesso' => 'consultor_admin',
        ]);
        $agencia->update(['owner_id' => $usuario->id]);

        $startup = Startup::create([
            'agencia_id' => $agencia->id,
            'razao_social' => 'Startup Teste Cotas Ltda',
            'nome_fantasia' => 'Startup Cotas',
            'cnpj' => '12345678000199',
        ]);

        $edital = Edital::create([
            'title' => 'Edital Teste Inovação',
            'fonte' => 'FINEP',
            'numero' => '01/2026',
            'status' => 'active',
            'deadline' => now()->addDays(30),
        ]);

        // Simula 5 minutas já geradas no mês vigente (limite do Standard atingido)
        for ($i = 1; $i <= 5; $i++) {
            Minuta::create([
                'startup_id' => $startup->id,
                'edital_id' => $edital->id,
                'user_id' => $usuario->id,
                'versao' => $i,
                'titulo_projeto' => "Projeto {$i}",
                'ideia_projeto' => "Ideia {$i}",
                'conteudo_gerado' => "Conteúdo Minuta {$i}",
                'status' => 'concluido',
                'created_at' => now(),
            ]);
        }

        // Garante que a IA real NUNCA seja acionada
        $this->mock(MinutaAiService::class, function ($mock) {
            $mock->shouldNotReceive('gerarMinuta');
        });

        // Tenta gerar a 6ª minuta
        $response = $this->actingAs($usuario, 'sanctum')
            ->postJson('/api/minutas/gerar', [
                'startup_id' => $startup->id,
                'edital_id' => $edital->id,
                'ideia_projeto' => 'Tentativa de 6ª minuta além da cota do Standard.',
            ]);

        $response->assertStatus(403)
            ->assertJsonPath('sucesso', false)
            ->assertJsonPath('codigo', 'LIMITE_MINUTAS_ATINGIDO')
            ->assertJsonPath('consumo.limite', 5)
            ->assertJsonPath('consumo.usadas', 5)
            ->assertJsonPath('consumo.disponiveis', 0)
            ->assertJsonPath('consumo.atingiu_limite', true);
    }
}
