<?php

namespace App\Services;

use App\Models\Edital;
use App\Models\EditalFavorito;
use App\Models\Startup;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Radar de Editais: filtros, busca, ordenação, favoritos, compatibilidade e paginação no servidor.
 *
 * As regras de busca, perfil do beneficiário e abrangência são as mesmas que o front fazia
 * no navegador (buscaEditais.js / servicoEditais.js até a versão 20261215), portadas para PHP.
 * Fonte, favoritos e orçamento mínimo viram WHERE no banco; prazo, orçamento e título viram
 * ORDER BY + LIMIT quando nenhum filtro textual ou de compatibilidade está ativo.
 */
class RadarEditaisService
{
    public const POR_PAGINA_PADRAO = 20;
    public const POR_PAGINA_MAXIMO = 50;

    public const ORDENACOES = ['match_desc', 'prazo_asc', 'orcamento_desc', 'titulo_asc'];
    public const PERFIS = ['empresa_sozinha', 'pesquisador_empresa', 'apenas_pesquisador', 'consorcio'];

    /** Mesma ordem do front: a primeira sigla contida na fonte define o contador. */
    public const AGENCIAS = ['FINEP', 'FAPESC', 'FAPESP', 'FAPEMIG', 'FAPERJ', 'FAPERGS', 'FAPEMAT', 'FAPEG', 'FAPDF'];

    /** Tamanho do resumo devolvido na listagem (o card mostra 2 linhas). */
    private const TAMANHO_RESUMO = 320;

    /** Prefixo do conteúdo bruto lido do banco quando o edital não tem objetivo. */
    private const TAMANHO_TRECHO_CONTEUDO = 6000;

    /** Colunas usadas pela listagem paginada (sem conteudo_completo). */
    private const COLUNAS_LISTAGEM = [
        'id', 'title', 'fonte', 'regiao', 'publico', 'objetivo',
        'ai_trl', 'ai_match', 'ai_nicho', 'max_budget', 'deadline',
    ];

    /** Colunas extras do formato completo (detalhe e formato antigo). */
    private const COLUNAS_COMPLETAS_EXTRAS = [
        'documentos', 'open_date', 'result_date', 'source_url', 'ai_diagnosis',
    ];

    /** Normalização igual a normalizarTextoBusca() do front (NFD sem acentos + minúsculas). */
    private const MAPA_ACENTOS = [
        'á' => 'a', 'à' => 'a', 'â' => 'a', 'ã' => 'a', 'ä' => 'a', 'å' => 'a',
        'é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e',
        'í' => 'i', 'ì' => 'i', 'î' => 'i', 'ï' => 'i',
        'ó' => 'o', 'ò' => 'o', 'ô' => 'o', 'õ' => 'o', 'ö' => 'o',
        'ú' => 'u', 'ù' => 'u', 'û' => 'u', 'ü' => 'u',
        'ç' => 'c', 'ñ' => 'n', 'ý' => 'y', 'ÿ' => 'y',
    ];

