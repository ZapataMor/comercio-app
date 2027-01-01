<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Un viaje programado que se repite: se publica una vez y salen solos los de las semanas siguientes. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('salida_series', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conductor_id')->constrained('users')->cascadeOnDelete();
            $table->string('vehiculo', 10);
            $table->string('origen', 60);
            $table->string('destino', 60);
            $table->string('punto_encuentro', 120);
            // Días de la semana, 1 (lunes) a 7 (domingo).
            $table->json('dias');
            $table->string('hora', 5);
            $table->date('desde');
            $table->unsignedTinyInteger('cupos');
            $table->unsignedInteger('precio_cupo');
            $table->string('notas', 200)->nullable();
            $table->boolean('activa')->default(true);
            $table->timestamps();
            $table->index(['activa', 'conductor_id']);
        });
        Schema::table('salidas', function (Blueprint $table) {
            $table->foreignId('serie_id')->nullable()->after('conductor_id')->constrained('salida_series')->nullOnDelete();
            // Dos procesos a la vez no publican el mismo día dos veces.
            $table->unique(['serie_id', 'sale_at']);
        });
    }

    public function down(): void
    {
        Schema::table('salidas', function (Blueprint $table) {
            $table->dropForeign(['serie_id']);
            $table->dropUnique(['serie_id', 'sale_at']);
            $table->dropColumn('serie_id');
        });
        Schema::dropIfExists('salida_series');
    }
};
