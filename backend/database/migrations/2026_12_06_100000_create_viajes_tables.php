<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Transporte: viajes en moto, carro o con carga, al estilo «propón tu precio».
 *
 *  - conductores: el vehículo de quien lleva pasajeros y si está «en línea».
 *    Su posición se guarda en users.ubicacion_* (la misma del domiciliario).
 *  - viajes: la solicitud del pasajero (de dónde, a dónde, cuánto ofrece) y
 *    todo lo que pasa después: buscando → aceptado → en_sitio → en_curso →
 *    terminado (o cancelado).
 *  - viaje_ofertas: lo que responde cada conductor: acepta el precio del
 *    pasajero o le propone otro, y en cuántos minutos llega.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('conductores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            // moto | carro | carga
            $table->string('vehiculo', 10);
            // Lo que el pasajero ve para reconocerlo: «AKT 125 negra · ABC12D».
            $table->string('marca', 60);
            $table->string('color', 30);
            $table->string('placa', 10);
            // Recibe solicitudes nuevas.
            $table->boolean('en_linea')->default(false);
            $table->timestamps();

            $table->index(['en_linea', 'vehiculo']);
        });

        Schema::create('viajes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pasajero_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('conductor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('vehiculo', 10);
            // buscando | aceptado | en_sitio | en_curso | terminado | cancelado
            $table->string('estado', 12)->default('buscando');
            // Cómo lo diría la gente («Frente a la iglesia San José», «Terminal»).
            $table->string('origen_texto', 120)->nullable();
            $table->decimal('origen_lat', 10, 7);
            $table->decimal('origen_lng', 10, 7);
            $table->string('destino_texto', 120);
            $table->decimal('destino_lat', 10, 7);
            $table->decimal('destino_lng', 10, 7);
            $table->unsignedInteger('distancia_m');
            $table->unsignedInteger('duracion_s');
            // Pesos: el sugerido por Vitrina, lo que ofrece el pasajero y lo acordado.
            $table->unsignedInteger('precio_sugerido');
            $table->unsignedInteger('precio_ofrecido');
            $table->unsignedInteger('precio_final')->nullable();
            // «Llevo una maleta», «somos dos», «con mascota».
            $table->string('notas', 200)->nullable();
            $table->timestamp('expira_at')->nullable();
            $table->timestamp('aceptado_at')->nullable();
            $table->timestamp('en_sitio_at')->nullable();
            $table->timestamp('inicio_at')->nullable();
            $table->timestamp('terminado_at')->nullable();
            $table->timestamp('cancelado_at')->nullable();
            // pasajero | conductor | sistema (nadie respondió)
            $table->string('cancelado_por', 10)->nullable();
            $table->string('motivo_cancelacion', 200)->nullable();
            // Estrellas (1–5): las que el pasajero le da al conductor y al revés.
            $table->unsignedTinyInteger('estrellas_conductor')->nullable();
            $table->unsignedTinyInteger('estrellas_pasajero')->nullable();
            $table->timestamps();

            $table->index(['estado', 'vehiculo']);
            $table->index(['pasajero_id', 'estado']);
            $table->index(['conductor_id', 'estado']);
        });

        Schema::create('viaje_ofertas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('viaje_id')->constrained('viajes')->cascadeOnDelete();
            $table->foreignId('conductor_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedInteger('precio');
            // En cuántos minutos llega al punto de recogida.
            $table->unsignedTinyInteger('minutos');
            // pendiente | aceptada | rechazada | retirada
            $table->string('estado', 10)->default('pendiente');
            $table->timestamps();

            $table->unique(['viaje_id', 'conductor_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('viaje_ofertas');
        Schema::dropIfExists('viajes');
        Schema::dropIfExists('conductores');
    }
};
