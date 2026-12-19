<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // El listado comprueba existencia por negocio. La tienda además
        // agrupa productos por categoría y ordena servicios por nombre.
        Schema::table('productos', function (Blueprint $table) {
            $table->index(['negocio_id', 'disponible', 'deleted_at', 'categoria_id', 'precio'], 'productos_catalogo_visible');
        });
        Schema::table('servicios', function (Blueprint $table) {
            $table->index(['negocio_id', 'disponible', 'nombre', 'id'], 'servicios_catalogo_visible');
        });
    }

    public function down(): void
    {
        Schema::table('servicios', fn (Blueprint $table) => $table->dropIndex('servicios_catalogo_visible'));
        Schema::table('productos', fn (Blueprint $table) => $table->dropIndex('productos_catalogo_visible'));
    }
};
