<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Transporte: el conductor sube la foto de su cara y la de su vehículo, y el
 * administrador lo aprueba antes de que pueda ponerse en línea.
 *
 * Los que ya estaban registrados no tienen fotos: quedan fuera de línea hasta
 * que las suban y los aprueben. El viaje que lleven en ese momento lo terminan.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('conductores', function (Blueprint $table) {
            // Rutas en el disco privado: se ven con un enlace firmado (Conductor::urlFoto).
            $table->string('foto_persona')->nullable()->after('placa');
            $table->string('foto_vehiculo')->nullable()->after('foto_persona');
            $table->timestamp('aprobado_at')->nullable()->after('en_linea');
            $table->foreignId('aprobado_por')->nullable()->after('aprobado_at')->constrained('users')->nullOnDelete();
            $table->timestamp('rechazado_at')->nullable()->after('aprobado_por');
            $table->string('rechazo_motivo')->nullable()->after('rechazado_at');
        });

        DB::table('conductores')->update(['en_linea' => false]);
        DB::table('viaje_ofertas')->where('estado', 'pendiente')->update(['estado' => 'retirada']);
    }

    public function down(): void
    {
        Schema::table('conductores', function (Blueprint $table) {
            $table->dropConstrainedForeignId('aprobado_por');
            $table->dropColumn(['foto_persona', 'foto_vehiculo', 'aprobado_at', 'rechazado_at', 'rechazo_motivo']);
        });
    }
};
