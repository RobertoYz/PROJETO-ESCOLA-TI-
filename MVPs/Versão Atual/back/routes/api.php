<?php

use App\Http\Controllers\StartupPortalController;
use App\Http\Controllers\TermoAceiteController;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\WebhookController;
use App\Http\Controllers\PagamentoController;
use App\Http\Controllers\EditalController;
use App\Http\Controllers\KanbanController;
use App\Http\Controllers\MinutaController;
use App\Http\Controllers\CnpjController;
use App\Http\Controllers\PlanoController;
use App\Http\Controllers\AssinaturaController;
use App\Http\Controllers\StartupController;
use App\Http\Controllers\EquipeController;
use App\Http\Controllers\AlertaMatchController;
use App\Http\Controllers\AlertaPrazoController;
use App\Http\Controllers\AdminController;

Route::get('/termos/vigentes', [TermoAceiteController::class, 'vigentes']);
Route::get('/termos/meu-aceite', [TermoAceiteController::class, 'meuAceite'])->middleware('auth:sanctum');

// Rotas de Editais
Route::get('/editais', [EditalController::class, 'index']);

// Listagem pública dos planos disponíveis
Route::get('/planos', [PlanoController::class, 'listarPlanos']);

// Rotas públicas de Ativação de Convite de Equipe (2 Canais: Link + PIN de 6 dígitos - EDTAN-163)
Route::get('/convites/{token}', [EquipeController::class, 'validarConvitePublico']);
Route::post('/convites/aceitar', [EquipeController::class, 'aceitarConvitePublico']);

// Rotas públicas de Autenticação / Registro SaaS
Route::post('/auth/enviar-codigo-verificacao', [AuthController::class, 'enviarCodigoVerificacao'])->middleware('throttle:10,1,envio-cadastro');
Route::post('/auth/verificar-codigo-email', [AuthController::class, 'verificarCodigoEmail'])->middleware('throttle:15,1,confirmacao-cadastro');
Route::post('/auth/verificar-email', [AuthController::class, 'verificarEmail']);
Route::post('/auth/registrar-com-plano', [AuthController::class, 'registrarComPlano']);
Route::post('/auth/registro', [AuthController::class, 'registrarComPlano']);
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:15,1,login');
Route::post('/auth/esqueci-senha', [AuthController::class, 'solicitarRecuperacaoSenha']);
Route::post('/auth/redefinir-senha', [AuthController::class, 'redefinirSenha']);
Route::get('/auth/login', function () {
    return response()->json(['mensagem' => 'Não autenticado. Por favor, faça login.'], 401);
})->name('login');

// Rota do Webhook do AbacatePay
Route::post('/webhook/abacatepay', [WebhookController::class, 'abacatePayWebhook']);

// Gestão de cobrança e pendência de pagamento (suporta token Sanctum ou identificação de conta pendente)
Route::get('/pagamentos/consultar-anterior', [AuthController::class, 'consultarPagamentoAnterior']);
Route::post('/planos/gerar-nova-cobranca', [AuthController::class, 'gerarNovaCobranca']);
Route::delete('/auth/cancelar-cadastro-pendente', [AuthController::class, 'cancelarCadastroPendente']);

