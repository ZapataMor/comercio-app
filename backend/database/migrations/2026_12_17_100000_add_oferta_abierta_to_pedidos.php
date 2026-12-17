<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Reparto por cercanía: un domicilio listo se ofrece primero a los
 * domiciliarios en turno cerca del negocio (300 m) y, si en 3 minutos nadie lo
 * toma, a todos los demás en turno. `oferta_abierta_at` marca cuándo se abrió
 * a todos (null = todavía es solo de los cercanos).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pedidos', function (Blueprint $table) {
            $table->timestamp('oferta_abierta_at')->nullable()->after('ofrecido_at');
        });

        // Lo que ya se había ofrecido estaba abierto a todos.
        DB::table('pedidos')->whereNotNull('ofrecido_at')->update(['oferta_abierta_at' => DB::raw('ofrecido_at')]);
    }

    public function down(): void
    {
        Schema::table('pedidos', function (Blueprint $table) {
            $table->dropColumn('oferta_abierta_at');
        });
    }
};
