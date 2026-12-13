<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Consultas abiertas («¿Qué necesitas?»): la persona cuenta lo que le pasa
 * («Tengo cólicos») y los negocios cercanos y abiertos de ese tipo le ofrecen
 * sus productos. Ella elige y la oferta se vuelve un pedido normal (efectivo
 * o transferencia directa al negocio: sin comisiones). Empieza con las
 * droguerías; las tiendas de barrio usarán las mismas tablas (`tipo`).
 *
 *  - solicitudes: lo que pide la persona, de dónde (su dirección) y hasta
 *    cuándo recibe ofertas. abierta → elegida | vencida | cancelada.
 *  - solicitud_negocios: a qué negocios les llegó. Solo ellos la ven, sin el
 *    nombre ni el celular de la persona hasta que los elija.
 *  - solicitud_ofertas: lo que responde cada negocio (una por negocio): los
 *    productos con su precio, el domicilio y en cuánto llega.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('solicitudes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            // drogueria (después: tienda).
            $table->string('tipo', 12);
            // abierta | elegida | vencida | cancelada
            $table->string('estado', 10)->default('abierta');
            // Con las palabras de la persona: «Tengo dolor de cabeza desde ayer».
            $table->string('texto', 300);
            // Las preguntas rápidas de la droguería: para quién, alergias, desde cuándo.
            $table->json('datos')->nullable();
            // Foto de la fórmula médica (disco privado), opcional.
            $table->string('formula_foto')->nullable();
            // De su dirección guardada: de ahí se miden las distancias. El
            // negocio solo ve el barrio.
            $table->foreignId('direccion_id')->nullable()->constrained('cliente_direcciones')->nullOnDelete();
            $table->string('barrio', 120)->nullable();
            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);
            // Si escribió una señal de alarma y aun así quiso publicar.
            $table->boolean('alerta_confirmada')->default(false);
            $table->timestamp('expira_at');
            $table->foreignId('oferta_id')->nullable();
            $table->foreignId('pedido_id')->nullable()->constrained('pedidos')->nullOnDelete();
            $table->timestamp('elegida_at')->nullable();
            $table->timestamp('cerrada_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'estado']);
            $table->index(['estado', 'expira_at']);
        });

        Schema::create('solicitud_negocios', function (Blueprint $table) {
            $table->id();
            $table->foreignId('solicitud_id')->constrained('solicitudes')->cascadeOnDelete();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->unsignedInteger('distancia_m');
            // «No lo tengo»: sale de su bandeja.
            $table->timestamp('descartada_at')->nullable();
            $table->timestamps();

            $table->unique(['solicitud_id', 'negocio_id']);
            $table->index(['negocio_id', 'descartada_at']);
        });

        Schema::create('solicitud_ofertas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('solicitud_id')->constrained('solicitudes')->cascadeOnDelete();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            // Quién del equipo la envió.
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            // pendiente | elegida | no_elegida | retirada | reportada
            $table->string('estado', 10)->default('pendiente');
            // [{producto_id|null, nombre, precio, cantidad}]
            $table->json('lineas');
            $table->unsignedInteger('subtotal');
            // null = no hace domicilios (solo para recoger).
            $table->unsignedInteger('costo_domicilio')->nullable();
            // En cuántos minutos llega a domicilio (preparación + camino), aprox.
            $table->unsignedSmallInteger('minutos');
            $table->unsignedInteger('distancia_m');
            // El consejo del farmacéutico: «Una cada 8 horas, con comida».
            $table->string('mensaje', 300)->nullable();
            $table->string('motivo_reporte', 200)->nullable();
            $table->timestamp('reportada_at')->nullable();
            $table->timestamps();

            $table->unique(['solicitud_id', 'negocio_id']);
            $table->index(['negocio_id', 'reportada_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('solicitud_ofertas');
        Schema::dropIfExists('solicitud_negocios');
        Schema::dropIfExists('solicitudes');
    }
};
