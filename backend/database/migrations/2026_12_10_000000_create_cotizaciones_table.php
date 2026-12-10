<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cotizaciones de «Pedidos a la medida» (Vitrina Gestión, ADR-005): lo que el
 * negocio le ofrece a un cliente para un trabajo por encargo (un portón, una
 * escalera), con sus líneas de precio, la fecha de entrega y hasta cuándo vale.
 *
 * - numero: consecutivo por negocio (COT-0001), para hablar de ella con el cliente.
 * - El cliente puede no tener cuenta en Vitrina: nombre y celular libres.
 * - lineas: [{descripcion, cantidad, precio}]; total = suma de cantidad × precio.
 * - estado: borrador → enviada → aprobada | rechazada. «Vencida» no se guarda:
 *   es una enviada cuyo valida_hasta ya pasó (Cotizacion::estadoActual()).
 * - Anticipo, visita para medir y paso a producción van en partes siguientes.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cotizaciones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->unsignedInteger('numero');
            $table->foreignId('creada_por')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cliente_nombre', 150);
            $table->string('cliente_telefono', 20)->nullable();
            $table->string('titulo', 150);
            $table->text('descripcion')->nullable();
            $table->string('medidas', 500)->nullable();
            $table->json('fotos')->nullable();
            $table->json('lineas');
            $table->unsignedBigInteger('total')->default(0);
            $table->date('entrega_estimada')->nullable();
            $table->date('valida_hasta')->nullable();
            $table->text('notas')->nullable();
            $table->string('estado', 20)->default('borrador');
            $table->string('motivo_rechazo', 500)->nullable();
            $table->timestamp('enviada_at')->nullable();
            $table->timestamp('aprobada_at')->nullable();
            $table->timestamp('rechazada_at')->nullable();
            $table->timestamps();

            $table->unique(['negocio_id', 'numero']);
            $table->index(['negocio_id', 'estado']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cotizaciones');
    }
};
