<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * La duración de un servicio se elige en minutos, horas, días, semanas o
 * meses (hasta 12 meses = 518 400 minutos): ya no cabe en un smallint.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('servicios', fn (Blueprint $table) => $table->unsignedInteger('duracion_minutos')->default(30)->change());
    }

    public function down(): void
    {
        Schema::table('servicios', fn (Blueprint $table) => $table->unsignedSmallInteger('duracion_minutos')->default(30)->change());
    }
};