    /**
     * Lê e valida os parâmetros da requisição.
     *
     * @return array{paginado: bool, pagina: int, por_pagina: int, busca: string, fontes: string[], apenas_favoritos: bool,
     *               perfil: string, match_minimo: int, orcamento_minimo: float, abrangencia: string, ordenacao: ?string, startup_id: ?int}
     */
    public function lerParametros(array $entrada): array
    {
        $paginado = array_key_exists('page', $entrada) || array_key_exists('per_page', $entrada);

        $porPagina = (int) ($entrada['per_page'] ?? self::POR_PAGINA_PADRAO);
        $porPagina = max(1, min(self::POR_PAGINA_MAXIMO, $porPagina));

        $fontes = [];
        $listaFontes = $entrada['fontes'] ?? [];
        if (is_string($listaFontes)) {
            $listaFontes = explode(',', $listaFontes);
        }
        foreach ((array) $listaFontes as $fonte) {
            $fonte = strtoupper(trim((string) $fonte));
            if ($fonte !== '') {
                $fontes[] = $fonte;
            }
        }

        // Parâmetro antigo ?fonte= (um valor; "todos" e "favoritos" são especiais)
        $fonteAntiga = trim((string) ($entrada['fonte'] ?? ''));
        $fonteAntigaMinuscula = strtolower($fonteAntiga);
        if ($fonteAntiga !== '' && $fonteAntigaMinuscula !== 'todos' && $fonteAntigaMinuscula !== 'favoritos') {
            $fontes[] = strtoupper($fonteAntiga);
        }

        $apenasFavoritos = filter_var($entrada['apenas_favoritos'] ?? false, FILTER_VALIDATE_BOOLEAN)
            || filter_var($entrada['favoritos'] ?? false, FILTER_VALIDATE_BOOLEAN)
            || $fonteAntigaMinuscula === 'favoritos';

        $perfil = (string) ($entrada['perfil'] ?? '');
        $ordenacao = isset($entrada['ordenacao']) ? (string) $entrada['ordenacao'] : null;

        return [
            'paginado' => $paginado,
            'pagina' => max(1, (int) ($entrada['page'] ?? 1)),
            'por_pagina' => $porPagina,
            'busca' => trim((string) ($entrada['busca'] ?? $entrada['q'] ?? '')),
            'fontes' => array_values(array_unique($fontes)),
            'apenas_favoritos' => $apenasFavoritos,
            'perfil' => in_array($perfil, self::PERFIS, true) ? $perfil : '',
            'match_minimo' => max(0, (int) ($entrada['match_minimo'] ?? 0)),
            'orcamento_minimo' => max(0, (float) ($entrada['orcamento_minimo'] ?? 0)),
            'abrangencia' => $this->normalizarTexto((string) ($entrada['abrangencia'] ?? '')),
            // Sem paginação e sem ordenacao explícita, mantém a ordem antiga (id)
            'ordenacao' => in_array($ordenacao, self::ORDENACOES, true)
                ? $ordenacao
                : ($paginado ? 'match_desc' : null),
            'startup_id' => !empty($entrada['startup_id']) ? (int) $entrada['startup_id'] : null,
        ];
    }

    /**
     * Startup usada no cálculo de compatibilidade: a informada (se for da agência do usuário)
     * ou, como antes, a primeira startup da agência. Sem usuário, não há startup.
     */
    public function resolverStartup(?User $usuario, ?int $startupId): ?Startup
    {
        if (!$usuario || !$usuario->agencia_id) {
            return null;
        }

        $colunas = ['id', 'agencia_id', 'nicho_atuacao', 'pitch', 'nome_fantasia', 'razao_social', 'porte', 'estado'];

        if ($startupId) {
            $startup = Startup::where('id', $startupId)
                ->where('agencia_id', $usuario->agencia_id)
                ->first($colunas);
            if ($startup) {
                return $startup;
            }
        }

        return Startup::where('agencia_id', $usuario->agencia_id)->orderBy('id')->first($colunas);
    }

    /**
     * IDs favoritados pelo usuário (da startup informada ou sem startup), como antes.
     *
     * @return int[]
     */
    public function idsFavoritos(?User $usuario, ?int $startupId): array
    {
        if (!$usuario) {
            return [];
        }

        $consulta = EditalFavorito::where('user_id', $usuario->id);
        if ($startupId) {
            $consulta->where(function ($q) use ($startupId) {
                $q->where('startup_id', $startupId)->orWhereNull('startup_id');
            });
        }

        return $consulta->pluck('edital_id')->map(fn ($id) => (int) $id)->unique()->values()->all();
    }

