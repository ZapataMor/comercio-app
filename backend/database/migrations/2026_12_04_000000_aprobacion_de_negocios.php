<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * El administrador aprueba cada negocio nuevo antes de que salga al público.
 *
 * - negocios.aprobado_at: cuándo se aprobó (NULL = en revisión o rechazado).
 * - negocios.aprobado_por: qué administrador lo aprobó.
 * - negocios.rechazado_at y rechazo_motivo: lo que debe corregir el dueño;
 *   al pedir otra revisión vuelven a NULL.
 *
 * Los negocios que ya existen quedan aprobados.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('negocios', function (Blueprint $table) {
            $table->timestamp('aprobado_at')->nullable()->index();
            $table->foreignId('aprobado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('rechazado_at')->nullable();
            $table->string('rechazo_motivo', 255)->nullable();
        });

        DB::table('negocios')->update(['aprobado_at' => DB::raw('created_at')]);
        DB::table('negocios')->whereNull('aprobado_at')->update(['aprobado_at' => now()]);
    }

    public function down(): void
    {
        Schema::table('negocios', function (Blueprint $table) {
            $table->dropConstrainedForeignId('aprobado_por');
            $table->dropIndex(['aprobado_at']);
            $table->dropColumn(['aprobado_at', 'rechazado_at', 'rechazo_motivo']);
        });
    }
};
