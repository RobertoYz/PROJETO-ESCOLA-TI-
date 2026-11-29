<?php

namespace App\Services;

use App\Models\User;
use App\Models\Startup;
use App\Models\Minuta;
use Carbon\Carbon;

class MinutaLimitService
{
    /**
     * EDTAN-250: Calcula o consumo de minutas geradas por IA no ciclo atual pelo plano
     */
    public function obterConsumoMinutas(User $usuario): array
    {
        $agencia = $usuario->agencia()->firstOrFail();
        $plano = $agencia->plano;

        $limite = $plano?->limite_minutas_ia ?? 5;
        $agora = Carbon::now();
        $inicioMes = (clone $agora)->startOfMonth();

        // Crédito = só minutas geradas por IA. Versões salvas à mão (origem 'manual') não contam,
        // e excluir versão ou startup não devolve crédito (withTrashed nos dois níveis).
        $minutasUsadas = Minuta::withTrashed()
            ->where('origem', 'ia')
            ->whereHas('startup', fn ($query) => $query->withTrashed()->where('agencia_id', $agencia->id))
            ->whereBetween('created_at', [$inicioMes, (clone $agora)->endOfMonth()])
            ->count();

        $disponiveis = max(0, $limite - $minutasUsadas);
        $atingiuLimite = $limite > 0 && $minutasUsadas >= $limite;
        $porcentagem = $limite > 0 ? min(100.0, round(($minutasUsadas / $limite) * 100, 1)) : 0.0;

        return [
            'plano_id' => $plano?->id,
            'plano_nome' => $plano?->nome ?? 'Standard',
            'limite' => $limite,
            'usadas' => $minutasUsadas,
            'disponiveis' => $disponiveis,
            'porcentagem_usada' => $porcentagem,
            'atingiu_limite' => $atingiuLimite,
            'ciclo_inicio' => $inicioMes->toDateString(),
            'ciclo_fim' => (clone $agora)->endOfMonth()->toDateString()
        ];
    }

    /**
     * Verifica se o usuário/agência ainda possui cota para gerar nova minuta
     */
    public function podeGerarMinuta(User $usuario, ?Startup $startup = null): bool
    {
        $consumo = $this->obterConsumoMinutas($usuario);
        return !$consumo['atingiu_limite'];
    }
}
