<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * La oferta de un domicilio listo vence: si en 10 minutos ningún domiciliario
 * lo toma, se retira y el comerciante decide si vuelve a avisar o le cuenta al
 * cliente que no hay domiciliario.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pedidos', function (Blueprint $table) {
            // Última vez que se les avisó a los domiciliarios.
            $table->timestamp('ofrecido_at')->nullable()->after('listo_at');
            // Pasaron los minutos sin que nadie lo tomara.
            $table->timestamp('oferta_vencida_at')->nullable()->after('ofrecido_at');
            // El comerciante le avisó al cliente que no hay domiciliario.
            $table->timestamp('sin_domiciliario_avisado_at')->nullable()->after('oferta_vencida_at');
            $table->index(['estado', 'oferta_vencida_at', 'ofrecido_at']);
        });
    }

    public function down(): void
    {
        Schema::table('pedidos', function (Blueprint $table) {
            $table->dropIndex(['estado', 'oferta_vencida_at', 'ofrecido_at']);
            $table->dropColumn(['ofrecido_at', 'oferta_vencida_at', 'sin_domiciliario_avisado_at']);
        });
    }
};
