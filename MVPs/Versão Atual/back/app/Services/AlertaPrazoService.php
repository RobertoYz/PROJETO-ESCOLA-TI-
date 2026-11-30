<?php

namespace App\Services;

use App\Models\AlertaPrazo;
use App\Models\Edital;
use App\Models\KanbanCard;
use App\Models\Startup;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use App\Mail\MensagemAnjoNexusMail;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;

class AlertaPrazoService
{
    /**
     * RF-47 / EDTAN-171: Verifica editais com prazos críticos e gera/atualiza alertas idempotentes
     */
    public function verificarEGerarAlertasPrazos(
        User $user,
        ?Startup $startup = null,
        int $diasMaximos = 15,
        bool $enviarEmail = true
    ): array {
        $agora = Carbon::now();
        $limiteData = (clone $agora)->addDays($diasMaximos);

        // Busca editais com deadline definido que ainda estão ativos ou encerram em até $diasMaximos dias
        $editais = Edital::query()
            ->whereNotNull('deadline')
            ->where('deadline', '>=', (clone $agora)->subHours(12))
            ->where('deadline', '<=', $limiteData)
            ->get();

        $alertasGerados = [];

        foreach ($editais as $edital) {
            $dataLimite = Carbon::parse($edital->deadline);
            $segundosRestantes = $agora->diffInSeconds($dataLimite, false);
            
            // Calcula dias restantes arredondando para cima
            $diasRestantes = (int) max(0, ceil($segundosRestantes / 86400));

            if ($diasRestantes > $diasMaximos) {
                continue;
            }

            // Define nível de urgência baseado na proximidade do prazo
            if ($diasRestantes <= 3) {
                $urgencia = 'critico';
                $prefixoTitulo = '🚨 Prazo Crítico: ';
            } elseif ($diasRestantes <= 7) {
                $urgencia = 'urgente';
                $prefixoTitulo = '⚠️ Prazo Urgente: ';
            } else {
                $urgencia = 'atencao';
                $prefixoTitulo = '📅 Prazo Próximo: ';
            }

            $titulo = $prefixoTitulo . $edital->title;
            $dataFormatada = $dataLimite->format('d/m/Y \à\s H:i');

            if ($diasRestantes === 0) {
                $mensagem = "O edital '{$edital->title}' encerra HOJE ({$dataFormatada}). Conclua a submissão com urgência máxima!";
            } elseif ($diasRestantes === 1) {
                $mensagem = "Resta apenas 1 dia para o encerramento do edital '{$edital->title}' ({$dataFormatada}). Revise a proposta e documentos anexos.";
            } else {
                $mensagem = "Faltam {$diasRestantes} dias para o encerramento do edital '{$edital->title}' ({$dataFormatada}). Verifique requisitos e proposta.";
            }

            // Tenta identificar se há card no kanban atrelado a este edital
            $cardVinculado = null;
            if ($startup) {
                $cardVinculado = KanbanCard::where('edital_id', $edital->id)
                    ->where(function ($q) use ($startup) {
                        $q->where('startup_name', $startup->nome_fantasia)
                          ->orWhere('startup_name', $startup->razao_social);
                    })
                    ->first();
            }

            // Persiste de forma idempotente: um alerta por usuário + edital + urgência
            // IMPORTANTE: Não sobrescreve o campo 'lido' caso o usuário já tenha dispensado o alerta!
            $alertaExistente = AlertaPrazo::where('user_id', $user->id)
                ->where('edital_id', $edital->id)
                ->where('nivel_urgencia', $urgencia)
                ->first();

            if ($alertaExistente && $alertaExistente->lido) {
                // Usuário já leu/dispensou este alerta. Não incomoda novamente.
                continue;
            }

            $alerta = AlertaPrazo::updateOrCreate(
                [
                    'user_id' => $user->id,
                    'edital_id' => $edital->id,
                    'nivel_urgencia' => $urgencia,
                ],
                [
                    'startup_id' => $startup?->id,
                    'kanban_card_id' => $cardVinculado?->id,
                    'tipo_prazo' => 'submissao',
                    'data_limite' => $dataLimite,
                    'dias_restantes' => $diasRestantes,
                    'titulo' => $titulo,
                    'mensagem' => $mensagem,
                ]
            );

            // Dispara e-mail para prazos críticos ou urgentes caso ainda não tenha sido enviado
            if ($enviarEmail && !$alerta->email_enviado && in_array($urgencia, ['critico', 'urgente'])) {
                $this->enviarEmailAlertaPrazo($user, $alerta);
            }

            $alertasGerados[] = $alerta->load(['edital', 'startup', 'kanbanCard']);
        }

        return $alertasGerados;
    }

