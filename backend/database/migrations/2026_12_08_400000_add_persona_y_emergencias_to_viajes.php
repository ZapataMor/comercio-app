<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Transporte: pedir un viaje para otra persona (a quién recoge el conductor y
 * su celular) y lo que pasa al tocar «Emergencia» durante un viaje.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('viajes', function (Blueprint $table) {
            // Vacíos: viaja quien lo pidió.
            $table->string('para_nombre', 60)->nullable()->after('automatico');
            $table->string('para_telefono', 10)->nullable()->after('para_nombre');
        });

        Schema::create('viaje_emergencias', function (Blueprint $table) {
            $table->id();
            $table->foreignId('viaje_id')->constrained('viajes')->cascadeOnDelete();
            // Quién la tocó (pasajero o conductor).
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            // El conductor de ese momento: si cancela, el viaje ya no lo tiene.
            $table->foreignId('conductor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->decimal('lat', 10, 7)->nullable();
            $table->decimal('lng', 10, 7)->nullable();
            $table->timestamp('atendida_at')->nullable();
            $table->foreignId('atendida_por')->nullable()->constrained('users')->nullOnDelete();
            $table->string('nota', 255)->nullable();
            $table->timestamps();

            $table->index('atendida_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('viaje_emergencias');
        Schema::table('viajes', function (Blueprint $table) {
            $table->dropColumn(['para_nombre', 'para_telefono']);
        });
    }
};
