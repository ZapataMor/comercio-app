<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tiendas eliminadas: el negocio que el administrador elimina o rechaza del
 * todo queda archivado (nadie lo ve) con cuándo, quién y por qué.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('negocios', function (Blueprint $table) {
            $table->timestamp('eliminado_at')->nullable()->index();
            $table->foreignId('eliminado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->string('eliminado_motivo')->nullable();
            $table->boolean('rechazo_definitivo')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('negocios', function (Blueprint $table) {
            $table->dropConstrainedForeignId('eliminado_por');
            $table->dropIndex(['eliminado_at']);
        });
        Schema::table('negocios', fn (Blueprint $table) => $table->dropColumn(['eliminado_at', 'eliminado_motivo', 'rechazo_definitivo']));
    }
};
