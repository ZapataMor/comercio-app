<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Al terminar un viaje programado se califican: quien viajó al conductor, y el conductor a cada quien. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('salida_reservas', function (Blueprint $table) {
            $table->unsignedTinyInteger('estrellas_conductor')->nullable()->after('estado');
            $table->unsignedTinyInteger('estrellas_pasajero')->nullable()->after('estrellas_conductor');
        });
    }

    public function down(): void
    {
        Schema::table('salida_reservas', function (Blueprint $table) {
            $table->dropColumn(['estrellas_conductor', 'estrellas_pasajero']);
        });
    }
};
