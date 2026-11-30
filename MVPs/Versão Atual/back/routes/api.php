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
Route::get('/editais/{id}', [EditalController::class, 'show'])->whereNumber('id');

// Listagem pública dos planos disponíveis
Route::get('/planos', [PlanoController::class, 'listarPlanos']);

// Rotas públicas de Ativação de Convite de Equipe (2 Canais: Link + PIN de 6 dígitos - EDTAN-163)
Route::get('/convites/{token}', [EquipeController::class, 'validarConvitePublico'])->middleware('throttle:30,1,convite-validar');
Route::post('/convites/aceitar', [EquipeController::class, 'aceitarConvitePublico'])->middleware('throttle:10,1,convite-aceitar');

// Rotas públicas de Autenticação / Registro SaaS
Route::post('/auth/enviar-codigo-verificacao', [AuthController::class, 'enviarCodigoVerificacao'])->middleware('throttle:10,1,envio-cadastro');
Route::post('/auth/verificar-codigo-email', [AuthController::class, 'verificarCodigoEmail'])->middleware('throttle:15,1,confirmacao-cadastro');
Route::post('/auth/verificar-email', [AuthController::class, 'verificarEmail'])->middleware('throttle:20,1,verificar-email');
Route::post('/auth/registrar-com-plano', [AuthController::class, 'registrarComPlano'])->middleware('throttle:10,1,registro');
Route::post('/auth/registro', [AuthController::class, 'registrarComPlano'])->middleware('throttle:10,1,registro');
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:15,1,login');
Route::post('/auth/esqueci-senha', [AuthController::class, 'solicitarRecuperacaoSenha'])->middleware('throttle:5,1,esqueci-senha');
Route::post('/auth/redefinir-senha', [AuthController::class, 'redefinirSenha'])->middleware('throttle:5,1,redefinir-senha');
Route::get('/auth/login', function () {
    return response()->json(['mensagem' => 'Não autenticado. Por favor, faça login.'], 401);
})->name('login');

// Rota do Webhook do AbacatePay
Route::post('/webhook/abacatepay', [WebhookController::class, 'abacatePayWebhook']);

// Gestão de cobrança e pendência de pagamento (suporta token Sanctum ou identificação de conta pendente)
Route::get('/pagamentos/consultar-anterior', [AuthController::class, 'consultarPagamentoAnterior'])->middleware('throttle:30,1,pendencia');
Route::post('/planos/gerar-nova-cobranca', [AuthController::class, 'gerarNovaCobranca'])->middleware('throttle:10,1,pendencia-cobranca');
Route::delete('/auth/cancelar-cadastro-pendente', [AuthController::class, 'cancelarCadastroPendente'])->middleware('throttle:10,1,pendencia-cancelar');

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
        // Rotas do Módulo de IA e Minutas (RF-29 a RF-34 e RF-47)
        Route::prefix('minutas')->group(function () {
            Route::get('/consumo', [MinutaController::class, 'consumo']);
            Route::post('/gerar', [MinutaController::class, 'gerar']);
            Route::get('/', [MinutaController::class, 'index']);
            Route::get('/{id}', [MinutaController::class, 'show']);
            Route::delete('/{id}', [MinutaController::class, 'destroy']);
            Route::put('/{id}', [MinutaController::class, 'update']);
            Route::get('/{id}/exportar-docx', [MinutaController::class, 'exportarDocx']);
            Route::get('/{id}/exportar-pdf', [MinutaController::class, 'exportarPdf']);
        });

        // RF-47: Match Inteligente de Editais
        Route::post('/ia/match-editais', [MinutaController::class, 'matchEditais']);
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

