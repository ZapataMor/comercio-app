<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** «Recógeme mañana a las 5»: el viaje queda agendado hasta que el conductor sale por la persona. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('viajes', function (Blueprint $table) {
            $table->dateTime('programado_para')->nullable()->after('expira_at');
            $table->dateTime('recordado_at')->nullable()->after('programado_para');
            $table->index(['estado', 'programado_para']);
        });
    }

    public function down(): void
    {
        Schema::table('viajes', function (Blueprint $table) {
            $table->dropIndex(['estado', 'programado_para']);
            $table->dropColumn(['programado_para', 'recordado_at']);
        });
    }
};
