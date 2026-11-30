<?php

namespace Tests\Feature;

use App\Models\Agencia;
use App\Models\Plano;
use App\Models\User;
use App\Services\AbacatePayService;
use Database\Seeders\PlanoSeeder;
use Exception;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class AbacatePayTimeoutTest extends TestCase
{
    use RefreshDatabase;

    private Plano $plano;
    private Agencia $agencia;
    private User $usuario;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PlanoSeeder::class);

        $this->plano = Plano::firstOrFail();

        $this->agencia = Agencia::create([
            'nome' => 'Consultoria Timeout Teste',
            'plano_id' => $this->plano->id,
            'forma_pagamento' => 'PIX',
            'status_pagamento' => 'ativo',
            'assinatura_expira_em' => now()->addDays(2),
        ]);

        $this->usuario = User::create([
            'name' => 'Titular Timeout',
            'email' => 'titular@timeout.com.br',
            'password' => Hash::make('SenhaForte@2026'),
            'agencia_id' => $this->agencia->id,
            'perfil_acesso' => 'consultor_admin',
        ]);

        $this->agencia->update(['owner_id' => $this->usuario->id]);

        config([
            'services.abacatepay.api_key' => 'teste_api_key',
            'services.abacatepay.webhook_secret' => 'teste_secret',
            'services.abacatepay.timeout' => 10,
            'services.abacatepay.connect_timeout' => 5,
        ]);
    }

    public function test_gerar_cobranca_com_timeout_lanca_excecao_amigavel_e_registra_warning(): void
    {
        Log::spy();

        Http::fake(function () {
            throw new ConnectionException('cURL error 28: Connection timed out after 5000 milliseconds');
        });

        $servico = new AbacatePayService();

        try {
            $servico->gerarCobranca($this->agencia, $this->usuario, $this->plano, 'PIX');
            $this->fail('Deveria ter lançado uma Exception.');
        } catch (Exception $e) {
            $this->assertSame(
                'O serviço de pagamento está demorando para responder. Tente novamente em instantes.',
                $e->getMessage()
            );
        }

        Log::shouldHaveReceived('warning')
            ->once()
            ->withArgs(function ($mensagem, $contexto) {
                return str_contains($mensagem, 'Tempo esgotado ou falha de conexão')
                    && isset($contexto['erro'])
                    && !isset($contexto['api_key'])
                    && !isset($contexto['email']);
            });
    }

    public function test_cliente_http_montado_com_timeouts_da_config(): void
    {
        config([
            'services.abacatepay.timeout' => 15,
            'services.abacatepay.connect_timeout' => 8,
        ]);

        $capturedOptions = null;
        Http::fake(function ($request, $options) use (&$capturedOptions) {
            $capturedOptions = $options;

            return Http::response([
                'data' => [
                    'id' => 'bill_teste_timeout',
                    'url' => 'https://abacatepay.com/pay/bill_teste_timeout',
                ],
            ], 200);
        });

        $servico = new AbacatePayService();
        $retorno = $servico->gerarCobranca($this->agencia, $this->usuario, $this->plano, 'PIX');

        $this->assertNotNull($capturedOptions);
        $this->assertSame(15, $capturedOptions['timeout']);
        $this->assertSame(8, $capturedOptions['connect_timeout']);
        $this->assertSame('bill_teste_timeout', $retorno['id_transacao']);
    }

    public function test_consultar_status_cobranca_com_timeout_retorna_null_e_registra_warning(): void
    {
        Log::spy();

        Http::fake(function () {
            throw new ConnectionException('cURL error 28: Operation timed out');
        });

        $servico = new AbacatePayService();
        $status = $servico->consultarStatusCobranca('bill_teste_status');

        $this->assertNull($status);

        Log::shouldHaveReceived('warning')
            ->once()
            ->withArgs(function ($mensagem, $contexto) {
                return str_contains($mensagem, 'Tempo esgotado ou falha de conexão')
                    && $contexto['id_transacao'] === 'bill_teste_status'
                    && !isset($contexto['api_key']);
            });
    }

    public function test_endpoint_renovacao_responde_com_erro_tratado_quando_abacatepay_timeout(): void
    {
        Http::fake(function () {
            throw new ConnectionException('cURL error 28: Operation timed out after 10000 milliseconds');
        });

        $resposta = $this->actingAs($this->usuario, 'sanctum')
            ->postJson('/api/assinatura/renovar');

        $resposta->assertStatus(500)
            ->assertJson([
                'message' => 'Erro ao gerar cobrança de renovação: O serviço de pagamento está demorando para responder. Tente novamente em instantes.',
            ]);

        $this->assertStringNotContainsString('cURL error 28', $resposta->json('message'));
    }

    public function test_endpoint_troca_plano_responde_com_erro_tratado_quando_abacatepay_timeout(): void
    {
        $outroPlano = Plano::where('id', '!=', $this->plano->id)->firstOrFail();

        Http::fake(function () {
            throw new ConnectionException('cURL error 28: Connection timed out');
        });

        $resposta = $this->actingAs($this->usuario, 'sanctum')
            ->postJson('/api/assinatura/trocar-plano', [
                'plano_id' => $outroPlano->id,
                'forma_pagamento' => 'PIX',
            ]);

        $resposta->assertStatus(500)
            ->assertJson([
                'message' => 'Erro ao processar troca de plano: O serviço de pagamento está demorando para responder. Tente novamente em instantes.',
            ]);

        $this->assertStringNotContainsString('cURL error 28', $resposta->json('message'));
    }

    public function test_endpoint_registro_responde_com_erro_tratado_quando_abacatepay_timeout(): void
    {
        $email = 'novocadastro@timeout.com.br';
        $tokenVerificacao = $this->confirmarEmailCadastro($email);
        $termos = $this->aceiteCadastro();

        Http::fake(function () {
            throw new ConnectionException('cURL error 28: Connection timed out');
        });

        $payload = array_merge([
            'name' => 'Novo Usuário',
            'email' => $email,
            'password' => 'SenhaSegura@2026',
            'password_confirmation' => 'SenhaSegura@2026',
            'plano_id' => $this->plano->id,
            'nome_agencia' => 'Nova Agência Teste',
            'forma_pagamento' => 'PIX',
            'verification_token' => $tokenVerificacao,
        ], $termos);

        $resposta = $this->postJson('/api/auth/registro', $payload);

        $resposta->assertStatus(500)
            ->assertJson([
                'message' => 'Erro ao processar cadastro e geração de cobrança: O serviço de pagamento está demorando para responder. Tente novamente em instantes.',
            ]);

        $this->assertStringNotContainsString('cURL error 28', $resposta->json('message'));
    }

    public function test_endpoint_selecionar_plano_responde_com_erro_tratado_quando_abacatepay_timeout(): void
    {
        $this->agencia->update(['status_pagamento' => 'pendente']);

        Http::fake(function () {
            throw new ConnectionException('cURL error 28: Connection timed out');
        });

        $resposta = $this->actingAs($this->usuario, 'sanctum')
            ->postJson('/api/planos/selecionar', [
                'plano_id' => $this->plano->id,
            ]);

        $resposta->assertStatus(500)
            ->assertJson([
                'message' => 'Erro ao gerar link de pagamento para o plano selecionado: O serviço de pagamento está demorando para responder. Tente novamente em instantes.',
            ]);

        $this->assertStringNotContainsString('cURL error 28', $resposta->json('message'));
    }

    public function test_endpoint_recuperar_pagamento_responde_com_erro_tratado_quando_abacatepay_timeout(): void
    {
        $this->agencia->update(['status_pagamento' => 'pendente']);

        Http::fake(function () {
            throw new ConnectionException('cURL error 28: Connection timed out');
        });

        $resposta = $this->actingAs($this->usuario, 'sanctum')
            ->getJson('/api/pagamento/recuperar');

        $resposta->assertStatus(500)
            ->assertJson([
                'message' => 'Erro ao gerar cobrança: O serviço de pagamento está demorando para responder. Tente novamente em instantes.',
            ]);

        $this->assertStringNotContainsString('cURL error 28', $resposta->json('message'));
    }
}
