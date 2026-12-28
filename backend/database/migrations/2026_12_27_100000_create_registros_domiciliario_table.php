<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Para ser domiciliario hay que mandar la placa, las fotos del vehículo, la
 * de la cara y la cédula, y que el administrador las apruebe en la web.
 *
 * Los que ya eran domiciliarios siguen siéndolo, sin registro.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('registros_domiciliario', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->string('placa', 10);
            // Rutas en el disco privado: se ven con un enlace firmado (RegistroDomiciliario::urlFoto).
            foreach (['placa', 'frente', 'lado', 'atras', 'persona', 'cedula_frente', 'cedula_atras'] as $foto) {
                $table->string('foto_'.$foto);
            }
            $table->timestamp('aprobado_at')->nullable();
            $table->foreignId('aprobado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('rechazado_at')->nullable();
            $table->string('rechazo_motivo')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('registros_domiciliario');
    }
};
