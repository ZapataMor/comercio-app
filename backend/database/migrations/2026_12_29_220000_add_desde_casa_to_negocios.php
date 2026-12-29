<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Negocios sin local: la persona trabaja bajo pedido desde su casa. Su
 * dirección y su punto no son públicos: los ve quien va a recoger un pedido
 * (ver Negocio::direccionPublica y Pedido::clienteVeDondeRecoger).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('negocios', fn (Blueprint $table) => $table->boolean('desde_casa')->default(false));
    }

    public function down(): void
    {
        Schema::table('negocios', fn (Blueprint $table) => $table->dropColumn('desde_casa'));
    }
};
