<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Cuánto demora el negocio en entregar lo que le encargan (un tejido, un
 * arreglo…), aparte de lo que dura la cita. Vacío: termina en la misma cita.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('servicios', fn (Blueprint $table) => $table->unsignedInteger('entrega_minutos')->nullable()->after('duracion_minutos'));
        // Lo que prometía el servicio el día que se pidió la cita.
        Schema::table('citas', fn (Blueprint $table) => $table->unsignedInteger('entrega_minutos')->nullable()->after('precio'));

        // Una «duración» de un día o más era en realidad la demora: así nunca
        // había una hora libre para la cita.
        DB::table('servicios')->where('duracion_minutos', '>=', 1440)
            ->update(['entrega_minutos' => DB::raw('duracion_minutos')]);
        DB::table('servicios')->where('duracion_minutos', '>=', 1440)->update(['duracion_minutos' => 30]);
    }

    public function down(): void
    {
        DB::table('servicios')->where('entrega_minutos', '>=', 1440)->where('entrega_minutos', '<=', 518400)
            ->update(['duracion_minutos' => DB::raw('entrega_minutos')]);
        Schema::table('citas', fn (Blueprint $table) => $table->dropColumn('entrega_minutos'));
        Schema::table('servicios', fn (Blueprint $table) => $table->dropColumn('entrega_minutos'));
    }
};