    /**
     * Listagem paginada do Radar (campos enxutos).
     */
    public function listarPaginado(array $params, ?User $usuario): array
    {
        $startup = $this->resolverStartup($usuario, $params['startup_id']);
        $favoritosIds = $this->idsFavoritos($usuario, $params['startup_id']);

        $meta = [
            'current_page' => $params['pagina'],
            'per_page' => $params['por_pagina'],
            'total' => 0,
            'last_page' => 1,
            'ordenacao' => $params['ordenacao'],
        ];

        // Contadores dos filtros (catálogo inteiro), só na primeira página
        if ($params['pagina'] === 1) {
            $meta['total_catalogo'] = Edital::count();
            $meta['contagens'] = [
                'fontes' => $this->contarPorFonte(),
                'favoritos' => $favoritosIds ? Edital::whereIn('id', $favoritosIds)->count() : 0,
            ];
        }

        if ($params['apenas_favoritos'] && !$usuario) {
            return ['data' => [], 'meta' => $meta];
        }

        $consulta = $this->consultaBase($params, $favoritosIds);
        $offset = ($params['pagina'] - 1) * $params['por_pagina'];

        if ($this->precisaFiltrarEmPhp($params)) {
            $itens = $this->filtrarOrdenarEmPhp($consulta, $params, $startup, false);
            $total = $itens->count();
            $pagina = $itens->slice($offset, $params['por_pagina'])->values();
        } else {
            $total = (clone $consulta)->count();
            $this->aplicarOrdenacaoSql($consulta, $params['ordenacao']);
            $pagina = $consulta->select($this->colunas(false))
                ->selectRaw($this->expressaoTrechoConteudo())
                ->offset($offset)->limit($params['por_pagina'])
                ->get()
                ->map(fn (Edital $e) => ['edital' => $e, 'match' => $this->calcularScoreMatch($e, $startup)]);
        }

        $meta['total'] = $total;
        $meta['last_page'] = max(1, (int) ceil($total / $params['por_pagina']));

        $dados = $pagina->map(fn (array $item) => $this->formatarItemListagem(
            $item['edital'],
            $item['match'],
            in_array($item['edital']->id, $favoritosIds, true)
        ))->all();

        return ['data' => $dados, 'meta' => $meta];
    }

    /**
     * Formato antigo (array com todos os campos de cada edital), usado quando a chamada não pede paginação.
     */
    public function listarFormatoAntigo(array $params, ?User $usuario): array
    {
        if ($params['apenas_favoritos'] && !$usuario) {
            return [];
        }

        $startup = $this->resolverStartup($usuario, $params['startup_id']);
        $favoritosIds = $this->idsFavoritos($usuario, $params['startup_id']);
        $consulta = $this->consultaBase($params, $favoritosIds);

        if ($this->precisaFiltrarEmPhp($params)) {
            $itens = $this->filtrarOrdenarEmPhp($consulta, $params, $startup, true);
        } else {
            $this->aplicarOrdenacaoSql($consulta, $params['ordenacao']);
            $itens = $consulta->select($this->colunas(true))
                ->selectRaw($this->expressaoTrechoConteudo())
                ->get()
                ->map(fn (Edital $e) => ['edital' => $e, 'match' => $this->calcularScoreMatch($e, $startup)]);
        }

        return $itens->map(fn (array $item) => $this->formatarItemCompleto(
            $item['edital'],
            $item['match'],
            in_array($item['edital']->id, $favoritosIds, true)
        ))->values()->all();
    }

    /**
     * Detalhe de um edital no formato completo, ou null se não existir.
     */
    public function detalhe(int $id, ?User $usuario, ?int $startupId): ?array
    {
        $edital = Edital::query()
            ->select($this->colunas(true))
            ->selectRaw($this->expressaoTrechoConteudo())
            ->find($id);

        if (!$edital) {
            return null;
        }

        $startup = $this->resolverStartup($usuario, $startupId);
        $favorito = in_array($edital->id, $this->idsFavoritos($usuario, $startupId), true);

        return $this->formatarItemCompleto($edital, $this->calcularScoreMatch($edital, $startup), $favorito);
    }

    /* ------------------------------------------------------------------ */
    /* Consulta no banco                                                   */
    /* ------------------------------------------------------------------ */

    private function consultaBase(array $params, array $favoritosIds): Builder
    {
        $consulta = Edital::query();

        if ($params['fontes']) {
            $consulta->whereIn('fonte', $params['fontes']);
        }

        if ($params['apenas_favoritos']) {
            $consulta->whereIn('id', $favoritosIds ?: [0]);
        }

        if ($params['orcamento_minimo'] > 0) {
            $consulta->where('max_budget', '>=', $params['orcamento_minimo']);
        }

        return $consulta;
    }

