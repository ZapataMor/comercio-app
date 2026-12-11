<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * El cliente ve y responde la cotización desde la app: cuándo la abrió por
 * primera vez y quién la aprobó o rechazó desde allá (null si la marcó el negocio).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cotizaciones', function (Blueprint $table) {
            $table->timestamp('vista_cliente_at')->nullable()->after('enviada_at');
            $table->foreignId('respondida_por')->nullable()->after('rechazada_at')->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('cotizaciones', function (Blueprint $table) {
            $table->dropConstrainedForeignId('respondida_por');
            $table->dropColumn('vista_cliente_at');
        });
    }
};
