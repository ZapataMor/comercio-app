<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Llegadas del personal (módulo «personal» de Vitrina Gestión): una fila por
 * trabajador, negocio y día, con la hora a la que marcó la llegada y la salida
 * desde la app. Guarda lo que decía su horario ese día, por si después cambia.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('llegadas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            // Su sede ese día (vacía = trabaja en todas).
            $table->foreignId('sede_id')->nullable()->constrained('sedes')->nullOnDelete();
            $table->date('fecha');
            $table->timestamp('entrada_at');
            $table->timestamp('salida_at')->nullable();
            // «08:00» según su horario ese día; vacía si no tenía hora fija o no le tocaba.
            $table->string('entrada_esperada', 5)->nullable();
            $table->string('salida_esperada', 5)->nullable();
            // app (el botón); más adelante «sede» (el código de la pantalla de la sede).
            $table->string('origen', 10)->default('app');
            $table->timestamps();

            $table->unique(['negocio_id', 'user_id', 'fecha']);
            $table->index(['negocio_id', 'fecha']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('llegadas');
    }
};