    private function aplicarOrdenacaoSql(Builder $consulta, ?string $ordenacao): void
    {
        switch ($ordenacao) {
            case 'prazo_asc':
                // Sem prazo (ou ano < 2000, exibido como "Fluxo contínuo") vai para o fim; o dia decide, depois o id
                $consulta->orderByRaw("CASE WHEN deadline IS NULL OR deadline < '2000-01-01' THEN 1 ELSE 0 END")
                    ->orderByRaw('DATE(deadline)');
                break;
            case 'orcamento_desc':
                $consulta->orderByRaw('COALESCE(max_budget, 0) DESC');
                break;
            case 'titulo_asc':
                $consulta->orderBy('title');
                break;
        }

        $consulta->orderBy('id');
    }

    /** Busca, perfil, abrangência, compatibilidade mínima e ordenação por compatibilidade dependem de regras em PHP. */
    private function precisaFiltrarEmPhp(array $params): bool
    {
        return $params['busca'] !== ''
            || $params['perfil'] !== ''
            || $params['abrangencia'] !== ''
            || $params['match_minimo'] > 0
            || $params['ordenacao'] === 'match_desc';
    }

    private function colunas(bool $completo): array
    {
        return $completo
            ? array_merge(self::COLUNAS_LISTAGEM, self::COLUNAS_COMPLETAS_EXTRAS)
            : self::COLUNAS_LISTAGEM;
    }

    /** Lê só o começo de conteudo_completo, e só quando não há objetivo (o resumo usa até 1500 caracteres). */
    private function expressaoTrechoConteudo(): string
    {
        return "CASE WHEN objetivo IS NULL OR objetivo = '' THEN SUBSTR(conteudo_completo, 1, "
            . self::TAMANHO_TRECHO_CONTEUDO . ') ELSE NULL END AS conteudo_trecho';
    }

    /**
     * Carrega as colunas enxutas dos editais que passaram pelos filtros do banco, aplica as regras
     * textuais e de compatibilidade e ordena.
     *
     * @return Collection<int, array{edital: Edital, match: int}>
     */
    private function filtrarOrdenarEmPhp(Builder $consulta, array $params, ?Startup $startup, bool $completo): Collection
    {
        $colunas = $this->colunas($completo);
        $precisaDocumentos = $params['busca'] !== '';
        if ($precisaDocumentos && !in_array('documentos', $colunas, true)) {
            $colunas[] = 'documentos';
        }

        $editais = $consulta
            ->select($colunas)
            ->selectRaw($this->expressaoTrechoConteudo())
            ->orderBy('id')
            ->get();

        $palavras = $params['busca'] !== ''
            ? preg_split('/\s+/u', $this->normalizarTexto($params['busca']), -1, PREG_SPLIT_NO_EMPTY)
            : [];

        $itens = $editais
            ->map(fn (Edital $e) => ['edital' => $e, 'match' => $this->calcularScoreMatch($e, $startup)])
            ->filter(function (array $item) use ($params, $palavras) {
                $edital = $item['edital'];

                if ($palavras && !$this->correspondeAosTermos($edital, $palavras)) {
                    return false;
                }
                if ($params['match_minimo'] > 0 && $item['match'] < $params['match_minimo']) {
                    return false;
                }
                if ($params['abrangencia'] !== '' && !$this->correspondeAbrangencia($edital, $params['abrangencia'])) {
                    return false;
                }
                if ($params['perfil'] !== '' && !$this->correspondePerfil($edital, $params['perfil'])) {
                    return false;
                }

                return true;
            })
            ->values()
            ->all();

        // usort não é estável no PHP antigo: o id desempata, como a ordem original do array no front
        $ordenacao = $params['ordenacao'];
        if ($ordenacao !== null) {
            usort($itens, function (array $a, array $b) use ($ordenacao) {
                $resultado = $this->compararItens($a, $b, $ordenacao);
                return $resultado !== 0 ? $resultado : $a['edital']->id <=> $b['edital']->id;
            });
        }

        return collect($itens);
    }