// Rotas protegidas (Sanctum) - sem o middleware que bloqueia pagamento pendente
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/portal/acompanhamento', [StartupPortalController::class, 'acompanhamento']);
    Route::post('/auth/logout', [AuthController::class, 'logout'])->name('auth.logout');

    // RF-11: Favoritar e listar editais favoritos
    Route::post('/editais/{id}/favoritar', [EditalController::class, 'toggleFavorito']);
    Route::get('/editais/favoritos', [EditalController::class, 'listarFavoritos']);

    // RF-26 (EDTAN-172): Módulo de Alertas de Match de Editais Compatíveis
    Route::get('/alertas/match', [AlertaMatchController::class, 'index']);
    Route::post('/alertas/verificar', [AlertaMatchController::class, 'verificar']);
    Route::get('/alertas/contador', [AlertaMatchController::class, 'contador']);
    Route::patch('/alertas/{id}/lido', [AlertaMatchController::class, 'marcarLido']);
    Route::post('/alertas/marcar-todos-lidos', [AlertaMatchController::class, 'marcarTodosLidos']);

    // RF-47 (EDTAN-171): Módulo de Alertas de Prazos Críticos de Editais
    Route::get('/alertas/prazos-criticos', [AlertaPrazoController::class, 'index']);
    Route::post('/alertas/prazos-criticos/verificar', [AlertaPrazoController::class, 'verificar']);
    Route::get('/alertas/prazos-criticos/contador', [AlertaPrazoController::class, 'contador']);
    Route::patch('/alertas/prazos-criticos/{id}/lido', [AlertaPrazoController::class, 'marcarLido']);
    Route::post('/alertas/prazos-criticos/marcar-todos-lidos', [AlertaPrazoController::class, 'marcarTodosLidos']);
    Route::post('/alertas/prazos-criticos/{id}/enviar-email', [AlertaPrazoController::class, 'enviarEmail']);

    // Perfil do Consultor (obter e atualizar dados de cadastro: nome, email, senha)
    Route::get('/me', [AuthController::class, 'obterPerfil']);
    Route::get('/auth/perfil', [AuthController::class, 'obterPerfil']);
    Route::put('/auth/perfil', [AuthController::class, 'atualizarPerfil']);

    // EDTAN-163: Gestão de Equipe (Consultores), RBAC Granular e Convites em 2 Canais
    Route::get('/equipe', [EquipeController::class, 'index']);
    Route::post('/equipe', [EquipeController::class, 'store']);
    Route::put('/equipe/{id}/permissoes', [EquipeController::class, 'atualizarPermissoes']);
    Route::patch('/equipe/{id}/status', [EquipeController::class, 'atualizarStatus']);
    Route::post('/equipe/{id}/reenviar-convite', [EquipeController::class, 'reenviarConvite']);
    Route::delete('/equipe/{id}', [EquipeController::class, 'destroy']);

    // EDTAN-158: Cancelamento de Conta com Reautenticação de Senha e Aceite LGPD
    Route::match(['delete', 'post'], '/conta/cancelar', [AuthController::class, 'cancelarConta']);

    // EDTAN-160 / EDTAN-311: Visualização de Plano Atual, Renovação e Atualização de Forma de Pagamento (PIX / CARD)
    Route::get('/assinatura/simular-troca', [AssinaturaController::class, 'simularTroca']);
    Route::post('/assinatura/trocar-plano', [AssinaturaController::class, 'trocarPlano']);
    Route::delete('/assinatura/downgrade-agendado', [AssinaturaController::class, 'cancelarDowngradeAgendado']);
    Route::get('/assinatura/consumo', [\App\Http\Controllers\ArquivoKanbanController::class, 'consumo']);
    Route::get('/startups/{startup}/arquivos', [\App\Http\Controllers\ArquivoKanbanController::class, 'arquivos']);
    Route::get('/kanban/anexos/{id}', [\App\Http\Controllers\ArquivoKanbanController::class, 'baixar']);
    Route::delete('/kanban/anexos/{id}', [\App\Http\Controllers\ArquivoKanbanController::class, 'excluir']);
    Route::get('/assinatura/atual', [AssinaturaController::class, 'atual']);
    Route::post('/assinatura/renovar', [AssinaturaController::class, 'renovar']);
    Route::post('/assinatura/atualizar-forma-pagamento', [AssinaturaController::class, 'atualizarFormaPagamento']);

    // Rotas legadas de plano/pagamento mantidas por compatibilidade
    Route::get('/pagamento/recuperar', [PagamentoController::class, 'recuperarLinkPagamento']);
    Route::post('/planos/selecionar', [PlanoController::class, 'selecionarPlano']);

    // Rotas do painel que exigem pagamento ativo
    Route::middleware('check.pagamento')->group(function () {
        Route::match(['post', 'put', 'patch'], '/startups/{startup}/portal-acesso', [StartupPortalController::class, 'salvar']);
        Route::get('/startups', [StartupController::class, 'index']);
        Route::post('/startups', [StartupController::class, 'store']);
        Route::get('/startups/{id}', [StartupController::class, 'show']);
        Route::put('/startups/{id}', [StartupController::class, 'update']);
        Route::delete('/startups/{id}', [StartupController::class, 'destroy']);
    });
});

// Rotas do Pipeline Kanban
Route::middleware('auth:sanctum')->prefix('kanban')->group(function () {
    Route::get('/', [KanbanController::class, 'index']);
    Route::post('/cards', [KanbanController::class, 'storeCard']);
    Route::patch('/cards/{id}/mover', [KanbanController::class, 'moveCard']);
    Route::post('/cards/{id}/dados-anexos', [KanbanController::class, 'updateCard']);
    Route::delete('/cards/{id}', [KanbanController::class, 'destroyCard']);
});

