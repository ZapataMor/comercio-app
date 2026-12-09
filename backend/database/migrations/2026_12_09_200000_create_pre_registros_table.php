<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Pre-registro (temporal): formulario público de la web para reunir a las
 * personas y negocios que probarán la app antes de publicarla en Play Store.
 * No crea cuentas: guarda lo que escribieron para que el administrador las
 * cree o las invite. El negocio, sus productos/servicios y las propiedades
 * van en JSON porque es un formulario de paso que se ajustará seguido.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pre_registros', function (Blueprint $table) {
            $table->id();
            $table->string('nombre', 80);
            $table->string('apellidos', 80);
            $table->string('telefono', 10)->unique();
            $table->string('email', 120)->nullable();
            $table->string('direccion', 160);
            $table->string('barrio', 120);
            $table->string('indicaciones', 200)->nullable();
            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);
            $table->boolean('tiene_negocio')->default(false);
            // productos | servicios | ambos
            $table->string('oferta', 10)->nullable();
            $table->json('negocio')->nullable();
            $table->json('productos')->nullable();
            $table->json('servicios')->nullable();
            $table->json('propiedades')->nullable();
            $table->timestamp('terminos_aceptados_at');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pre_registros');
    }
};