    private function compararItens(array $a, array $b, string $ordenacao): int
    {
        $ea = $a['edital'];
        $eb = $b['edital'];

        return match ($ordenacao) {
            'prazo_asc' => ($this->diaDoPrazo($ea) ?? PHP_INT_MAX) <=> ($this->diaDoPrazo($eb) ?? PHP_INT_MAX),
            'orcamento_desc' => (float) ($eb->max_budget ?? 0) <=> (float) ($ea->max_budget ?? 0),
            'titulo_asc' => [$this->normalizarTexto($ea->title ?? ''), (string) $ea->title]
                <=> [$this->normalizarTexto($eb->title ?? ''), (string) $eb->title],
            default => $b['match'] <=> $a['match'],
        };
    }

    /** Dia do prazo (AAAAMMDD) como o front ordenava: sem prazo ou ano < 2000 conta como "sem data". */
    private function diaDoPrazo(Edital $edital): ?int
    {
        if (empty($edital->deadline)) {
            return null;
        }
        try {
            $data = Carbon::parse($edital->deadline);
        } catch (\Throwable $e) {
            return null;
        }

        return $data->year < 2000 ? null : (int) $data->format('Ymd');
    }

    /**
     * Contagem do catálogo inteiro por agência (mesma regra do front: primeira sigla contida na fonte).
     *
     * @return array<string, int>
     */
    private function contarPorFonte(): array
    {
        $contagem = array_fill_keys(self::AGENCIAS, 0);

        $porFonte = Edital::query()
            ->select('fonte', DB::raw('COUNT(*) as total'))
            ->groupBy('fonte')
            ->pluck('total', 'fonte');

        foreach ($porFonte as $fonte => $total) {
            $fonteMaiuscula = strtoupper((string) $fonte);
            foreach (self::AGENCIAS as $sigla) {
                if (str_contains($fonteMaiuscula, $sigla)) {
                    $contagem[$sigla] += (int) $total;
                    break;
                }
            }
        }

        return $contagem;
    }

    /* ------------------------------------------------------------------ */
    /* Regras portadas do front                                            */
    /* ------------------------------------------------------------------ */

    public function normalizarTexto(string $valor): string
    {
        return trim(strtr(mb_strtolower($valor, 'UTF-8'), self::MAPA_ACENTOS));
    }

    /** editalCorrespondeATermo(): todas as palavras precisam aparecer no índice do edital. */
    private function correspondeAosTermos(Edital $edital, array $palavras): bool
    {
        $org = $edital->fonte ?? 'FINEP';
        $orgMaiuscula = strtoupper($org);
        $regiao = $edital->regiao ?? 'Nacional';
        $regiaoMaiuscula = strtoupper($regiao);

        $documentos = is_array($edital->documentos) ? $edital->documentos : [];
        $textoDocumentos = implode(' ', array_map(
            fn ($doc) => is_array($doc) ? (string) ($doc['titulo'] ?? '') : '',
            $documentos
        ));

        $sinonimos = [];
        $regras = [
            ['FAPEMIG', 'MG', 'minas gerais mg estadual'],
            ['FAPESC', 'SC', 'santa catarina sc estadual'],
            ['FAPESP', 'SP', 'sao paulo sp estadual'],
            ['FAPERJ', 'RJ', 'rio de janeiro rj estadual'],
            ['FAPERGS', 'RS', 'rio grande do sul rs gaucho estadual'],
            ['FAPEMAT', 'MT', 'mato grosso mt cuiaba centro oeste estadual'],
            ['FAPEG', 'GO', 'goias goiás go goiania goiânia centro oeste fapeg estadual'],
            ['FAPDF', 'DF', 'distrito federal df brasilia brasília centro oeste fapdf capital federal estadual'],
        ];
        foreach ($regras as [$sigla, $uf, $texto]) {
            if (str_contains($orgMaiuscula, $sigla) || $regiaoMaiuscula === $uf) {
                $sinonimos[] = $texto;
            }
        }

        $indice = $this->normalizarTexto(implode(' ', [
            $edital->title,
            $org,
            $this->objetivoFormatado($edital),
            $edital->publico ?? 'Startup / Empresa / Pesquisador',
            $regiao,
            'Multisetorial',
            $edital->ai_trl ?? 'Geral',
            'Não especificado',
            $textoDocumentos,
            implode(' ', $sinonimos),
        ]));

        foreach ($palavras as $palavra) {
            if (!str_contains($indice, $palavra)) {
                return false;
            }
        }

        return true;
    }

