<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Correcciones de las llegadas del personal:
 *
 * - llegadas.salida_origen: quién puso la salida. app = el botón ese día;
 *   trabajador = la dijo él después («olvidé marcar la salida»); negocio =
 *   la corrigió el dueño o quien tenga el permiso. llegadas.origen ya dice lo
 *   mismo de la entrada (app o negocio).
 * - llegada_cambios: el historial de cada cambio, con quién lo hizo, qué
 *   había antes, qué quedó y el motivo. Nada se cambia sin dejar rastro.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('llegadas', function (Blueprint $table) {
            $table->string('salida_origen', 10)->nullable()->after('salida_at');
        });

        Schema::create('llegada_cambios', function (Blueprint $table) {
            $table->id();
            $table->foreignId('llegada_id')->constrained('llegadas')->cascadeOnDelete();
            // Quién hizo el cambio (el dueño, un administrador o el mismo trabajador).
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            // agregada | corregida | salida_olvidada
            $table->string('tipo', 20);
            // {"entrada": "07:24", "salida": null}
            $table->json('antes')->nullable();
            $table->json('despues');
            $table->string('motivo', 200)->nullable();
            $table->timestamp('created_at')->nullable();

            $table->index('llegada_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('llegada_cambios');
        Schema::table('llegadas', function (Blueprint $table) {
            $table->dropColumn('salida_origen');
        });
    }
};