// Rotas do Módulo de IA e Minutas (RF-29 a RF-34 e RF-47)
Route::prefix('minutas')->group(function () {
    Route::get('/consumo', [MinutaController::class, 'consumo']);
    Route::post('/gerar', [MinutaController::class, 'gerar']);
    Route::get('/', [MinutaController::class, 'index']);
    Route::get('/{id}', [MinutaController::class, 'show']);
    Route::put('/{id}', [MinutaController::class, 'update']);
    Route::get('/{id}/exportar-docx', [MinutaController::class, 'exportarDocx']);
    Route::get('/{id}/exportar-pdf', [MinutaController::class, 'exportarPdf']);
});

// RF-47: Match Inteligente de Editais
Route::post('/ia/match-editais', [MinutaController::class, 'matchEditais']);

// Rotas de Consulta de Dados de CNPJ (EDTAN-134 / UC-10)
Route::prefix('cnpj')->group(function () {
    Route::get('/{cnpj}', [CnpjController::class, 'consultar']);
    Route::post('/consultar', [CnpjController::class, 'consultarPost']);
});

// Módulo Back-end do Painel do Administrador Global (ADM) - EDTAN-302
Route::middleware(['auth:sanctum', 'admin.global'])->prefix('admin')->group(function () {
    Route::get('/dashboard', [AdminController::class, 'dashboard']);

    // Gestão de Consultorias/Empresas (Ligar, Desligar, Ajustar Plano e Excluir)
    Route::get('/agencias', [AdminController::class, 'listarAgencias']);
    Route::get('/agencias/{id}', [AdminController::class, 'obterAgencia']);
    Route::patch('/agencias/{id}/status', [AdminController::class, 'alterarStatusAgencia']);
    Route::post('/agencias/{id}/ajustar-plano', [AdminController::class, 'ajustarPlano']);
    Route::delete('/agencias/{id}', [AdminController::class, 'excluirAgencia']);

    // Monitoramento e Saúde dos Radares de Editais
    Route::get('/radares/status', [AdminController::class, 'statusRadares']);
    Route::get('/radares/{fonte}/detalhes', [AdminController::class, 'obterDetalhesRadar']);
    Route::post('/radares/{fonte}/sincronizar', [AdminController::class, 'sincronizarRadar']);
});

// Rota utilitária de Deploy para hospedagem compartilhada sem SSH/Terminal (HostGator/cPanel)
Route::get('/deploy/executar-migracoes', function (\Illuminate\Http\Request $request) {
    $chave = $request->query('token');
    if ($chave !== 'AnjoNexusDeploy2026') {
        return response()->json(['erro' => 'Acesso negado'], 403);
    }

    // 1. Executa as Migrações do Banco
    \Illuminate\Support\Facades\Artisan::call('migrate', ['--force' => true]);
    $out1 = \Illuminate\Support\Facades\Artisan::output();

    // 2. Executa o Seeder do Admin Global e Planos
    \Illuminate\Support\Facades\Artisan::call('db:seed', ['--class' => 'AdminGlobalSeeder', '--force' => true]);
    $out2 = \Illuminate\Support\Facades\Artisan::output();

    // 3. Limpa caches antigos (bootstrap, rotas, views, configs)
    \Illuminate\Support\Facades\Artisan::call('optimize:clear');
    $out3 = \Illuminate\Support\Facades\Artisan::output();

    // 4. Compila novo Cache de Performance (php artisan optimize)
    \Illuminate\Support\Facades\Artisan::call('optimize');
    $out4 = \Illuminate\Support\Facades\Artisan::output();

    // 5. Invalida cache de versão do catálogo de editais
    if (class_exists(\App\Models\Edital::class)) {
        \App\Models\Edital::bumpCatalogCacheVersion();
    }

    return response("<pre style='background:#0f172a;color:#38bdf8;padding:20px;border-radius:8px;font-family:monospace;font-size:14px;'><strong>🚀 DEPLOY E OTIMIZAÇÃO EXECUTADOS COM SUCESSO:</strong>\n\n[1] MIGRATIONS (BANCO DE DADOS):\n{$out1}\n[2] SEEDER ADMIN GLOBAL:\n{$out2}\n[3] LIMPEZA DE CACHE:\n{$out3}\n[4] PERFORMANCE & CACHE (OPTIMIZE):\n{$out4}\n[5] CATÁLOGO DE EDITAIS INVALIDADO PARA NOVO SNAPSHOT</pre>");
});