    private function correspondeAbrangencia(Edital $edital, string $abrangencia): bool
    {
        $regiao = $this->normalizarTexto($edital->regiao ?? 'Nacional');
        $org = strtoupper($edital->fonte ?? 'FINEP');
        $contem = fn (string ...$termos) => array_reduce($termos, fn ($achou, $t) => $achou || str_contains($regiao, $t), false);
        $orgContem = fn (string ...$siglas) => array_reduce($siglas, fn ($achou, $s) => $achou || str_contains($org, $s), false);

        return match ($abrangencia) {
            'mg' => $regiao === 'mg' || $contem('minas gerais') || $orgContem('FAPEMIG'),
            'mt' => $regiao === 'mt' || $contem('mato grosso') || $orgContem('FAPEMAT'),
            'go' => $regiao === 'go' || $contem('goias') || $orgContem('FAPEG'),
            'df' => $regiao === 'df' || $contem('distrito federal', 'brasilia') || $orgContem('FAPDF'),
            'centro-oeste' => in_array($regiao, ['go', 'df', 'mt', 'ms'], true)
                || $contem('goias', 'distrito federal', 'brasilia', 'mato grosso', 'centro-oeste')
                || $orgContem('FAPEG', 'FAPDF', 'FAPEMAT'),
            'estadual' => $contem('estadual')
                || in_array($regiao, ['mg', 'sp', 'sc', 'rj', 'rs', 'mt', 'go', 'df'], true)
                || $orgContem('FAPEMIG', 'FAPESC', 'FAPESP', 'FAPERJ', 'FAPERGS', 'FAPEMAT', 'FAPEG', 'FAPDF'),
            default => str_contains($regiao, $abrangencia),
        };
    }

    private function correspondePerfil(Edital $edital, string $perfil): bool
    {
        $ctx = mb_strtolower(
            ($edital->title ?? '') . ' '
            . ($edital->publico ?? 'Startup / Empresa / Pesquisador') . ' '
            . $this->objetivoFormatado($edital),
            'UTF-8'
        );
        $tem = fn (string ...$termos) => array_reduce($termos, fn ($achou, $t) => $achou || str_contains($ctx, $t), false);

        return match ($perfil) {
            'empresa_sozinha' => !(($tem('obrigatoriamente', 'apenas')) && $tem('ict', 'pesquisador'))
                && $tem('empresa', 'startup', 'sociedade', 'pdi'),
            'pesquisador_empresa' => $tem('inova talentos', 'pesquisador na empresa', 'fixação de doutor', 'rhae', 'atracao', 'atração')
                || ($tem('bolsa') && $tem('empresa')),
            'apenas_pesquisador' => $tem('pesquisador visitante', 'bolsa nota 10', 'recém-doutor', 'recém doutor', 'apenas ict', 'somente pesquisador')
                || ($tem('pesquisador') && !$tem('empresa') && !$tem('startup')),
            'consorcio' => $tem('consórcio', 'consorcio', 'cooperação internacional', 'eureka', 'chamada bilateral', 'parceria obrigatória'),
            default => true,
        };
    }

    /* ------------------------------------------------------------------ */
    /* Formatação                                                          */
    /* ------------------------------------------------------------------ */

    private function objetivoFormatado(Edital $edital): string
    {
        if (!empty($edital->objetivo)) {
            return $edital->objetivo;
        }
        $trecho = $edital->getAttribute('conteudo_trecho');
        if (!empty($trecho)) {
            return mb_substr(strip_tags($trecho), 0, 1500) . '...';
        }

        return 'Sem descrição para exibir no resumo.';
    }

