<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Garantías y reclamos de «Pedidos a la medida».
 *
 * - cotizaciones.garantia_meses: lo que se le ofrece al cliente (sale en la
 *   hoja impresa); 0 = sin garantía. garantia_hasta se fija al entregar el
 *   trabajo (entrega + meses) y se puede corregir después.
 * - reclamos_garantia: lo que el cliente reporta de un trabajo entregado.
 *   recibido → en_revision → resuelto | no_procede. en_garantia dice si al
 *   reportarlo todavía estaba cubierto (fuera de garantía se puede atender
 *   igual, cobrándolo).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cotizaciones', function (Blueprint $table) {
            $table->unsignedTinyInteger('garantia_meses')->default(12)->after('notas');
            $table->date('garantia_hasta')->nullable()->after('entregado_at');
        });
        // Los trabajos ya entregados quedan con 12 meses desde su entrega.
        foreach (DB::table('cotizaciones')->whereNotNull('entregado_at')->get(['id', 'entregado_at']) as $c) {
            DB::table('cotizaciones')->where('id', $c->id)->update(['garantia_hasta' => date('Y-m-d', strtotime($c->entregado_at.' +12 months'))]);
        }

        Schema::create('reclamos_garantia', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->foreignId('cotizacion_id')->constrained('cotizaciones')->cascadeOnDelete();
            $table->unsignedInteger('numero');
            $table->foreignId('creado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('atiende_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('problema', 150);
            $table->text('detalle')->nullable();
            $table->json('fotos')->nullable();
            $table->date('reportado_el');
            $table->dateTime('revision_at')->nullable();
            $table->boolean('en_garantia')->default(true);
            $table->string('estado', 20)->default('recibido');
            $table->text('respuesta')->nullable();
            $table->timestamp('cerrado_at')->nullable();
            $table->timestamps();

            $table->unique(['negocio_id', 'numero']);
            $table->index(['negocio_id', 'estado', 'reportado_el']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reclamos_garantia');
        Schema::table('cotizaciones', fn (Blueprint $table) => $table->dropColumn(['garantia_meses', 'garantia_hasta']));
    }
};
