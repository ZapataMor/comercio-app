<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Domicilios por tienda y por producto, y pedidos para recoger en la tienda.
 *
 * - negocios.hace_domicilios: la tienda lleva pedidos a domicilio (si no,
 *   solo se le pide para recoger).
 * - productos.domicilio: el producto se puede llevar a domicilio (un
 *   producto sin domicilio solo se pide para recoger).
 * - pedidos.tipo_entrega: 'domicilio' (lo lleva un domiciliario) o
 *   'recoger' (el cliente pasa por él y da su código en la tienda).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('negocios', fn (Blueprint $table) => $table->boolean('hace_domicilios')->default(true));
        Schema::table('productos', fn (Blueprint $table) => $table->boolean('domicilio')->default(true));
        Schema::table('pedidos', fn (Blueprint $table) => $table->string('tipo_entrega', 10)->default('domicilio'));
    }

    public function down(): void
    {
        Schema::table('negocios', fn (Blueprint $table) => $table->dropColumn('hace_domicilios'));
        Schema::table('productos', fn (Blueprint $table) => $table->dropColumn('domicilio'));
        Schema::table('pedidos', fn (Blueprint $table) => $table->dropColumn('tipo_entrega'));
    }
};
