<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Trabajos en curso de «Pedidos a la medida»: una cotización aprobada se
 * vuelve un trabajo (App\Gestion\Trabajos).
 *
 * - trabajo_estado: null mientras no esté aprobada; luego
 *   por_empezar → en_produccion → listo → entregado.
 * - prioridad: normal | alta | urgente (clientes de siempre o grandes pasan adelante).
 * - La fecha de entrega es la misma entrega_estimada de la cotización.
 * - producciones.cotizacion_id: lo que se mandó a hacer en Inventario y
 *   producción para este trabajo. Al terminarse queda como encargo.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cotizaciones', function (Blueprint $table) {
            $table->string('trabajo_estado', 20)->nullable()->after('estado');
            $table->string('prioridad', 10)->default('normal')->after('trabajo_estado');
            $table->timestamp('empezado_at')->nullable()->after('rechazada_at');
            $table->timestamp('listo_at')->nullable()->after('empezado_at');
            $table->timestamp('entregado_at')->nullable()->after('listo_at');
            $table->index(['negocio_id', 'trabajo_estado']);
        });

        Schema::table('producciones', function (Blueprint $table) {
            $table->foreignId('cotizacion_id')->nullable()->after('pedido_id')->constrained('cotizaciones')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('producciones', function (Blueprint $table) {
            $table->dropConstrainedForeignId('cotizacion_id');
        });
        Schema::table('cotizaciones', function (Blueprint $table) {
            $table->dropIndex(['negocio_id', 'trabajo_estado']);
            $table->dropColumn(['trabajo_estado', 'prioridad', 'empezado_at', 'listo_at', 'entregado_at']);
        });
    }
};
