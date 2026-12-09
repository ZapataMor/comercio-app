<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Pedir en tres toques: con `automatico`, el primer conductor que acepta el
 * precio del pasajero se queda con el viaje, sin que él tenga que elegirlo.
 * Las versiones viejas de la app no lo envían y siguen eligiendo a mano.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('viajes', function (Blueprint $table) {
            $table->boolean('automatico')->default(false)->after('precio_final');
        });
    }

    public function down(): void
    {
        Schema::table('viajes', function (Blueprint $table) {
            $table->dropColumn('automatico');
        });
    }
};
