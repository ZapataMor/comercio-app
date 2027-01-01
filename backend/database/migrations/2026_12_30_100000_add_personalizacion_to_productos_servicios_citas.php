<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Lo que el comerciante deja elegir (App\Support\Personalizacion):
        // [{"nombre": "Relleno", "tipo": "varias", "obligatoria": true, "maximo": 2,
        //   "opciones": [{"nombre": "Arequipe", "precio": 0, "disponible": true}]}]
        Schema::table('productos', fn (Blueprint $table) => $table->json('personalizacion')->nullable()->after('unidad_sabor'));
        Schema::table('servicios', fn (Blueprint $table) => $table->json('personalizacion')->nullable());

        // Lo que eligió el cliente al pedir la cita y cuánto valía así ese día.
        Schema::table('citas', function (Blueprint $table) {
            $table->json('elecciones')->nullable()->after('notas');
            $table->unsignedInteger('precio')->nullable()->after('elecciones');
        });
    }

    public function down(): void
    {
        Schema::table('citas', fn (Blueprint $table) => $table->dropColumn(['elecciones', 'precio']));
        Schema::table('servicios', fn (Blueprint $table) => $table->dropColumn('personalizacion'));
        Schema::table('productos', fn (Blueprint $table) => $table->dropColumn('personalizacion'));
    }
};
