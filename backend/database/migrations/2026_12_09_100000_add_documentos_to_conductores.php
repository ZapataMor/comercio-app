<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Transporte: los documentos del conductor (licencia, SOAT y revisión
 * técnico-mecánica), con la foto y la fecha en que vence cada uno. Con uno
 * vencido o sin subir no puede ponerse en línea.
 *
 * Los que ya estaban registrados no tienen documentos: quedan fuera de línea
 * hasta que los suban. El viaje que lleven en ese momento lo terminan.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('conductores', function (Blueprint $table) {
            // Fotos en el disco privado, como las de la cara y el vehículo (Conductor::urlFoto).
            $table->string('foto_licencia')->nullable()->after('foto_vehiculo');
            $table->date('licencia_vence')->nullable()->after('foto_licencia');
            $table->string('foto_soat')->nullable()->after('licencia_vence');
            $table->date('soat_vence')->nullable()->after('foto_soat');
            $table->string('foto_tecnomecanica')->nullable()->after('soat_vence');
            $table->date('tecnomecanica_vence')->nullable()->after('foto_tecnomecanica');
            // Vehículo nuevo: todavía no le toca la técnico-mecánica (el administrador lo revisa).
            $table->boolean('tecnomecanica_nueva')->default(false)->after('tecnomecanica_vence');
            // Un aprobado renovó un documento: sigue trabajando y el administrador lo mira.
            $table->timestamp('documentos_revisar_at')->nullable()->after('rechazo_motivo');
        });

        DB::table('conductores')->update(['en_linea' => false]);
        DB::table('viaje_ofertas')->where('estado', 'pendiente')->update(['estado' => 'retirada']);
    }

    public function down(): void
    {
        Schema::table('conductores', function (Blueprint $table) {
            $table->dropColumn(['foto_licencia', 'licencia_vence', 'foto_soat', 'soat_vence', 'foto_tecnomecanica', 'tecnomecanica_vence', 'tecnomecanica_nueva', 'documentos_revisar_at']);
        });
    }
};
