<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Actividades: planes para reunirse que publica cualquier persona (salir a
 * trotar, rodar en bicicleta, una maratón, bailoterapia…). Salen en Explorar →
 * Más → «Actividades» y quien quiera ir toca «Me uno».
 *
 * Una actividad es de una sola vez (fecha) o se repite cada semana (días);
 * siempre a una hora. La ubicación en el mapa es opcional: muchas se citan en
 * un parque o una esquina que basta con escribir.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('actividades', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            // trote | bicicleta | baile | carreras | otra
            $table->string('tipo', 20)->index();
            $table->string('titulo', 120);
            $table->text('descripcion');
            // Una sola vez: la fecha. Cada semana: los días (1 = lunes … 7 = domingo).
            $table->date('fecha')->nullable();
            $table->json('dias')->nullable();
            $table->time('hora');
            // Punto de encuentro, como lo diría la gente («Parque Simón Bolívar, frente a la iglesia»).
            $table->string('lugar', 191);
            $table->string('barrio', 100)->nullable();
            $table->decimal('lat', 10, 7)->nullable();
            $table->decimal('lng', 10, 7)->nullable();
            // Pesos por persona; null = gratis. Se paga directo a quien organiza.
            $table->unsignedInteger('precio')->nullable();
            // Cuántas personas pueden unirse; null = sin límite.
            $table->unsignedSmallInteger('cupo')->nullable();
            $table->string('foto')->nullable();
            $table->string('contacto_nombre', 100);
            $table->string('contacto_telefono', 10);
            // Pausada o cancelada por quien la organiza.
            $table->boolean('activa')->default(true);
            $table->text('busqueda')->nullable();
            $table->timestamps();

            $table->index(['activa', 'tipo']);
        });

        Schema::create('actividad_participantes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('actividad_id')->constrained('actividades')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['actividad_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('actividad_participantes');
        Schema::dropIfExists('actividades');
    }
};
