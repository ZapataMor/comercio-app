<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * El comerciante dice al aceptar en cuántos minutos tendrá listo el pedido.
 * Si se pasa, la app le pide confirmar que lo sigue preparando y cuántos
 * minutos más necesita; esos minutos se suman y se le cuentan al cliente.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pedidos', function (Blueprint $table) {
            // Minutos que el comerciante pidió de más sobre lo que prometió.
            $table->unsignedSmallInteger('minutos_extra')->default(0)->after('minutos_preparacion');
            // Cuántas veces pidió más tiempo.
            $table->unsignedTinyInteger('prorrogas')->default(0)->after('minutos_extra');
            // Se le avisó al equipo que se pasó del tiempo (se borra al pedir más).
            $table->timestamp('atraso_avisado_at')->nullable()->after('prorrogas');
        });
    }

    public function down(): void
    {
        Schema::table('pedidos', function (Blueprint $table) {
            $table->dropColumn(['minutos_extra', 'prorrogas', 'atraso_avisado_at']);
        });
    }
};
