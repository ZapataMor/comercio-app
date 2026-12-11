<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Visitas para medir de «Pedidos a la medida»: antes de cotizar, alguien del
 * negocio va a la casa o el local del cliente, toma las medidas y fotos, y
 * con eso se hace la cotización.
 *
 * - numero: consecutivo por negocio (VIS-0001).
 * - estado: pendiente → hecha | cancelada. «Sin marcar» no se guarda: es una
 *   pendiente cuya hora ya pasó (VisitaMedida::estadoActual()).
 * - trabajador_id: quién va. No se le cruza con sus citas de la Agenda ni con
 *   otras visitas suyas (App\Gestion\Visitas).
 * - cotizacion_id: la cotización que se hizo con lo medido.
 * - El cobro de la visita queda pendiente de hablarlo con el negocio.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('visitas_medida', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->unsignedInteger('numero');
            $table->foreignId('creada_por')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('trabajador_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('cliente_nombre', 150);
            $table->string('cliente_telefono', 20)->nullable();
            $table->string('direccion', 255);
            $table->string('titulo', 150);
            $table->dateTime('inicio');
            $table->unsignedSmallInteger('duracion_minutos')->default(60);
            $table->dateTime('fin'); // inicio + duración (lo pone el modelo), para buscar cruces.
            $table->string('estado', 20)->default('pendiente');
            $table->string('medidas', 500)->nullable();
            $table->text('notas')->nullable();
            $table->json('fotos')->nullable();
            $table->string('motivo_cancelacion', 500)->nullable();
            $table->timestamp('hecha_at')->nullable();
            $table->timestamp('cancelada_at')->nullable();
            $table->foreignId('cotizacion_id')->nullable()->constrained('cotizaciones')->nullOnDelete();
            $table->timestamps();

            $table->unique(['negocio_id', 'numero']);
            $table->index(['negocio_id', 'estado', 'inicio']);
            $table->index(['trabajador_id', 'estado', 'inicio', 'fin']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('visitas_medida');
    }
};
