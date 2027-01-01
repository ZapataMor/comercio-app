<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** «Avísame si sale un viaje»: la ruta (y el día) que alguien espera y todavía nadie publica. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('salida_avisos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            // personas | carga
            $table->string('tipo', 10);
            // Sin origen o sin destino: desde o hacia cualquier parte. Al menos uno va.
            $table->string('origen', 60)->nullable();
            $table->string('destino', 60)->nullable();
            // Sin fecha: cualquier día.
            $table->date('fecha')->nullable();
            // El día que espera o, sin fecha, un mes: después deja de valer.
            $table->date('vence');
            $table->timestamps();
            $table->index(['tipo', 'vence']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('salida_avisos');
    }
};
