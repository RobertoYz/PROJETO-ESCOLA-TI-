<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Reconcilia colunas adicionadas diretamente em create_minutas_table (origem e softDeletes)
     * para bancos pré-existentes sem recriar nem apagar registros.
     */
    public function up(): void
    {
        if (!Schema::hasTable('minutas')) {
            return;
        }

        $faltaOrigem = !Schema::hasColumn('minutas', 'origem');
        $faltaDeletedAt = !Schema::hasColumn('minutas', 'deleted_at');

        if ($faltaOrigem || $faltaDeletedAt) {
            Schema::table('minutas', function (Blueprint $table) use ($faltaOrigem, $faltaDeletedAt) {
                if ($faltaOrigem) {
                    $table->enum('origem', ['ia', 'manual'])->default('ia')->after('versao');
                }
                if ($faltaDeletedAt) {
                    $table->softDeletes();
                }
            });
        }
    }

    public function down(): void
    {
        // Idempotente: colunas fazem parte do esquema base de minutas
    }
};
