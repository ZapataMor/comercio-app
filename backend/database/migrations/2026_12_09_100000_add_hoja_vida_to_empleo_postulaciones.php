<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// La hoja de vida que adjunta quien se postula (opcional). El archivo va en el
// disco privado: solo se ve con un enlace firmado que reciben quien publicó la
// vacante y quien se postuló.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('empleo_postulaciones', function (Blueprint $table) {
            $table->string('hoja_vida')->nullable()->after('mensaje');
            $table->string('hoja_vida_nombre', 150)->nullable()->after('hoja_vida');
        });
    }

    public function down(): void
    {
        Schema::table('empleo_postulaciones', function (Blueprint $table) {
            $table->dropColumn(['hoja_vida', 'hoja_vida_nombre']);
        });
    }
};
