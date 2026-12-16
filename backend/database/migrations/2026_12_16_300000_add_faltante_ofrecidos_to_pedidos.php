<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Al informar que no tiene un producto, el comerciante marca cuáles faltan y
 * puede ofrecerle al cliente productos parecidos de su catálogo. El cliente
 * los ve al elegir de nuevo.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pedidos', function (Blueprint $table) {
            // [{item_id, nombre}] de las líneas del pedido que no hay.
            $table->json('faltante_items')->nullable()->after('faltante_version');
            // Ids de los productos que el negocio ofrece en su lugar.
            $table->json('faltante_ofrecidos')->nullable()->after('faltante_items');
        });
    }

    public function down(): void
    {
        Schema::table('pedidos', function (Blueprint $table) {
            $table->dropColumn(['faltante_items', 'faltante_ofrecidos']);
        });
    }
};
