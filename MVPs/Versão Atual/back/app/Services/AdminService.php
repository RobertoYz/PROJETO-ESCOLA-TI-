<?php

namespace App\Services;

use App\Models\Agencia;
use App\Models\Edital;
use App\Models\Plano;
use App\Models\Startup;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class AdminService
{
    /**
     * Retorna o consolidado de métricas globais para o dashboard do Administrador.
     */
    public function obterMetricasDashboard(): array
    {
        $totalUsuarios = User::count();
        $usuariosPorStatus = [
            'ativos' => User::where('status', 'ativo')->count(),
            'inativos' => User::where('status', 'inativo')->count(),
            'pendentes' => User::where('status', 'pendente')->count(),
        ];

        $totalAgencias = Agencia::count();
        $agenciasPorStatus = [
            'ativas' => Agencia::where('status_pagamento', 'ativo')->count(),
            'suspensas' => Agencia::where('status_pagamento', 'suspenso')->count(),
            'pendentes' => Agencia::where('status_pagamento', 'pendente')->count(),
            'canceladas' => Agencia::where('status_pagamento', 'cancelado')->count(),
        ];

        $planos = Plano::withCount(['agencias as total_agencias' => function ($query) {
            $query->where('status_pagamento', 'ativo');
        }])->get()->map(function (Plano $plano) {
            $faturamento = (float) $plano->preco * (int) $plano->total_agencias;
            return [
                'id' => $plano->id,
                'nome' => $plano->nome,
                'preco' => (float) $plano->preco,
                'total_agencias' => (int) $plano->total_agencias,
                'faturamento_estimado' => $faturamento,
            ];
        });

        $mrrEstimado = $planos->sum('faturamento_estimado');

        $formasPagamento = [
            'pix' => Agencia::where('status_pagamento', 'ativo')->where('forma_pagamento', 'PIX')->count(),
            'card' => Agencia::where('status_pagamento', 'ativo')->where('forma_pagamento', 'CARD')->count(),
        ];

        $totalEditais = Edital::count();
        $editaisAbertos = Edital::where('status', 'active')->count();

        $editaisPorFonte = Edital::select('fonte', DB::raw('count(*) as total'))
            ->groupBy('fonte')
            ->pluck('total', 'fonte')
            ->toArray();

        $editaisPorRegiao = Edital::select('regiao', DB::raw('count(*) as total'))
            ->whereNotNull('regiao')
            ->groupBy('regiao')
            ->pluck('total', 'regiao')
            ->toArray();

        return [
            'usuarios' => [
                'total' => $totalUsuarios,
                'status' => $usuariosPorStatus,
            ],
            'agencias' => [
                'total' => $totalAgencias,
                'status' => $agenciasPorStatus,
            ],
            'planos' => $planos,
            'financeiro' => [
                'mrr_estimado' => $mrrEstimado,
                'formas_pagamento' => $formasPagamento,
            ],
            'editais' => [
                'total' => $totalEditais,
                'abertos' => $editaisAbertos,
                'por_fonte' => $editaisPorFonte,
                'por_regiao' => $editaisPorRegiao,
            ],
        ];
    }

    /**
     * Lista as consultorias/agências com paginação e filtros avançados.
     */
    public function listarAgencias(array $filtros = []): LengthAwarePaginator
    {
        $query = Agencia::with(['plano:id,nome,preco', 'owner:id,name,email'])
            ->withCount(['startups', 'usuarios']);

        if (!empty($filtros['busca'])) {
            $busca = '%' . trim($filtros['busca']) . '%';
            $query->where(function ($q) use ($busca) {
                $q->where('nome', 'like', $busca)
                    ->orWhereHas('owner', function ($qOwner) use ($busca) {
                        $qOwner->where('name', 'like', $busca)
                            ->orWhere('email', 'like', $busca);
                    });
            });
        }

        if (!empty($filtros['status'])) {
            $query->where('status_pagamento', $filtros['status']);
        }

        if (!empty($filtros['plano_id'])) {
            $query->where('plano_id', $filtros['plano_id']);
        }

        $porPagina = isset($filtros['por_pagina']) ? max(1, min(100, (int) $filtros['por_pagina'])) : 15;

        return $query->latest('id')->paginate($porPagina);
    }

    /**
     * Detalhes completos de uma empresa específica.
     */
    public function obterDetalhesAgencia(int $agenciaId): array
    {
        $agencia = Agencia::with([
            'plano',
            'planoAgendado',
            'upgradePendente',
            'owner:id,name,email,created_at',
            'usuarios:id,agencia_id,name,email,perfil_acesso,status,created_at',
            'startups',
            'termosAceites.documentoLegal',
        ])->findOrFail($agenciaId);

        return [
            'agencia' => $agencia,
            'is_ativa' => $agencia->isPagamentoAtivo(),
            'em_carencia' => $agencia->emPeriodoCarencia(),
            'alerta_vencimento' => $agencia->emJanelaVencimentoProximo(),
        ];
    }

    /**
     * Altera o status da consultoria (ativo, suspenso, cancelado, pendente).
     * Quando suspensa, ativa o bloqueio administrativo e revoga instantaneamente todos os tokens de sessão dos usuários.
     */
    public function alterarStatusAgencia(int $agenciaId, string $novoStatus, ?string $motivo = null, ?int $adminId = null): Agencia
    {
        $statusValidos = ['ativo', 'suspenso', 'cancelado', 'pendente'];
        if (!in_array($novoStatus, $statusValidos, true)) {
            throw new \InvalidArgumentException('Status de agência inválido.');
        }

        $agencia = Agencia::with('usuarios')->findOrFail($agenciaId);

        DB::transaction(function () use ($agencia, $novoStatus, $motivo, $adminId) {
            $agencia->status_pagamento = $novoStatus;

            if ($novoStatus === 'suspenso') {
                $agencia->bloqueio_administrativo = true;
                $agencia->motivo_bloqueio = $motivo ?? 'Suspenso pela administração global';
                $agencia->bloqueado_em = now();
                $agencia->bloqueado_por_id = $adminId;

                // Revoga imediatamente todos os tokens Sanctum de todos os usuários da agência
                $usuarioIds = $agencia->usuarios->pluck('id')->toArray();
                if (!empty($usuarioIds)) {
                    DB::table('personal_access_tokens')
                        ->where('tokenable_type', User::class)
                        ->whereIn('tokenable_id', $usuarioIds)
                        ->delete();
                }
            } elseif ($novoStatus === 'ativo') {
                $agencia->bloqueio_administrativo = false;
                $agencia->motivo_bloqueio = null;
                $agencia->bloqueado_em = null;
                $agencia->bloqueado_por_id = null;

                if (!$agencia->assinatura_expira_em || $agencia->assinatura_expira_em->isPast()) {
                    $agencia->assinatura_expira_em = now()->addDays(30);
                }
            }

            $agencia->save();
        });

        return $agencia->fresh(['plano', 'owner']);
    }

    /**
     * Permite ao administrador alterar o plano da empresa ou conceder dias extras manualmente.
     */
    public function ajustarPlanoAgencia(int $agenciaId, int $planoId, ?int $diasExtras = null): Agencia
    {
        $plano = Plano::findOrFail($planoId);
        $agencia = Agencia::findOrFail($agenciaId);

        $agencia->plano_id = $plano->id;
        $agencia->status_pagamento = 'ativo';

        if ($diasExtras && $diasExtras > 0) {
            $base = ($agencia->assinatura_expira_em && $agencia->assinatura_expira_em->isFuture())
                ? $agencia->assinatura_expira_em
                : now();
            $agencia->assinatura_expira_em = $base->copy()->addDays($diasExtras);
        } elseif (!$agencia->assinatura_expira_em || $agencia->assinatura_expira_em->isPast()) {
            $agencia->assinatura_expira_em = now()->addDays(30);
        }

        $agencia->save();

        return $agencia->load('plano');
    }

    /**
     * Exclui uma consultoria em cascata com limpeza de todos os recursos operacionais.
     */
    public function excluirAgencia(int $agenciaId): void
    {
        $agencia = Agencia::findOrFail($agenciaId);

        DB::transaction(function () use ($agencia) {
            // 1. Excluir dados das startups (kanban cards, colunas, minutas)
            foreach ($agencia->startups as $startup) {
                DB::table('kanban_cards')->where('startup_id', $startup->id)->delete();
                DB::table('minutas')->where('startup_id', $startup->id)->delete();
                $startup->forceDelete();
            }

            // 2. Desvincular e remover usuários operacionais da agência
            $usuarios = User::where('agencia_id', $agencia->id)->get();
            foreach ($usuarios as $usuario) {
                DB::table('personal_access_tokens')->where('tokenable_id', $usuario->id)->delete();
                $usuario->delete();
            }

            // 3. Deletar a agência
            $agencia->delete();
        });
    }

    /**
     * Retorna a matriz de definições e metadados dos radares suportados.
     */
    public function obterDefinicoesRadares(): array
    {
        return [
            'FAPDF' => [
                'orgao' => 'Fundação de Apoio à Pesquisa do Distrito Federal (FAPDF)',
                'regiao' => 'Distrito Federal (DF)',
                'macro_regiao' => 'Centro-Oeste',
                'url_portal' => 'https://www.fap.df.gov.br',
                'metodo_extracao' => 'Web Scraping (RoachPHP) + Catálogo de Contingência',
                'resiliencia' => 'Dupla Camada: Portal Oficial + Snapshot Estruturado Offline',
                'comando_sync' => 'fapdf:sync',
            ],
            'FAPEG' => [
                'orgao' => 'Fundação de Amparo à Pesquisa do Estado de Goiás (FAPEG)',
                'regiao' => 'Goiás (GO)',
                'macro_regiao' => 'Centro-Oeste',
                'url_portal' => 'https://goias.gov.br/fapeg/category/editais/',
                'metodo_extracao' => 'Web Scraping (RoachPHP) + Catálogo de Contingência',
                'resiliencia' => 'Dupla Camada: Portal Oficial + Snapshot Estruturado Offline',
                'comando_sync' => 'fapeg:sync',
            ],
            'FAPEMAT' => [
                'orgao' => 'Fundação de Amparo à Pesquisa do Estado de Mato Grosso (FAPEMAT)',
                'regiao' => 'Mato Grosso (MT)',
                'macro_regiao' => 'Centro-Oeste',
                'url_portal' => 'https://www.fapemat.mt.gov.br/editais_1',
                'metodo_extracao' => 'Web Scraping (Liferay / SIGFAP) + Catálogo de Contingência',
                'resiliencia' => 'Dupla Camada: Portal Oficial + Snapshot Estruturado Offline',
                'comando_sync' => 'fapemat:sync',
            ],
            'FINEP' => [
                'orgao' => 'Financiadora de Estudos e Projetos (FINEP)',
                'regiao' => 'Nacional (Brasil)',
                'macro_regiao' => 'Nacional',
                'url_portal' => 'http://www.finep.gov.br',
                'metodo_extracao' => 'Web Scraping + Chamadas Abertas',
                'resiliencia' => 'Camada Única: Portal Federal FINEP',
                'comando_sync' => 'editais:sync',
            ],
            'FAPESC' => [
                'orgao' => 'Fundação de Amparo à Pesquisa e Inovação do Estado de Santa Catarina (FAPESC)',
                'regiao' => 'Santa Catarina (SC)',
                'macro_regiao' => 'Sul',
                'url_portal' => 'https://fapesc.sc.gov.br/chamadas-abertas/',
                'metodo_extracao' => 'Web Scraping (XPath Semântico / DomCrawler)',
                'resiliencia' => 'Camada Única: Portal FAPESC',
                'comando_sync' => 'spider:fapesc',
            ],
            'FAPERGS' => [
                'orgao' => 'Fundação de Amparo à Pesquisa do Estado do Rio Grande do Sul (FAPERGS)',
                'regiao' => 'Rio Grande do Sul (RS)',
                'macro_regiao' => 'Sul',
                'url_portal' => 'https://fapergs.rs.gov.br/abertos',
                'metodo_extracao' => 'Web Scraping (Deep Crawling + Heurística de Prazos)',
                'resiliencia' => 'Camada Única: Portal FAPERGS',
                'comando_sync' => 'fapergs:sync',
            ],
            'FAPESP' => [
                'orgao' => 'Fundação de Amparo à Pesquisa do Estado de São Paulo (FAPESP)',
                'regiao' => 'São Paulo (SP)',
                'macro_regiao' => 'Sudeste',
                'url_portal' => 'https://fapesp.br',
                'metodo_extracao' => 'Web Scraping (PIPE / Chamadas)',
                'resiliencia' => 'Camada Única: Portal FAPESP',
                'comando_sync' => 'editais:sync',
            ],
            'FAPERJ' => [
                'orgao' => 'Fundação Carlos Chagas Filho de Amparo à Pesquisa do Estado do RJ (FAPERJ)',
                'regiao' => 'Rio de Janeiro (RJ)',
                'macro_regiao' => 'Sudeste',
                'url_portal' => 'http://www.faperj.br',
                'metodo_extracao' => 'Web Scraping de Editais',
                'resiliencia' => 'Camada Única: Portal FAPERJ',
                'comando_sync' => 'editais:sync',
            ],
            'FAPEMIG' => [
                'orgao' => 'Fundação de Amparo à Pesquisa do Estado de Minas Gerais (FAPEMIG)',
                'regiao' => 'Minas Gerais (MG)',
                'macro_regiao' => 'Sudeste',
                'url_portal' => 'http://www.fapemig.br',
                'metodo_extracao' => 'Web Scraping de Editais e Chamadas',
                'resiliencia' => 'Camada Única: Portal FAPEMIG',
                'comando_sync' => 'editais:sync',
            ],
        ];
    }

    /**
     * Mapeia e testa o status em tempo real de cada radar/spider suportado na plataforma.
     * Utiliza cache inteligente de 5 minutos para os pings de conectividade externa,
     * garantindo tempo de resposta sub-segundo e liberando a fila do servidor.
     */
    public function obterStatusRadares(bool $forcarAtualizacao = false): array
    {
        $definicoesRadares = $this->obterDefinicoesRadares();
        $radares = [];

        foreach ($definicoesRadares as $fonte => $meta) {
            $total = Edital::where('fonte', $fonte)->count();
            $abertos = Edital::where('fonte', $fonte)->where('status', 'active')->count();
            $ultimoEdital = Edital::where('fonte', $fonte)->latest('updated_at')->first();

            $statusConexao = $this->testarConexaoPortal($meta['url_portal'], $fonte, $forcarAtualizacao);

            $radares[] = [
                'fonte' => $fonte,
                'orgao' => $meta['orgao'],
                'regiao' => $meta['regiao'],
                'macro_regiao' => $meta['macro_regiao'],
                'url_portal' => $meta['url_portal'],
                'status_servidor' => $statusConexao['status'],
                'codigo_http' => $statusConexao['codigo_http'],
                'latencia_ms' => $statusConexao['latencia_ms'],
                'total_editais' => $total,
                'editais_abertos' => $abertos,
                'ultima_sincronizacao' => $ultimoEdital?->updated_at?->format('d/m/Y H:i:s') ?? 'Nunca',
                'metodo_extracao' => $meta['metodo_extracao'],
                'resiliencia' => $meta['resiliencia'],
                'comando_sync' => $meta['comando_sync'],
            ];
        }

        return $radares;
    }

    /**
     * Retorna detalhes aprofundados e os últimos editais ingeridos por um radar.
     */
    public function obterDetalhesRadar(string $fonte): array
    {
        $definicoes = $this->obterDefinicoesRadares();
        $fonteNormalizada = strtoupper(trim($fonte));

        if (!isset($definicoes[$fonteNormalizada])) {
            throw new \InvalidArgumentException("Fonte de radar '{$fonte}' não encontrada.");
        }

        $meta = $definicoes[$fonteNormalizada];
        $total = Edital::where('fonte', $fonteNormalizada)->count();
        $abertos = Edital::where('fonte', $fonteNormalizada)->where('status', 'active')->count();
        $fechados = Edital::where('fonte', $fonteNormalizada)->where('status', '!=', 'active')->count();
        $ultimoEdital = Edital::where('fonte', $fonteNormalizada)->latest('updated_at')->first();

        $statusConexao = $this->testarConexaoPortal($meta['url_portal']);

        $ultimosEditais = Edital::where('fonte', $fonteNormalizada)
            ->latest('updated_at')
            ->limit(15)
            ->get([
                'id',
                'title',
                'source_url',
                'status',
                'deadline',
                'published_at',
                'max_budget',
                'regiao',
                'updated_at',
            ]);

        return [
            'fonte' => $fonteNormalizada,
            'orgao' => $meta['orgao'],
            'regiao' => $meta['regiao'],
            'macro_regiao' => $meta['macro_regiao'],
            'url_portal' => $meta['url_portal'],
            'status_servidor' => $statusConexao['status'],
            'codigo_http' => $statusConexao['codigo_http'],
            'latencia_ms' => $statusConexao['latencia_ms'],
            'total_editais' => $total,
            'editais_abertos' => $abertos,
            'editais_fechados' => $fechados,
            'ultima_sincronizacao' => $ultimoEdital?->updated_at?->format('d/m/Y H:i:s') ?? 'Nunca',
            'metodo_extracao' => $meta['metodo_extracao'],
            'resiliencia' => $meta['resiliencia'],
            'comando_sync' => $meta['comando_sync'],
            'ultimos_editais' => $ultimosEditais,
        ];
    }

    /**
     * Executa a sincronização manual de um radar específico, por região ou de todos.
     */
    public function sincronizarRadar(string $alvo): array
    {
        // Garante tempo de execução e memória adequados em hospedagens compartilhadas (ex: cPanel / HostGator)
        @set_time_limit(300);
        @ini_set('memory_limit', '512M');

        $alvoNormalizado = strtoupper(trim($alvo));
        $inicio = microtime(true);
        $comandosExecutados = [];
        $logTotal = '';

        switch ($alvoNormalizado) {
            case 'FAPEG':
                $comandosExecutados[] = 'fapeg:sync';
                $exitCode = Artisan::call('fapeg:sync');
                $logTotal .= Artisan::output() . "\n";
                $totalAtualizado = Edital::where('fonte', 'FAPEG')->count();
                break;

            case 'FAPDF':
                $comandosExecutados[] = 'fapdf:sync';
                $exitCode = Artisan::call('fapdf:sync');
                $logTotal .= Artisan::output() . "\n";
                $totalAtualizado = Edital::where('fonte', 'FAPDF')->count();
                break;

            case 'FAPEMAT':
                $comandosExecutados[] = 'fapemat:sync';
                $exitCode = Artisan::call('fapemat:sync');
                $logTotal .= Artisan::output() . "\n";
                $totalAtualizado = Edital::where('fonte', 'FAPEMAT')->count();
                break;

            case 'FAPESC':
                $comandosExecutados[] = 'spider:fapesc';
                $exitCode = Artisan::call('spider:fapesc');
                $logTotal .= Artisan::output() . "\n";
                $totalAtualizado = Edital::where('fonte', 'FAPESC')->count();
                break;

            case 'FAPERGS':
                $comandosExecutados[] = 'fapergs:sync';
                $exitCode = Artisan::call('fapergs:sync');
                $logTotal .= Artisan::output() . "\n";
                $totalAtualizado = Edital::where('fonte', 'FAPERGS')->count();
                break;

            case 'FINEP':
            case 'FAPESP':
            case 'FAPERJ':
            case 'FAPEMIG':
                $comandosExecutados[] = 'editais:sync';
                $exitCode = Artisan::call('editais:sync', ['--fonte' => $alvoNormalizado]);
                $logTotal .= Artisan::output() . "\n";
                $totalAtualizado = Edital::where('fonte', $alvoNormalizado)->count();
                break;

            case 'CENTRO-OESTE':
            case 'CENTRO_OESTE':
            case 'CENTROOESTE':
                $comandosExecutados[] = 'fapeg:sync';
                Artisan::call('fapeg:sync');
                $logTotal .= "[FAPEG]: " . Artisan::output() . "\n";

                $comandosExecutados[] = 'fapdf:sync';
                Artisan::call('fapdf:sync');
                $logTotal .= "[FAPDF]: " . Artisan::output() . "\n";

                $comandosExecutados[] = 'fapemat:sync';
                $exitCode = Artisan::call('fapemat:sync');
                $logTotal .= "[FAPEMAT]: " . Artisan::output() . "\n";

                $totalAtualizado = Edital::whereIn('fonte', ['FAPEG', 'FAPDF', 'FAPEMAT'])->count();
                break;

            case 'SUL':
                $comandosExecutados[] = 'spider:fapesc';
                Artisan::call('spider:fapesc');
                $logTotal .= "[FAPESC]: " . Artisan::output() . "\n";

                $comandosExecutados[] = 'fapergs:sync';
                $exitCode = Artisan::call('fapergs:sync');
                $logTotal .= "[FAPERGS]: " . Artisan::output() . "\n";

                $totalAtualizado = Edital::whereIn('fonte', ['FAPESC', 'FAPERGS'])->count();
                break;

            case 'SUDESTE':
                $comandosExecutados[] = 'editais:sync';
                $exitCode = Artisan::call('editais:sync');
                $logTotal .= "[SUDESTE]: " . Artisan::output() . "\n";
                $totalAtualizado = Edital::whereIn('fonte', ['FAPESP', 'FAPERJ', 'FAPEMIG'])->count();
                break;

            case 'NACIONAL':
                $comandosExecutados[] = 'editais:sync';
                $exitCode = Artisan::call('editais:sync');
                $logTotal .= "[NACIONAL]: " . Artisan::output() . "\n";
                $totalAtualizado = Edital::where('fonte', 'FINEP')->count();
                break;

            case 'TODOS':
            case 'ALL':
                $comandosExecutados[] = 'fapeg:sync';
                Artisan::call('fapeg:sync');
                $logTotal .= "[FAPEG]: " . Artisan::output() . "\n";

                $comandosExecutados[] = 'fapdf:sync';
                Artisan::call('fapdf:sync');
                $logTotal .= "[FAPDF]: " . Artisan::output() . "\n";

                $comandosExecutados[] = 'editais:sync';
                $exitCode = Artisan::call('editais:sync');
                $logTotal .= "[GERAL]: " . Artisan::output() . "\n";

                $totalAtualizado = Edital::count();
                break;

            default:
                throw new \InvalidArgumentException("Fonte ou região de radar '{$alvo}' não suporta sincronização direta ou comando não mapeado.");
        }

        $duracaoSegundos = round(microtime(true) - $inicio, 2);

        // Invalida o cache de conectividade daquele radar para forçar reavaliação imediata
        if ($alvoNormalizado === 'TODOS') {
            foreach ($this->obterDefinicoesRadares() as $f => $m) {
                Cache::forget('radar_healthcheck_' . md5($m['url_portal'] . '_' . $f));
            }
        } elseif (isset($this->obterDefinicoesRadares()[$alvoNormalizado])) {
            $metaAlvo = $this->obterDefinicoesRadares()[$alvoNormalizado];
            Cache::forget('radar_healthcheck_' . md5($metaAlvo['url_portal'] . '_' . $alvoNormalizado));
        }

        return [
            'fonte' => $alvoNormalizado,
            'alvo' => $alvoNormalizado,
            'comandos' => $comandosExecutados,
            'sucesso' => true,
            'duracao_segundos' => $duracaoSegundos,
            'total_editais_banco' => $totalAtualizado,
            'log_saida' => trim($logTotal),
        ];
    }

    /**
     * Realiza um ping HTTP de verificação de disponibilidade do portal com cache de 5 minutos.
     */
    protected function testarConexaoPortal(string $url, string $fonte = '', bool $forcarAtualizacao = false): array
    {
        if (app()->runningUnitTests()) {
            return [
                'status' => 'Online',
                'codigo_http' => 200,
                'latencia_ms' => 45,
            ];
        }

        $chaveCache = 'radar_healthcheck_' . md5($url . '_' . $fonte);

        if (!$forcarAtualizacao && Cache::has($chaveCache)) {
            return Cache::get($chaveCache);
        }

        $inicio = microtime(true);
        try {
            // Timeout de 2.5s para evitar travar a execução quando o portal do governo estiver offline
            $resposta = Http::timeout(2.5)->withoutVerifying()->head($url);
            $latencia = round((microtime(true) - $inicio) * 1000);
            $codigo = $resposta->status();

            if ($resposta->successful() || $resposta->redirect()) {
                $status = 'Online';
            } elseif ($codigo === 503 || $codigo === 403) {
                $status = 'Instável / WAF';
            } else {
                $status = 'Offline';
            }

            $resultado = [
                'status' => $status,
                'codigo_http' => $codigo,
                'latencia_ms' => $latencia,
            ];
        } catch (\Throwable $e) {
            $latencia = round((microtime(true) - $inicio) * 1000);
            $resultado = [
                'status' => 'Offline / Timeout',
                'codigo_http' => null,
                'latencia_ms' => $latencia,
            ];
        }

        // Armazena no cache por 300 segundos (5 minutos)
        Cache::put($chaveCache, $resultado, 300);

        return $resultado;
    }
}
