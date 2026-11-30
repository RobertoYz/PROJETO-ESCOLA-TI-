<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Anexos dos cards do Kanban (EDTAN-290). Arquivos privados em disco; a cota por agência
     * vem de planos.limite_armazenamento_mb e planos.limite_arquivo_mb.
     */
    public function up(): void
    {
        if (Schema::hasTable('kanban_anexos')) {
            return;
        }

        Schema::create('kanban_anexos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('card_id')->constrained('kanban_cards')->cascadeOnDelete();
            $table->text('nome_arquivo');
            $table->string('disco');
            $table->string('caminho');
            $table->unsignedBigInteger('tamanho_bytes')->default(0);
            $table->string('mime_type')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('kanban_anexos');
    }
};
