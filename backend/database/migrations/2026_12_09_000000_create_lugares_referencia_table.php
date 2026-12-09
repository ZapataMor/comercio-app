<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Lugares de referencia: supermercados (D1, ARA, Olímpica), gasolineras,
 * bancos, colegios… que no tienen cuenta en Vitrina. Los pone el
 * administrador desde el panel web y solo se ven en el mapa de propiedades
 * («¿Qué hay cerca?»): no venden ni se abren.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lugares_referencia', function (Blueprint $table) {
            $table->id();
            $table->string('nombre', 60);
            $table->string('categoria', 20);
            $table->string('direccion', 120)->nullable();
            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);
            $table->boolean('activo')->default(true);
            $table->timestamps();

            $table->index(['lat', 'lng']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('lugares_referencia');
    }
};
