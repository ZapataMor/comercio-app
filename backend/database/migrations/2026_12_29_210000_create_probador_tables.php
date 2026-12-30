<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Asistencia de los probadores (/admin/probadores, App\Support\Probadores).
 * Temporal: mientras dura la prueba cerrada de Google Play.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Días en que la app se abrió con su sesión: el historial solo ve lo que cambia datos.
        Schema::create('probador_aperturas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('fecha');
            // Cuándo se detectó (no cuándo entró): se compara con la marca del administrador.
            $table->timestamp('created_at');
            $table->unique(['user_id', 'fecha']);
        });

        // Lo que marcó el administrador a mano.
        Schema::create('probador_marcas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('fecha');
            $table->boolean('entro');
            $table->timestamp('created_at');
            $table->unique(['user_id', 'fecha']);
        });

        // Cuentas reales que no son de probadores: no salen en la tabla.
        Schema::create('probador_excluidos', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('probador_excluidos');
        Schema::dropIfExists('probador_marcas');
        Schema::dropIfExists('probador_aperturas');
    }
};
