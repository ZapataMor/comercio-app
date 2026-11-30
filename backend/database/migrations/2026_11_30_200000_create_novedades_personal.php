<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Novedades del personal (módulo «personal», pestaña Días trabajados):
 * permiso, incapacidad o vacaciones de un trabajador, de un día o un rango.
 * Esos días no cuentan como falta. Las registra el dueño o quien tenga
 * «Corregir llegadas y registrar novedades».
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('novedades_personal', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            // permiso | incapacidad | vacaciones
            $table->string('tipo', 15);
            $table->date('desde');
            $table->date('hasta');
            $table->string('nota', 200)->nullable();
            $table->foreignId('creada_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['negocio_id', 'desde', 'hasta']);
            $table->index(['user_id', 'desde']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('novedades_personal');
    }
};
