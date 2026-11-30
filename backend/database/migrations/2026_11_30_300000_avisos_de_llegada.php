<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Aviso al dueño cuando alguien no ha llegado (módulo «personal»):
 *
 * - negocios.aviso_llegadas_min: cuántos minutos después de la hora de
 *   entrada se avisa; NULL = apagado. Por defecto 15.
 * - avisos_llegada: a quién ya se avisó cada día, para no repetir.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('negocios', function (Blueprint $table) {
            $table->unsignedSmallInteger('aviso_llegadas_min')->nullable()->default(15);
        });

        Schema::create('avisos_llegada', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->date('fecha');
            $table->timestamp('created_at')->nullable();

            $table->unique(['negocio_id', 'user_id', 'fecha']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('avisos_llegada');
        Schema::table('negocios', function (Blueprint $table) {
            $table->dropColumn('aviso_llegadas_min');
        });
    }
};
