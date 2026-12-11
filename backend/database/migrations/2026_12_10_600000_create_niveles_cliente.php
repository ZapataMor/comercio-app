<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Clientes preferenciales (App\Gestion\ClientesPreferenciales): cada negocio
 * con el módulo crea sus niveles (p. ej. «1A» con 10 % menos en todo) y le pone
 * uno a sus clientes. Es de ESE negocio: en los demás el cliente paga normal.
 *
 * - niveles_cliente: nombre y porcentaje de descuento para todo el catálogo.
 * - clientes_negocio: el nivel de cada cliente en el negocio. Vence si pasa
 *   seis meses sin comprar (se cuenta desde que se lo dieron o su última
 *   compra entregada) y vuelve solo cuando compra de nuevo.
 * - pedidos.descuento: lo que se le rebajó; subtotal ya viene con el descuento
 *   (subtotal = productos − descuento), así lo que recibe el negocio, lo que
 *   lleva el domiciliario y las devoluciones siguen saliendo del subtotal.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('niveles_cliente', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->string('nombre', 30);
            $table->unsignedTinyInteger('descuento');
            $table->timestamps();
            $table->unique(['negocio_id', 'nombre']);
        });

        Schema::create('clientes_negocio', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('nivel_cliente_id')->nullable()->constrained('niveles_cliente')->nullOnDelete();
            $table->foreignId('asignado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('asignado_at')->nullable();
            $table->string('nota', 120)->nullable();
            $table->timestamps();
            $table->unique(['negocio_id', 'user_id']);
        });

        Schema::table('pedidos', function (Blueprint $table) {
            $table->decimal('descuento', 10, 2)->default(0)->after('subtotal');
            $table->unsignedTinyInteger('descuento_porcentaje')->nullable()->after('descuento');
            $table->string('descuento_nivel', 30)->nullable()->after('descuento_porcentaje');
        });
    }

    public function down(): void
    {
        Schema::table('pedidos', function (Blueprint $table) {
            $table->dropColumn(['descuento', 'descuento_porcentaje', 'descuento_nivel']);
        });
        Schema::dropIfExists('clientes_negocio');
        Schema::dropIfExists('niveles_cliente');
    }
};
