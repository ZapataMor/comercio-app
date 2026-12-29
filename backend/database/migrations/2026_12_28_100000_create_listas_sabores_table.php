<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Los sabores que maneja un negocio («Sabores de helado»). Una lista sirve
        // para varios productos: si se acaba la fresa, se marca una sola vez.
        // sabores: [{"nombre": "Vainilla", "disponible": true}, ...]
        Schema::create('listas_sabores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->string('nombre', 60);
            $table->json('sabores');
            $table->timestamps();
            $table->unique(['negocio_id', 'nombre']);
        });

        // El producto dice de qué lista se elige y cuántas porciones trae (las 3
        // bolas de una banana split). Sin lista, no se eligen sabores.
        Schema::table('productos', function (Blueprint $table) {
            $table->foreignId('lista_sabores_id')->nullable()->after('extras')->constrained('listas_sabores')->nullOnDelete();
            $table->unsignedTinyInteger('porciones_sabor')->nullable()->after('lista_sabores_id');
            $table->string('unidad_sabor', 10)->nullable()->after('porciones_sabor');
        });
    }

    public function down(): void
    {
        Schema::table('productos', function (Blueprint $table) {
            $table->dropConstrainedForeignId('lista_sabores_id');
            $table->dropColumn(['porciones_sabor', 'unidad_sabor']);
        });
        Schema::dropIfExists('listas_sabores');
    }
};
