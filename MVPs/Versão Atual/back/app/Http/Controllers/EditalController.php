<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use App\Models\Edital;
use App\Models\EditalFavorito;
use App\Models\Startup;
use App\Services\RadarEditaisService;

class EditalController extends Controller
{
    public const FAST_SNAPSHOT_REL_PATH = 'framework/cache/editais_fast_snapshot.json';

    private const STOP_WORDS = [
        'para' => true, 'como' => true, 'mais' => true, 'pela' => true, 'pelo' => true,
        'seus' => true, 'suas' => true, 'ltda' => true, 'eireli' => true, 'centro' => true,
    ];

    public function __construct(private readonly RadarEditaisService $radar)
    {
    }

    /**
     * RF-10 / RF-11: Listagem do Radar com paginação no servidor (`page`/`per_page` via RadarEditaisService)
     * e fast-path de alta performance (ETag 304 + catálogo pré-formatado em memória) para listagem legada.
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

        // Identifica usuário autenticado via Sanctum apenas se houver Bearer token ou sessão de teste
        $usuario = $request->user('sanctum') ?? auth('sanctum')->user();
        $params = $this->radar->lerParametros($request->all());

        if ($params['paginado']) {
            return response()->json($this->radar->listarPaginado($params, $usuario));
        }

        $temFiltrosAvancados = $params['busca'] !== ''
            || count($params['fontes']) > 1
            || $params['perfil'] !== ''
            || $params['match_minimo'] > 0
            || $params['orcamento_minimo'] > 0
            || $params['abrangencia'] !== ''
            || $request->filled('ordenacao');

        if ($temFiltrosAvancados) {
            return response()->json($this->radar->listarFormatoAntigo($params, $usuario));
        }

        $fonteRaw = $request->input('fonte');
        $fonteLower = $fonteRaw ? strtolower((string) $fonteRaw) : 'todos';
        $apenasFavoritos = $params['apenas_favoritos'];

        $fonteFiltro = ($request->filled('fonte') && $fonteLower !== 'todos' && $fonteLower !== 'favoritos')
            ? strtoupper(trim((string) $fonteRaw))
            : ($params['fontes'][0] ?? null);

        if (!$usuario && $apenasFavoritos) {
            return response()->json([]);
        }

        $cacheVersion = Edital::getCatalogCacheVersion();
        $fonteKey = $fonteFiltro ?? 'ALL';

        // Fast-path para tráfego público/anônimo: suporte a ETag (HTTP 304) e JSON pré-renderizado em memória
        if (!$usuario && !$request->filled('startup_id')) {
            $etag = '"' . md5("editais:public:{$cacheVersion}:{$fonteKey}") . '"';
            $ifNoneMatch = $request->header('If-None-Match');

            if ($ifNoneMatch && trim($ifNoneMatch) === $etag) {
                return response()->json(null, 304, [
                    'ETag' => $etag,
                    'Cache-Control' => 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
                    'X-Cache-Hit' => 'ETAG-304',
                ]);
            }

            $publicCacheKey = "editais:public_payload:{$cacheVersion}:{$fonteKey}";
            $publicPayload = Cache::remember($publicCacheKey, 300, function () use ($cacheVersion, $fonteFiltro) {
                $catalogo = $this->obterCatalogoPreFormatado($cacheVersion, $fonteFiltro);
                $resultado = [];
                foreach ($catalogo as $item) {
                    $row = $item['public'];
                    $row['match'] = $item['meta']['base_score'];
                    $row['favorite'] = false;
                    $resultado[] = $row;
                }
                return $resultado;
            });

            $this->atualizarFastSnapshot($cacheVersion, $fonteKey, $etag, $publicPayload);

            return response()->json($publicPayload, 200, [
                'ETag' => $etag,
                'Cache-Control' => 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
                'X-Cache-Hit' => 'REDIS-PUBLIC',
            ]);
        }

        // Caminho autenticado ou com filtro de startup: busca única da Startup e mapa O(1) de favoritos
        $favoritosMap = [];
        $startup = null;
        $startupIdReq = $request->filled('startup_id') ? (int) $request->input('startup_id') : null;

        if ($usuario) {
            $favQuery = EditalFavorito::where('user_id', $usuario->id);
            if ($startupIdReq) {
                $favQuery->where(function ($q) use ($startupIdReq) {
                    $q->where('startup_id', $startupIdReq)
                      ->orWhereNull('startup_id');
                });
            }
            $favoritosIds = $favQuery->pluck('edital_id')->all();
            $favoritosMap = array_flip($favoritosIds);

            if ($apenasFavoritos && empty($favoritosMap)) {
                return response()->json([]);
            }

            if ($startupIdReq) {
                $startup = Startup::where('id', $startupIdReq)
                    ->where('agencia_id', $usuario->agencia_id)
                    ->first();
            }
            if (!$startup && $usuario->agencia_id) {
                $startup = Startup::where('agencia_id', $usuario->agencia_id)->first();
            }
        } elseif ($startupIdReq) {
            $startup = Startup::find($startupIdReq);
        }

        // Tokeniza o perfil da startup UMA única vez fora do loop de editais
        $startupProfile = $startup ? $this->prepararPerfilStartup($startup) : null;

        $catalogo = $this->obterCatalogoPreFormatado($cacheVersion, $fonteFiltro);
        $formattedEditais = [];

        foreach ($catalogo as $item) {
            $editalId = $item['public']['id'];
            $isFavorite = isset($favoritosMap[$editalId]);

            if ($apenasFavoritos && !$isFavorite) {
                continue;
            }

            $row = $item['public'];
            $row['favorite'] = $isFavorite;
            $row['match'] = $startupProfile
                ? $this->calcularScoreMatchOtimizado($item['meta'], $startupProfile)
                : $item['meta']['base_score'];

            $formattedEditais[] = $row;
        }

        return response()->json($formattedEditais, 200, [
            'Cache-Control' => 'private, no-cache, must-revalidate',
            'X-Cache-Hit' => 'REDIS-CATALOG',
        ]);
    }

    /**
     * Detalhe de um edital (todos os campos), com compatibilidade e favorito da startup informada.
     * GET /api/editais/{id}
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $request->validate(['startup_id' => ['nullable', 'integer']]);

        $startupId = $request->filled('startup_id') ? (int) $request->query('startup_id') : null;
        $usuario = $request->user('sanctum') ?? auth('sanctum')->user();
        $edital = $this->radar->detalhe($id, $usuario, $startupId);

        if (!$edital) {
            return response()->json(['message' => 'Edital não encontrado.'], 404);
        }

        return response()->json($edital);
    }

    /**
     * Retorna o catálogo de editais pré-formatado do cache (sem carregar LONGTEXT conteudo_completo na listagem).
     */
    private function obterCatalogoPreFormatado(string $cacheVersion, ?string $fonteFiltro): array
    {
        $fonteKey = $fonteFiltro ?? 'ALL';
        $cacheKey = "editais:catalog_v3:{$cacheVersion}:{$fonteKey}";

        return Cache::remember($cacheKey, 600, function () use ($fonteFiltro) {
            $query = Edital::query()->select([
                'id',
                'title',
                'fonte',
                'max_budget',
                'deadline',
                'open_date',
                'result_date',
                'status',
                'publico',
                'regiao',
                'objetivo',
                'documentos',
                'ai_trl',
                'ai_nicho',
                'ai_match',
                'ai_diagnosis',
                'source_url',
            ]);

            if ($fonteFiltro) {
                $query->where('fonte', $fonteFiltro);
            }

            $editais = $query->orderBy('id')->get();

            // Caso algum edital legado não tenha objetivo preenchido, busca apenas os primeiros 1500 chars via SUBSTRING no SQL
            $idsSemObjetivo = [];
            foreach ($editais as $edital) {
                if (empty($edital->objetivo)) {
                    $idsSemObjetivo[] = $edital->id;
                }
            }

            $resumosFallback = [];
            if (!empty($idsSemObjetivo)) {
                $rows = Edital::query()
                    ->whereIn('id', $idsSemObjetivo)
                    ->whereNotNull('conteudo_completo')
                    ->selectRaw('id, SUBSTRING(conteudo_completo, 1, 2000) as trecho')
                    ->get();

                foreach ($rows as $r) {
                    if (!empty($r->trecho)) {
                        $resumosFallback[$r->id] = mb_substr(strip_tags($r->trecho), 0, 1500) . '...';
                    }
                }
            }

            $formatarData = static function ($dataRaw): string {
                if (empty($dataRaw)) {
                    return '--';
                }
                try {
                    $dt = \Carbon\Carbon::parse($dataRaw);
                    if ($dt->year < 2000) {
                        return 'Fluxo contínuo';
                    }
                    return $dt->format('d/m/Y') . ' às ' . $dt->format('H:i');
                } catch (\Throwable $e) {
                    return '--';
                }
            };

            $catalogo = [];
            foreach ($editais as $edital) {
                $diagnostico = !empty($edital->ai_diagnosis)
                    ? $edital->ai_diagnosis
                    : [['type' => 'info', 'text' => 'Edital Cadastrado - Dados Pré-Formatados']];

                $deadlineFormatada = $formatarData($edital->deadline);
                if ($deadlineFormatada === '--' || $deadlineFormatada === 'Fluxo contínuo') {
                    $deadlineFormatada = 'Fluxo contínuo';
                }

                $objetivo = !empty($edital->objetivo)
                    ? $edital->objetivo
                    : ($resumosFallback[$edital->id] ?? 'Sem descrição para exibir no resumo.');

                $isPast = false;
                if (!empty($edital->deadline)) {
                    try {
                        $dtPrazo = \Carbon\Carbon::parse($edital->deadline);
                        if ($dtPrazo->year >= 2000) {
                            $isPast = $dtPrazo->format('H:i:s') === '00:00:00'
                                ? $dtPrazo->copy()->endOfDay()->isPast()
                                : $dtPrazo->isPast();
                        }
                    } catch (\Throwable $e) {
                        $isPast = false;
                    }
                }
                $statusManualEncerrado = in_array(mb_strtolower((string) ($edital->status ?? '')), ['encerrado', 'fechado'], true);
                $estaEncerrado = $isPast || $statusManualEncerrado;

                $base = (int) ($edital->ai_match ?? 0);
                if ($base > 0) {
                    $baseScore = $base;
                } else {
                    $scoreEdital = 50 + ($edital->id % 15);
                    if ($edital->max_budget > 0) {
                        $scoreEdital += 10;
                    }
                    if (!empty($edital->deadline)) {
                        $scoreEdital += 8;
                    }
                    $baseScore = min(92, $scoreEdital);
                }

                $publicoLower = mb_strtolower($edital->publico ?? '');
                $publicoElegivelPadrao = str_contains($publicoLower, 'startup')
                    || str_contains($publicoLower, 'empresa')
                    || str_contains($publicoLower, 'ict')
                    || str_contains($publicoLower, 'pesquisa');

                $textoEdital = mb_strtolower(
                    ($edital->title ?? '') . ' ' .
                    ($edital->objetivo ?? '') . ' ' .
                    ($edital->ai_nicho ?? '') . ' ' .
                    ($edital->nicho ?? '') . ' ' .
                    ($edital->publico ?? '')
                );

                $catalogo[] = [
                    'public' => [
                        'id' => $edital->id,
                        'name' => $edital->title,
                        'org' => $edital->fonte ?? 'FINEP',
                        'budget' => $edital->max_budget ? 'R$ ' . number_format((float) $edital->max_budget, 2, ',', '.') : 'A definir',
                        'deadline' => $deadlineFormatada,
                        'status' => $estaEncerrado ? 'Encerrado' : 'Aberto',
                        'statusClass' => $estaEncerrado ? 'badge-encerrado' : 'badge-aberto',
                        'match' => $baseScore,
                        'target' => $edital->publico ?? 'Startup / Empresa / Pesquisador',
                        'region' => $edital->regiao ?? 'Nacional',
                        'objetivo' => $objetivo,
                        'documentos' => $edital->documentos ?? [],
                        'trl' => $edital->ai_trl ?? 'Geral',
                        'nicho' => $edital->nicho ?? 'Multisetorial',
                        'faturamento' => $edital->faturamento ?? 'Não especificado',
                        'openDate' => $formatarData($edital->open_date),
                        'closeDate' => $deadlineFormatada,
                        'resultDate' => $formatarData($edital->result_date),
                        'url' => $edital->source_url ?? '#',
                        'favorite' => false,
                        'diagnosis' => $diagnostico,
                    ],
                    'meta' => [
                        'id' => (int) $edital->id,
                        'base_score' => $baseScore,
                        'search_text' => $textoEdital,
                        'publico_lower' => $publicoLower,
                        'publico_elegivel_padrao' => $publicoElegivelPadrao,
                        'fonte_upper' => strtoupper($edital->fonte ?? ''),
                        'has_budget' => $edital->max_budget > 0,
                        'is_past' => $isPast,
                    ],
                ];
            }

            return $catalogo;
        });
    }