    /**
     * Envia e-mail de alerta de prazo crítico no layout padrão dos e-mails (emails.mensagem)
     */
    public function enviarEmailAlertaPrazo(User $user, AlertaPrazo $alerta): bool
    {
        try {
            $edital = $alerta->edital ?? Edital::find($alerta->edital_id);
            $tituloEdital = $edital ? $edital->title : $alerta->titulo;
            $fonte = $edital?->fonte ?? 'Órgão de Fomento';
            $dataLimite = Carbon::parse($alerta->data_limite)->format('d/m/Y \à\s H:i');
            $dias = $alerta->dias_restantes;

            $ehCritico = $alerta->nivel_urgencia === 'critico';
            $textoUrgencia = ($ehCritico ? 'Prazo crítico' : 'Prazo urgente') . " - restam {$dias} dia(s)";

            $linkRadar = config('app.frontend_url', 'https://anjonexus.com.br') . "/paginas/busca-editais.html?edital_id={$alerta->edital_id}";

            Mail::to($user->email, $user->name)->send(new MensagemAnjoNexusMail("{$textoUrgencia}: {$tituloEdital} - Anjo Nexus", [
                'titulo' => $ehCritico ? 'Prazo crítico de edital' : 'Prazo urgente de edital',
                'nome' => $user->name,
                'paragrafos' => [
                    'Um edital relevante para as suas startups está com a data limite de submissão próxima.',
                ],
                'destaque' => [
                    'titulo' => $tituloEdital,
                    'tom' => $ehCritico ? 'critico' : 'aviso',
                    'linhas' => array_values(array_filter([
                        "Fonte: {$fonte}",
                        "Data limite: {$dataLimite}",
                        "Dias restantes: {$dias}",
                        $alerta->mensagem ? (string) $alerta->mensagem : null,
                    ])),
                ],
                'botao' => ['texto' => 'Abrir edital no Radar', 'url' => $linkRadar],
                'rodape' => 'Você recebe este e-mail porque as notificações de prazos estão ativas na sua conta do Anjo Nexus.',
            ]));

            $alerta->update([
                'email_enviado' => true,
                'email_enviado_em' => now()
            ]);

            return true;
        } catch (\Exception $e) {
            Log::warning("Falha ao enviar e-mail de alerta de prazo (ID {$alerta->id}): " . $e->getMessage());
            return false;
        }
    }

    /**
     * Lista alertas de prazos críticos com ordenação por urgência
     */
    public function listarAlertas(
        User $user,
        ?int $startupId = null,
        bool $apenasNaoLidos = false,
        ?string $nivelUrgencia = null
    ): Collection {
        $query = AlertaPrazo::with(['edital', 'startup', 'kanbanCard'])
            ->where('user_id', $user->id);

        if ($startupId) {
            $query->where(function ($q) use ($startupId) {
                $q->where('startup_id', $startupId)
                  ->orWhereNull('startup_id');
            });
        }

        if ($apenasNaoLidos) {
            $query->where('lido', false);
        }

        if ($nivelUrgencia) {
            $query->where('nivel_urgencia', $nivelUrgencia);
        }

        // Ordena por critico (1) > urgente (2) > atencao (3) e prazo mais próximo primeiro
        return $query
            ->orderByRaw("CASE nivel_urgencia WHEN 'critico' THEN 1 WHEN 'urgente' THEN 2 ELSE 3 END")
            ->orderBy('data_limite', 'asc')
            ->get();
    }

    /**
     * Retorna a quantidade de alertas não lidos de prazos
     */
    public function contarNaoLidos(User $user, ?int $startupId = null): int
    {
        $query = AlertaPrazo::where('user_id', $user->id)
            ->where('lido', false);

        if ($startupId) {
            $query->where(function ($q) use ($startupId) {
                $q->where('startup_id', $startupId)
                  ->orWhereNull('startup_id');
            });
        }

        return $query->count();
    }

    /**
     * Marca um alerta específico como lido
     */
    public function marcarComoLido(int $alertaId, User $user): AlertaPrazo
    {
        $alerta = AlertaPrazo::where('id', $alertaId)
            ->where('user_id', $user->id)
            ->firstOrFail();

        $alerta->update(['lido' => true]);

        return $alerta;
    }

    /**
     * Marca todos os alertas de prazos como lidos
     */
    public function marcarTodosComoLidos(User $user, ?int $startupId = null): int
    {
        $query = AlertaPrazo::where('user_id', $user->id)
            ->where('lido', false);

        if ($startupId) {
            $query->where(function ($q) use ($startupId) {
                $q->where('startup_id', $startupId)
                  ->orWhereNull('startup_id');
            });
        }

        return $query->update(['lido' => true]);
    }
}