// Rotas de Consulta de Dados de CNPJ (EDTAN-134 / UC-10)
Route::prefix('cnpj')->group(function () {
    Route::get('/{cnpj}', [CnpjController::class, 'consultar'])->middleware('throttle:20,1,cnpj');
    Route::post('/consultar', [CnpjController::class, 'consultarPost'])->middleware('throttle:20,1,cnpj');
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

    $resultados = [];
    $erros = [];

    // Diagnóstico de Conexão com o Banco de Dados
    try {
        \Illuminate\Support\Facades\DB::connection()->getPdo();
        $dbName = \Illuminate\Support\Facades\DB::connection()->getDatabaseName();
        $resultados[] = "✅ [BANCO DE DADOS] Conexão bem-sucedida ao banco: '{$dbName}'";
    } catch (\Throwable $e) {
        $erros[] = "❌ [BANCO DE DADOS] Falha de conexão: " . $e->getMessage();
    }

    // 1. Executa Migrações
    if (empty($erros)) {
        try {
            \Illuminate\Support\Facades\Artisan::call('migrate', ['--force' => true]);
            $resultados[] = "✅ [MIGRATIONS]:\n" . trim(\Illuminate\Support\Facades\Artisan::output());
        } catch (\Throwable $e) {
            $erros[] = "❌ [MIGRATIONS] Erro: " . $e->getMessage();
        }
    }

    // 2. Executa Seeders Vitais
    if (empty($erros)) {
        try {
            \Illuminate\Support\Facades\Artisan::call('db:seed', ['--class' => 'AdminGlobalSeeder', '--force' => true]);
            $resultados[] = "✅ [SEEDER ADMIN GLOBAL]:\n" . trim(\Illuminate\Support\Facades\Artisan::output());
        } catch (\Throwable $e) {
            $resultados[] = "⚠️ [SEEDER ADMIN GLOBAL]: " . $e->getMessage();
        }

        try {
            \Illuminate\Support\Facades\Artisan::call('db:seed', ['--class' => 'PlanoSeeder', '--force' => true]);
            $resultados[] = "✅ [SEEDER PLANOS]:\n" . trim(\Illuminate\Support\Facades\Artisan::output());
        } catch (\Throwable $e) {
            $resultados[] = "⚠️ [SEEDER PLANOS]: " . $e->getMessage();
        }
    }

    // 3. Limpeza de Cache Geral
    try {
        \Illuminate\Support\Facades\Artisan::call('optimize:clear');
        $resultados[] = "✅ [LIMPEZA DE CACHE]:\n" . trim(\Illuminate\Support\Facades\Artisan::output());
    } catch (\Throwable $e) {
        $erros[] = "❌ [LIMPEZA DE CACHE]: " . $e->getMessage();
    }

    // 4. Invalida cache de versão do catálogo de editais
    try {
        if (class_exists(\App\Models\Edital::class)) {
            \App\Models\Edital::bumpCatalogCacheVersion();
            $resultados[] = "✅ [CATÁLOGO DE EDITAIS]: Snapshot de cache invalidado com sucesso.";
        }
    } catch (\Throwable $e) {
        $resultados[] = "⚠️ [CATÁLOGO DE EDITAIS]: " . $e->getMessage();
    }

    $statusHeader = empty($erros) 
        ? "<h2 style='color:#38bdf8;margin-top:0;'>🚀 DEPLOY E MIGRAÇÕES EXECUTADOS COM SUCESSO!</h2>"
        : "<h2 style='color:#ef4444;margin-top:0;'>⚠️ DEPLOY EXECUTADO COM ALERTAS/ERROS:</h2>";

    $html = "<div style='background:#0f172a;color:#f8fafc;padding:24px;border-radius:12px;font-family:monospace;font-size:13px;line-height:1.6;border:1px solid #334155;max-width:900px;margin:20px auto;box-shadow:0 10px 25px rgba(0,0,0,0.5);'>";
    $html .= $statusHeader;

    if (!empty($erros)) {
        $html .= "<div style='background:rgba(239,68,68,0.15);border:1px solid #ef4444;border-radius:8px;padding:12px 16px;margin-bottom:16px;'>";
        foreach ($erros as $err) {
            $html .= "<pre style='color:#fca5a5;margin:4px 0;white-space:pre-wrap;'>" . htmlspecialchars($err) . "</pre>";
        }
        $html .= "</div>";
    }

    $html .= "<div style='background:rgba(15,23,42,0.8);border:1px solid #1e293b;border-radius:8px;padding:12px 16px;'>";
    foreach ($resultados as $res) {
        $html .= "<pre style='color:#94a3b8;margin:8px 0;white-space:pre-wrap;'>" . htmlspecialchars($res) . "</pre>";
    }
    $html .= "</div>";
    $html .= "</div>";

    return response($html, 200)->header('Content-Type', 'text/html; charset=UTF-8');
});