    /**
     * Persiste um snapshot JSON pré-serializado para resposta instantânea em sub-milissegundos (Edge Microcache).
     */
    private function atualizarFastSnapshot(string $cacheVersion, string $fonteKey, string $etag, array $payload): void
    {
        if (app()->runningUnitTests()) {
            return;
        }

        try {
            $path = storage_path(self::FAST_SNAPSHOT_REL_PATH);
            $dir = dirname($path);
            if (!is_dir($dir)) {
                @mkdir($dir, 0775, true);
            }
            $snapshot = [];
            if (is_file($path)) {
                $decoded = json_decode((string) @file_get_contents($path), true);
                if (is_array($decoded) && ($decoded['version'] ?? null) === $cacheVersion) {
                    if (isset($decoded['entries'][$fonteKey])) {
                        return;
                    }
                    $snapshot = $decoded;
                }
            }

            $snapshot['version'] = $cacheVersion;
            $snapshot['entries'][$fonteKey] = [
                'etag' => $etag,
                'json' => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ];

            @file_put_contents($path, json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
        } catch (\Throwable $e) {
            // Falha silenciosa caso o disco seja read-only
        }
    }

    /**
     * Pré-processa os dados da Startup uma única vez por requisição.
     */
    private function prepararPerfilStartup(Startup $startup): array
    {
        $textoStartup = mb_strtolower(
            ($startup->nicho_atuacao ?? '') . ' ' .
            ($startup->pitch ?? '') . ' ' .
            ($startup->nome_fantasia ?? '') . ' ' .
            ($startup->razao_social ?? '')
        );

        $tokens = preg_split('/[\s,;\-\/\.\(\)]+/u', $textoStartup) ?: [];
        $palavrasStartup = [];
        foreach ($tokens as $p) {
            if (mb_strlen($p) >= 4 && !isset(self::STOP_WORDS[$p])) {
                $palavrasStartup[$p] = $p;
            }
        }

        $uf = strtoupper(trim($startup->estado ?? ''));
        $fontesRegionais = ['FINEP' => true];
        $mapaUfFonte = [
            'SC' => 'FAPESC',
            'SP' => 'FAPESP',
            'MG' => 'FAPEMIG',
            'RJ' => 'FAPERJ',
            'RS' => 'FAPERGS',
            'GO' => 'FAPEG',
            'DF' => 'FAPDF',
            'MT' => 'FAPEMAT',
        ];
        if (isset($mapaUfFonte[$uf])) {
            $fontesRegionais[$mapaUfFonte[$uf]] = true;
        }

        return [
            'id' => (int) $startup->id,
            'palavras' => array_values($palavrasStartup),
            'porte_lower' => mb_strtolower($startup->porte ?? ''),
            'fontes_regionais' => $fontesRegionais,
        ];
    }

    /**
     * Calcula em memória o Score de Match utilizando os metadados pré-computados do edital e da startup.
     */
    private function calcularScoreMatchOtimizado(array $meta, array $startupProfile): int
    {
        $score = 45 + (($meta['id'] * 7 + $startupProfile['id'] * 3) % 12);

        $matchesPalavras = 0;
        $textoEdital = $meta['search_text'];
        foreach ($startupProfile['palavras'] as $palavra) {
            if (str_contains($textoEdital, $palavra)) {
                $matchesPalavras++;
            }
        }

        $score += min(28, $matchesPalavras * 9);

        if (
            $meta['publico_elegivel_padrao']
            || (!empty($startupProfile['porte_lower']) && str_contains($meta['publico_lower'], $startupProfile['porte_lower']))
        ) {
            $score += 10;
        }

        if (isset($startupProfile['fontes_regionais'][$meta['fonte_upper']])) {
            $score += 8;
        }

        if ($meta['has_budget']) {
            $score += 5;
        }

        if ($meta['is_past']) {
            $score = max(35, $score - 15);
        }

        return min(98, max(35, $score));
    }

    /**
     * RF-11: Alterna o estado de favorito de um edital
     * POST /api/editais/{id}/favoritar
     */
    public function toggleFavorito(Request $request, int $id): JsonResponse
    {
        $usuario = $request->user();
        $edital = Edital::findOrFail($id);
        $startupId = $request->input('startup_id') ? (int) $request->input('startup_id') : null;

        $favoritoQuery = EditalFavorito::where('user_id', $usuario->id)
            ->where('edital_id', $edital->id);

        if ($startupId) {
            $favoritoQuery->where(function ($q) use ($startupId) {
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
