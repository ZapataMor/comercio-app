<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Empleos: vacantes que publica cualquier persona o un negocio que ella
 * administra (vendedor, auxiliar de cocina, domiciliario, ayudante de
 * taller…). Salen en Explorar → «Empleos» y quien busca trabajo toca
 * «Me postulo»: deja su celular y un mensaje corto, y quien contrata le
 * escribe por WhatsApp o lo llama.
 *
 * Una vacante se ve 30 días desde `publicada_at`; después se renueva desde
 * «Mis vacantes» (así el listado no se llena de ofertas viejas).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('empleos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            // A nombre de un negocio que la persona administra (muestra su foto); null = particular.
            $table->foreignId('negocio_id')->nullable()->constrained('negocios')->nullOnDelete();
            // ventas | cocina | domicilios | oficios | aseo | oficina | belleza | otro
            $table->string('area', 20)->index();
            $table->string('titulo', 120);
            $table->text('descripcion');
            $table->text('requisitos')->nullable();
            // completo | medio | dias | turnos
            $table->string('jornada', 20);
            // Pesos por `periodo_pago`; null = a convenir. Se le paga directo al trabajador.
            $table->unsignedInteger('salario')->nullable();
            // mes | quincena | semana | dia | turno | hora
            $table->string('periodo_pago', 20)->nullable();
            // Quién contrata, como lo verá la gente («Almacén La Esquina»).
            $table->string('empresa', 100);
            // Dónde se trabaja, como lo diría la gente («Calle 12 con carrera 10»).
            $table->string('lugar', 191)->nullable();
            $table->string('barrio', 100)->nullable();
            $table->unsignedSmallInteger('vacantes')->default(1);
            $table->string('contacto_nombre', 100);
            $table->string('contacto_telefono', 10);
            // Pausada (o ya se llenó) por quien la publica.
            $table->boolean('activa')->default(true);
            // Desde cuándo cuentan sus 30 días: se reinicia al renovarla.
            $table->timestamp('publicada_at')->nullable()->index();
            $table->text('busqueda')->nullable();
            $table->timestamps();

            $table->index(['activa', 'area']);
        });

        Schema::create('empleo_postulaciones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('empleo_id')->constrained('empleos')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            // Celular al que quiere que le escriban (lo ve solo quien publica).
            $table->string('telefono', 10);
            $table->string('mensaje', 500)->nullable();
            $table->timestamps();

            $table->unique(['empleo_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('empleo_postulaciones');
        Schema::dropIfExists('empleos');
    }
};
