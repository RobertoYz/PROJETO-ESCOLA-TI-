<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Índices de alta performance para listagem e filtragem de editais (1M+ requisições).
     */
    public function up(): void
    {
        Schema::table('editals', function (Blueprint $table) {
            $table->index('fonte', 'idx_editals_fonte');
            $table->index(['status', 'fonte'], 'idx_editals_status_fonte');
            $table->index('deadline', 'idx_editals_deadline');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('editals', function (Blueprint $table) {
            $table->dropIndex('idx_editals_fonte');
            $table->dropIndex('idx_editals_status_fonte');
            $table->dropIndex('idx_editals_deadline');
        });
    }
};
