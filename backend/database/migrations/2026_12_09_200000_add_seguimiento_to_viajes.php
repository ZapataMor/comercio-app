<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Transporte: el enlace para que la familia siga el viaje en vivo desde el
 * navegador, sin la app (/viaje/{seguimiento}). Se crea cuando un conductor
 * toma el viaje y deja de funcionar una hora después de que termina.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('viajes', function (Blueprint $table) {
            $table->string('seguimiento', 40)->nullable()->unique()->after('para_telefono');
        });
    }

    public function down(): void
    {
        Schema::table('viajes', function (Blueprint $table) {
            $table->dropUnique(['seguimiento']);
            $table->dropColumn('seguimiento');
        });
    }
};
