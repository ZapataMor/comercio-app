<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** El enlace para que la familia siga en vivo un viaje programado (como en `viajes`). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('salidas', function (Blueprint $table) {
            $table->string('seguimiento', 32)->nullable()->unique();
        });
    }

    public function down(): void
    {
        Schema::table('salidas', function (Blueprint $table) {
            $table->dropUnique(['seguimiento']);
            $table->dropColumn('seguimiento');
        });
    }
};
