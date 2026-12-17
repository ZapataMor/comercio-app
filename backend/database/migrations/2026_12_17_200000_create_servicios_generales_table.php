<?php

use App\Models\ServicioGeneral;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Servicios generales de la ciudad (plomería, latonería, aires…) para la
 * sección Servicios de la app: «Servicios más pedidos» y «Más servicios».
 * Arranca con una lista pensada para Maicao; luego la cambia el administrador.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('servicios_generales', function (Blueprint $table) {
            $table->id();
            $table->string('nombre', 40);
            $table->string('icono', 30);
            $table->string('grupo', 20);
            $table->string('buscar', 60)->nullable();
            $table->boolean('destacado')->default(false);
            $table->unsignedSmallInteger('orden')->default(0);
            $table->boolean('activo')->default(true);
            $table->timestamps();
        });

        DB::table('servicios_generales')->insert(ServicioGeneral::filasIniciales());
    }

    public function down(): void
    {
        Schema::dropIfExists('servicios_generales');
    }
};
