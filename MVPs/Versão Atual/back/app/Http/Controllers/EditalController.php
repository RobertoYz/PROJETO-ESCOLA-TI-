<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use App\Models\Edital;
use App\Models\EditalFavorito;
use App\Services\RadarEditaisService;

class EditalController extends Controller
{
    public function __construct(private readonly RadarEditaisService $radar)
    {
    }

    /**
     * RF-10 / RF-11: Listagem do Radar com filtros, busca, ordenação, favoritos e compatibilidade no servidor.
     *
     * Com `page` ou `per_page`: resposta paginada `{ data, meta }` com campos enxutos.
     * Sem paginação: formato antigo (array com todos os campos), para os consumidores legados.
     */
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1'],
            'match_minimo' => ['nullable', 'integer', 'min:0', 'max:100'],
            'orcamento_minimo' => ['nullable', 'numeric', 'min:0'],
            'busca' => ['nullable', 'string', 'max:200'],
            'startup_id' => ['nullable', 'integer'],
        ]);

        $usuario = $request->user('sanctum');
        $params = $this->radar->lerParametros($request->all());

        if ($params['paginado']) {
            return response()->json($this->radar->listarPaginado($params, $usuario));
        }

        return response()->json($this->radar->listarFormatoAntigo($params, $usuario));
    }

    /**
     * Detalhe de um edital (todos os campos), com compatibilidade e favorito da startup informada.
     * GET /api/editais/{id}
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $request->validate(['startup_id' => ['nullable', 'integer']]);

        $startupId = $request->filled('startup_id') ? (int) $request->query('startup_id') : null;
        $edital = $this->radar->detalhe($id, $request->user('sanctum'), $startupId);

        if (!$edital) {
            return response()->json(['message' => 'Edital não encontrado.'], 404);
        }

        return response()->json($edital);
    }

    /**
     * RF-11: Alterna o estado de favorito de um edital
     * POST /api/editais/{id}/favoritar
     */
    public function toggleFavorito(Request $request, int $id): JsonResponse
    {
        $usuario = $request->user();
        $edital = Edital::findOrFail($id);
        $startupId = $request->input('startup_id') ? (int)$request->input('startup_id') : null;

        $favoritoQuery = EditalFavorito::where('user_id', $usuario->id)
            ->where('edital_id', $edital->id);

        if ($startupId) {
            $favoritoQuery->where(function($q) use ($startupId) {
                $q->where('startup_id', $startupId)->orWhereNull('startup_id');
            });
        }

        $existente = $favoritoQuery->first();

        if ($existente) {
            $existente->delete();
            return response()->json([
                'sucesso' => true,
                'favorito' => false,
                'message' => 'Edital removido dos favoritos com sucesso.'
            ], 200);
        }

        EditalFavorito::create([
            'user_id' => $usuario->id,
            'edital_id' => $edital->id,
            'startup_id' => $startupId
        ]);

        return response()->json([
            'sucesso' => true,
            'favorito' => true,
            'message' => 'Edital salvo nos favoritos com sucesso.'
        ], 200);
    }

    /**
     * RF-11: Lista apenas os editais favoritados do usuário
     * GET /api/editais/favoritos
     */
    public function listarFavoritos(Request $request): JsonResponse
    {
        $request->merge(['apenas_favoritos' => 1]);
        return $this->index($request);
    }
}
