<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Una parada en el camino («paso por mi hija»): suma al recorrido y al precio. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('viajes', function (Blueprint $table) {
            $table->string('parada_texto', 120)->nullable()->after('origen_lng');
            $table->decimal('parada_lat', 10, 7)->nullable()->after('parada_texto');
            $table->decimal('parada_lng', 10, 7)->nullable()->after('parada_lat');
        });
    }

    public function down(): void
    {
        Schema::table('viajes', function (Blueprint $table) {
            $table->dropColumn(['parada_texto', 'parada_lat', 'parada_lng']);
        });
    }
};
