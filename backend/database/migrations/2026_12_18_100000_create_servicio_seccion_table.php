<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Secciones de la ciudad (servicios_generales) en las que el negocio pone cada
 * servicio suyo: un arreglo de aires puede estar en «Técnico de aires» y en
 * «Electricistas» a la vez. Al tocar la sección en la app salen esos servicios.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('servicio_seccion', function (Blueprint $table) {
            $table->foreignId('servicio_id')->constrained('servicios')->cascadeOnDelete();
            $table->foreignId('servicio_general_id')->constrained('servicios_generales')->cascadeOnDelete();
            $table->primary(['servicio_id', 'servicio_general_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('servicio_seccion');
    }
};