    private function formatarData($dataBruta): string
    {
        if (empty($dataBruta)) {
            return '--';
        }
        try {
            $data = Carbon::parse($dataBruta);
            // Epoch 1970 ou ano inválido (< 2000) é descartado
            if ($data->year < 2000) {
                return 'Fluxo contínuo';
            }
            return $data->format('d/m/Y') . ' às ' . $data->format('H:i');
        } catch (\Throwable $e) {
            return '--';
        }
    }

    private function prazoFormatado(Edital $edital): string
    {
        $prazo = $this->formatarData($edital->deadline);
        return ($prazo === '--' || $prazo === 'Fluxo contínuo') ? 'Fluxo contínuo' : $prazo;
    }

    private function orcamentoFormatado(Edital $edital): string
    {
        return $edital->max_budget ? 'R$ ' . number_format($edital->max_budget, 2, ',', '.') : 'A definir';
    }

    /** Calcula o status real do edital validando se a data de entrega já venceu. */
    private function resolverStatusPrazo(Edital $edital): array
    {
        $isPast = false;
        if (!empty($edital->deadline)) {
            try {
                $dtPrazo = Carbon::parse($edital->deadline);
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
        if ($isPast || $statusManualEncerrado) {
            return ['Encerrado', 'badge-encerrado'];
        }

        return ['Aberto', 'badge-aberto'];
    }

    /** Só o que o card do Radar usa. */
    private function formatarItemListagem(Edital $edital, int $match, bool $favorito): array
    {
        $objetivo = $this->objetivoFormatado($edital);
        [$statusTexto, $statusClasse] = $this->resolverStatusPrazo($edital);

        return [
            'id' => $edital->id,
            'name' => $edital->title,
            'org' => $edital->fonte ?? 'FINEP',
            'budget' => $this->orcamentoFormatado($edital),
            'deadline' => $this->prazoFormatado($edital),
            'status' => $statusTexto,
            'statusClass' => $statusClasse,
            'match' => $match,
            'target' => $edital->publico ?? 'Startup / Empresa / Pesquisador',
            'region' => $edital->regiao ?? 'Nacional',
            'resumo' => mb_strlen($objetivo) > self::TAMANHO_RESUMO
                ? rtrim(mb_substr($objetivo, 0, self::TAMANHO_RESUMO)) . '…'
                : $objetivo,
            'favorite' => $favorito,
        ];
    }

    /** Formato antigo, com todos os campos (detalhe e chamadas sem paginação). */
    private function formatarItemCompleto(Edital $edital, int $match, bool $favorito): array
    {
        $prazo = $this->prazoFormatado($edital);
        [$statusTexto, $statusClasse] = $this->resolverStatusPrazo($edital);

        return [
            'id' => $edital->id,
            'name' => $edital->title,
            'org' => $edital->fonte ?? 'FINEP',
            'budget' => $this->orcamentoFormatado($edital),
            'deadline' => $prazo,
            'status' => $statusTexto,
            'statusClass' => $statusClasse,
            'match' => $match,
            'target' => $edital->publico ?? 'Startup / Empresa / Pesquisador',
            'region' => $edital->regiao ?? 'Nacional',
            'objetivo' => $this->objetivoFormatado($edital),
            'documentos' => $edital->documentos ?? [],
            'trl' => $edital->ai_trl ?? 'Geral',
            'nicho' => 'Multisetorial',
            'faturamento' => 'Não especificado',
            'openDate' => $this->formatarData($edital->open_date),
            'closeDate' => $prazo,
            'resultDate' => $this->formatarData($edital->result_date),
            'url' => $edital->source_url ?? '#',
            'favorite' => $favorito,
            'diagnosis' => !empty($edital->ai_diagnosis)
                ? $edital->ai_diagnosis
                : [['type' => 'info', 'text' => 'Edital Cadastrado - Dados Pré-Formatados']],
        ];
    }

    /* ------------------------------------------------------------------ */
    /* Compatibilidade                                                     */
    /* ------------------------------------------------------------------ */

    /**
     * Percentual de compatibilidade (Match) entre o edital e a startup selecionada.
     * Mesma regra que estava em EditalController::calcularScoreMatch.
     */
    public function calcularScoreMatch(Edital $edital, ?Startup $startup): int
    {
        $base = (int) ($edital->ai_match ?? 0);

        if (!$startup) {
            if ($base > 0) {
                return $base;
            }
            // Score base determinístico do edital quando não há startup filtrada
            $scoreEdital = 50 + ($edital->id % 15);
            if ($edital->max_budget > 0) $scoreEdital += 10;
            if (!empty($edital->deadline)) $scoreEdital += 8;
            return min(92, $scoreEdital);
        }

        // Aderência semântica (Nicho + Pitch + Porte + Estado + Orçamento)
        $score = 45 + (($edital->id * 7 + $startup->id * 3) % 12);

        $textoEdital = mb_strtolower(
            ($edital->title ?? '') . ' ' .
            ($edital->objetivo ?? '') . ' ' .
            ($edital->ai_nicho ?? '') . ' ' .
            ' ' . // "nicho" não é coluna de editals: a regra antiga somava aqui um valor sempre vazio
            ($edital->publico ?? '')
        );

        $matchesPalavras = 0;
        foreach ($this->palavrasDaStartup($startup) as $palavra) {
            if (str_contains($textoEdital, $palavra)) {
                $matchesPalavras++;
            }
        }

        // Bônus por afinidade semântica de palavras-chave (até +28 pontos)
        $score += min(28, $matchesPalavras * 9);

        // Bônus por elegibilidade de porte/público (+10 pontos)
        $publico = mb_strtolower($edital->publico ?? '');
        $porte = mb_strtolower($startup->porte ?? '');
        if (
            str_contains($publico, 'startup') ||
            str_contains($publico, 'empresa') ||
            str_contains($publico, 'ict') ||
            str_contains($publico, 'pesquisa') ||
            (!empty($porte) && str_contains($publico, $porte))
        ) {
            $score += 10;
        }

        // Bônus por abrangência regional ou agência do mesmo estado (+8 pontos)
        $uf = strtoupper(trim($startup->estado ?? ''));
        $fonte = strtoupper($edital->fonte ?? '');
        if ($fonte === 'FINEP' || ($uf === 'SC' && $fonte === 'FAPESC') || ($uf === 'SP' && $fonte === 'FAPESP') || ($uf === 'MG' && $fonte === 'FAPEMIG') || ($uf === 'RJ' && $fonte === 'FAPERJ') || ($uf === 'RS' && $fonte === 'FAPERGS') || ($uf === 'GO' && $fonte === 'FAPEG') || ($uf === 'DF' && $fonte === 'FAPDF') || ($uf === 'MT' && $fonte === 'FAPEMAT')) {
            $score += 8;
        }

        // Bônus por orçamento explícito (+5 pontos)
        if ($edital->max_budget > 0) {
            $score += 5;
        }

        // Edital já encerrado perde prioridade frente aos abertos
        if (!empty($edital->deadline)) {
            try {
                if (Carbon::parse($edital->deadline)->isPast()) {
                    $score = max(35, $score - 15);
                }
            } catch (\Throwable $e) {}
        }

        return min(98, max(35, $score));
    }

    /** Palavras-chave (>= 4 letras) da startup, calculadas uma vez por startup e requisição. */
    private array $cachePalavrasStartup = [];

    private function palavrasDaStartup(Startup $startup): array
    {
        if (isset($this->cachePalavrasStartup[$startup->id])) {
            return $this->cachePalavrasStartup[$startup->id];
        }

        $textoStartup = mb_strtolower(
            ($startup->nicho_atuacao ?? '') . ' ' .
            ($startup->pitch ?? '') . ' ' .
            ($startup->nome_fantasia ?? '') . ' ' .
            ($startup->razao_social ?? '')
        );

        $palavras = array_values(array_unique(array_filter(
            preg_split('/[\s,;\-\/\.\(\)]+/u', $textoStartup),
            fn ($p) => mb_strlen($p) >= 4 && !in_array($p, ['para', 'como', 'mais', 'pela', 'pelo', 'seus', 'suas', 'ltda', 'eireli', 'centro'])
        )));

        return $this->cachePalavrasStartup[$startup->id] = $palavras;
    }
}
