<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Arquivos de anexos aguardando exclusão física (recuperação caso a exclusão falhe após o commit).
     */
    public function up(): void
    {
        if (Schema::hasTable('kanban_exclusoes_pendentes')) {
            return;
        }

        Schema::create('kanban_exclusoes_pendentes', function (Blueprint $table) {
            $table->id();
            $table->string('disco');
            $table->string('caminho');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('kanban_exclusoes_pendentes');
    }
};
