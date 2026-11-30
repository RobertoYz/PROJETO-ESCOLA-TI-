<?php

namespace App\Http\Controllers;

use App\Models\Minuta;
use App\Models\Startup;
use App\Models\Edital;
use App\Services\MinutaAiService;
use App\Services\MinutaLimitService;
use App\Services\DocumentExportService;
use Illuminate\Http\Request;
use App\Enums\Permissao;
use App\Models\Agencia;
use App\Models\KanbanCard;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class MinutaController extends Controller
{
    private function daAgencia(Request $request)
    {
        return Minuta::whereHas('startup', fn ($query) => $query->where('agencia_id', $request->user()->agencia_id));
    }

    private function proximaVersao($startupId, $editalId): int
    {
        return 1 + (int) Minuta::withTrashed()->where('startup_id', $startupId)->where('edital_id', $editalId)->max('versao');
    }

    /**
     * RF-29 & RF-34: Gera uma nova minuta via IA com registro auditável e controle de cota por plano (EDTAN-250)
     */
    public function gerar(Request $request, MinutaAiService $aiService, MinutaLimitService $limitService)
    {
        $request->validate([
            'startup_id' => 'required|integer',
            'edital_id' => 'required|exists:editals,id',
            'ideia_projeto' => 'required|string|min:15',
            'kanban_card_id' => 'nullable|integer'
        ]);

        return DB::transaction(function () use ($request, $aiService, $limitService) {
            Agencia::whereKey($request->user()->agencia_id)->lockForUpdate()->firstOrFail();
            $startup = Startup::where('agencia_id', $request->user()->agencia_id)->findOrFail($request->startup_id);
            $edital = Edital::findOrFail($request->edital_id);
            $usuario = $request->user();

            if (!$usuario->temPermissao(Permissao::MINUTAS_GERENCIAR)) {
                return response()->json([
                    'sucesso' => false,
                    'message' => 'Você não possui permissão para gerar ou editar minutas técnicas.',
                ], 403);
            }

            if ($request->filled('kanban_card_id')) {
                KanbanCard::whereHas('board', fn ($q) => $q->where('agencia_id', $usuario->agencia_id))
                    ->where('edital_id', $edital->id)->findOrFail($request->kanban_card_id);
            }
            // EDTAN-250: Controle de custos de IA - valida cota de minutas do plano antes de chamar o LLM
            $consumo = $limitService->obterConsumoMinutas($usuario);
            if ($consumo['atingiu_limite']) {
                Log::warning("Bloqueio de cota de IA (EDTAN-250): limite atingido para plano {$consumo['plano_nome']}", [
                    'user_id' => $usuario?->id,
                    'startup_id' => $startup->id,
                    'consumo' => $consumo
                ]);

                return response()->json([
                    'sucesso' => false,
                    'codigo' => 'LIMITE_MINUTAS_ATINGIDO',
                    'message' => "Você atingiu o limite de {$consumo['limite']} minutas geradas por IA do seu plano {$consumo['plano_nome']} neste mês ({$consumo['usadas']}/{$consumo['limite']}). Faça upgrade para continuar gerando.",
                    'consumo' => $consumo
                ], 403);
            }

            Log::info("Iniciando geração de minuta via IA (RF-29)", [
                'startup_id' => $startup->id,
                'edital_id' => $edital->id,
                'user_id' => $usuario?->id,
                'consumo_atual' => "{$consumo['usadas']}/{$consumo['limite']}"
            ]);

            $resultadoIa = $aiService->gerarMinuta($startup, $edital, $request->ideia_projeto);

            // RF-33 & RF-34: Persiste histórico e autor auditável
            $minuta = Minuta::create([
                'startup_id' => $startup->id,
                'edital_id' => $edital->id,
                'user_id' => $usuario?->id,
                'kanban_card_id' => $request->kanban_card_id,
                'versao' => $this->proximaVersao($startup->id, $edital->id),
                'origem' => 'ia',
                'titulo_projeto' => $resultadoIa['titulo_projeto'],
                'ideia_projeto' => $request->ideia_projeto,
                'conteudo_gerado' => $resultadoIa['conteudo_formatado'],
                'secoes_estruturadas' => $resultadoIa['secoes'],
                'status' => 'concluido',
                'modelo_ia_usado' => $resultadoIa['modelo_usado'],
                'autor_nome' => $usuario->name
            ]);

            Log::info("Minuta #{$minuta->id} criada e auditada com sucesso (RF-34)");

            // Recalcula o consumo pós-geração
            $novoConsumo = $limitService->obterConsumoMinutas($usuario);

            return response()->json([
                'sucesso' => true,
                'message' => 'Minuta gerada com sucesso pela Inteligência Artificial.',
                'dados' => $minuta->load(['startup', 'edital', 'user']),
                'consumo' => $novoConsumo
            ], 201);
        });
    }

    /**
     * EDTAN-250: Consulta a cota e o consumo atual de minutas de IA do plano
     * GET /api/minutas/consumo
     */
    public function consumo(Request $request, MinutaLimitService $limitService)
    {
        $usuario = $request->user();
        $consumo = $limitService->obterConsumoMinutas($usuario);

        return response()->json([
            'sucesso' => true,
            'dados' => $consumo
        ]);
    }

    /**
     * RF-33: Lista o histórico de minutas salvas com filtros
     */
    public function index(Request $request)
    {
        $query = $this->daAgencia($request)->with(['startup', 'edital', 'user'])->orderByDesc('versao')->orderByDesc('id');

        if ($request->filled('startup_id')) {
            $query->where('startup_id', $request->startup_id);
        }

        if ($request->filled('edital_id')) {
            $query->where('edital_id', $request->edital_id);
        }

        if ($request->filled('kanban_card_id')) {
            $query->where('kanban_card_id', $request->kanban_card_id);
        }

        $minutas = $query->paginate(15);

        return response()->json([
            'sucesso' => true,
            'dados' => $minutas
        ]);
    }

    /**
     * Exibe os detalhes de uma minuta específica
     */
    public function show(Request $request, $id)
    {
        $minuta = $this->daAgencia($request)->with(['startup', 'edital', 'user', 'versoesFilhas' => fn ($q) => $q->whereHas('startup', fn ($st) => $st->where('agencia_id', $request->user()->agencia_id))])->findOrFail($id);

        return response()->json([
            'sucesso' => true,
            'dados' => $minuta
        ]);
    }

    /**
     * RF-30 & RF-33: Salva edições em tela criando uma nova versão auditável
     */
    public function update(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {
            Agencia::whereKey($request->user()->agencia_id)->lockForUpdate()->firstOrFail();
            $minutaOriginal = $this->daAgencia($request)->findOrFail($id);
            $usuario = $request->user();

            if (!$usuario->temPermissao(Permissao::MINUTAS_GERENCIAR)) {
                return response()->json([
                    'sucesso' => false,
                    'message' => 'Você não possui permissão para editar minutas técnicas.',
                ], 403);
            }

            $request->validate([
                'conteudo_gerado' => 'required|string',
                'secoes_estruturadas' => 'nullable|array',
                'titulo_projeto' => 'nullable|string'
            ]);

            // Cria nova versão mantendo a auditoria do histórico (RF-33 & RF-34)
            $novaVersao = Minuta::create([
                'startup_id' => $minutaOriginal->startup_id,
                'edital_id' => $minutaOriginal->edital_id,
                'user_id' => $usuario?->id,
                'kanban_card_id' => $minutaOriginal->kanban_card_id,
                'versao' => $this->proximaVersao($minutaOriginal->startup_id, $minutaOriginal->edital_id),
                'origem' => 'manual',
                'parent_minuta_id' => $minutaOriginal->id,
                'titulo_projeto' => $request->titulo_projeto ?? $minutaOriginal->titulo_projeto,
                'ideia_projeto' => $minutaOriginal->ideia_projeto,
                'conteudo_gerado' => $request->conteudo_gerado,
                'secoes_estruturadas' => $request->secoes_estruturadas,
                'status' => 'revisado',
                'modelo_ia_usado' => $minutaOriginal->modelo_ia_usado,
                'autor_nome' => $usuario->name
            ]);

            Log::info("Nova versão v{$novaVersao->versao} da minuta #{$minutaOriginal->id} registrada (RF-30/RF-33)");

            return response()->json([
                'sucesso' => true,
                'message' => "Proposta atualizada com sucesso para a versão v{$novaVersao->versao}.",
                'dados' => $novaVersao->load(['startup', 'edital', 'user'])
            ]);
        });
    }

    public function destroy(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {
            Agencia::whereKey($request->user()->agencia_id)->lockForUpdate()->firstOrFail();
            $minuta = $this->daAgencia($request)->findOrFail($id);
            abort_unless($request->user()->temPermissao(Permissao::MINUTAS_GERENCIAR), 403);
            $grupo = Minuta::where('startup_id', $minuta->startup_id)->where('edital_id', $minuta->edital_id);
            abort_if($grupo->count() <= 1, 409, 'A única versão restante deve ser preservada.');
            $minuta->versoesFilhas()->update(['parent_minuta_id' => $minuta->parent_minuta_id]);
            $minuta->delete();
            return response()->noContent();
        });
    }

    /**
     * RF-32: Exportação em formato Word (.docx)
     */
    public function exportarDocx(Request $request, $id, DocumentExportService $exportService)
    {
        $minuta = $this->daAgencia($request)->with(['startup', 'edital'])->findOrFail($id);
        $caminhoArquivo = $exportService->exportarDocx($minuta);

        $nomeArquivo = 'Minuta_Proposta_' . ($minuta->startup->nome_fantasia ?: 'Startup') . '_v' . $minuta->versao . '.docx';
        $nomeLimpo = preg_replace('/[^A-Za-z0-9_\-\.]/', '_', $nomeArquivo);

        return response()->download($caminhoArquivo, $nomeLimpo)->deleteFileAfterSend(true);
    }

    /**
     * RF-32.1: Exportação/Visualização em formato PDF institucional
     */
    public function exportarPdf(Request $request, $id, DocumentExportService $exportService)
    {
        $minuta = $this->daAgencia($request)->with(['startup', 'edital'])->findOrFail($id);
        $pdf = new \Dompdf\Dompdf();
        $pdf->loadHtml($exportService->gerarHtmlParaPdf($minuta), 'UTF-8');
        $pdf->setPaper('A4');
        $pdf->render();
        return response()->streamDownload(fn () => print($pdf->output()), "Minuta_{$id}_v{$minuta->versao}.pdf", [
            'Content-Type' => 'application/pdf',
        ]);
    }

    /**
     * RF-47: Match Inteligente de Editais com justificativas de aderência
     */
    public function matchEditais(Request $request, MinutaAiService $aiService)
    {
        $request->validate([
            'startup_id' => 'required|integer'
        ]);

        $startup = Startup::where('agencia_id', $request->user()->agencia_id)->findOrFail($request->startup_id);
        $editais = Edital::whereNotNull('title')->take(20)->get();

        $ranking = $aiService->calcularMatchEditais($startup, $editais);

        return response()->json([
            'sucesso' => true,
            'startup' => [
                'id' => $startup->id,
                'nome' => $startup->nome_fantasia ?: $startup->razao_social,
                'nicho' => $startup->nicho_atuacao,
                'porte' => $startup->porte
            ],
            'ranking' => $ranking
        ]);
    }
}
