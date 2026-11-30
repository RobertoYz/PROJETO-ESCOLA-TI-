<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class Edital extends Model
{
    public const CACHE_VERSION_KEY = 'editais:catalog:version';

    protected $fillable = [
        'external_id', 'title', 'source_url', 'original_file_path',
        'min_budget', 'max_budget', 'deadline', 'published_at',
        'open_date', 'result_date',
        'status', 'objetivo', 'condicao_financiamento', 
        'operacao', 'publico', 'fonte',
        'documentos', 'regiao', 'nicho_tema',
        'ai_analyzed', 'ai_match', 'ai_trl', 'ai_diagnosis',
        'ai_faturamento', 'ai_nicho', 'conteudo_completo'
    ];

    protected $casts = [
        'documentos' => 'array',
        'ai_analyzed' => 'boolean',
        'ai_diagnosis' => 'array',
    ];

    protected static function booted(): void
    {
        $syncAndInvalidate = function (Edital $edital) {
            if (empty($edital->objetivo) && !empty($edital->conteudo_completo)) {
                $edital->objetivo = mb_substr(strip_tags($edital->conteudo_completo), 0, 1500) . '...';
            }
        };

        static::saving($syncAndInvalidate);
        static::saved(fn () => static::bumpCatalogCacheVersion());
        static::deleted(fn () => static::bumpCatalogCacheVersion());
    }

    /**
     * Obtém a versão atual do catálogo de editais em cache.
     */
    public static function getCatalogCacheVersion(): string
    {
        try {
            return (string) Cache::rememberForever(self::CACHE_VERSION_KEY, fn () => (string) microtime(true));
        } catch (\Throwable $e) {
            return 'v1';
        }
    }

    /**
     * Incrementa/rotaciona a versão do cache de catálogo de editais (invalidação O(1)).
     */
    public static function bumpCatalogCacheVersion(): void
    {
        try {
            Cache::forever(self::CACHE_VERSION_KEY, (string) microtime(true));
            $snapshotPath = storage_path(\App\Http\Controllers\EditalController::FAST_SNAPSHOT_REL_PATH);
            if (is_file($snapshotPath)) {
                @unlink($snapshotPath);
            }
        } catch (\Throwable $e) {
            // Fallback silencioso caso o driver de cache ainda não esteja inicializado
        }
    }

    public function favoritos(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(EditalFavorito::class, 'edital_id');
    }
}

