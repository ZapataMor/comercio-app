<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Transporte: viajes programados con cupos.
 *
 *  - salidas: el conductor publica que sale tal día a tal hora de un municipio
 *    a otro (o un acarreo en camión), con cuántos cupos y a cuánto cada uno.
 *  - salida_reservas: los cupos que aparta cada persona. Una fila por persona
 *    y salida: si cambia cuántos aparta o vuelve después de cancelar, es la misma.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('salidas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conductor_id')->constrained('users')->cascadeOnDelete();
            // taxi | carro | carga (el del conductor al publicarla)
            $table->string('vehiculo', 10);
            $table->string('origen', 60);
            $table->string('destino', 60);
            // Dónde se encuentran: «Terminal de transportes», «Parque San José».
            $table->string('punto_encuentro', 120);
            $table->dateTime('sale_at');
            $table->unsignedTinyInteger('cupos');
            $table->unsignedInteger('precio_cupo');
            $table->string('notas', 200)->nullable();
            // programada | en_camino | terminada | cancelada
            $table->string('estado', 12)->default('programada');
            $table->dateTime('recordada_at')->nullable();
            $table->dateTime('inicio_at')->nullable();
            $table->dateTime('terminada_at')->nullable();
            $table->dateTime('cancelada_at')->nullable();
            $table->string('motivo_cancelacion', 200)->nullable();
            $table->timestamps();

            $table->index(['estado', 'sale_at']);
            $table->index(['conductor_id', 'estado']);
        });

        Schema::create('salida_reservas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('salida_id')->constrained('salidas')->cascadeOnDelete();
            $table->foreignId('pasajero_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedTinyInteger('cupos');
            // Lo que lleva (obligatorio en camión) o lo que el conductor debe saber.
            $table->string('notas', 200)->nullable();
            // confirmada | cancelada
            $table->string('estado', 12)->default('confirmada');
            $table->dateTime('cancelada_at')->nullable();
            $table->timestamps();

            $table->unique(['salida_id', 'pasajero_id']);
            $table->index(['pasajero_id', 'estado']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('salida_reservas');
        Schema::dropIfExists('salidas');
    }
};
