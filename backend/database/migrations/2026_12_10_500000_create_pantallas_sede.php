<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Pantalla de la sede: una tablet o un computador del taller que muestra un
 * código QR que cambia cada pocos segundos. El trabajador lo escanea con su app
 * y la llegada (o la salida) queda en esa sede (App\Gestion\PantallasSede).
 *
 * - pantallas_sede.token_hash: el equipo se reconoce con una cookie; aquí solo
 *   va su huella (sha256), como una contraseña.
 * - pantallas_sede.secreto: con él y la hora se calcula el código del QR.
 * - sedes.llegada_con_qr: en esa sede la llegada se marca solo con el código.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pantallas_sede', function (Blueprint $table) {
            $table->id();
            $table->foreignId('negocio_id')->constrained('negocios')->cascadeOnDelete();
            $table->foreignId('sede_id')->constrained('sedes')->cascadeOnDelete();
            $table->string('nombre', 60);
            $table->string('token_hash', 64)->unique();
            $table->string('secreto', 64);
            $table->foreignId('creada_por')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('vista_at')->nullable();
            $table->timestamp('quitada_at')->nullable();
            $table->timestamps();
            $table->index(['negocio_id', 'quitada_at']);
        });

        Schema::table('sedes', function (Blueprint $table) {
            $table->boolean('llegada_con_qr')->default(false)->after('activa');
        });
    }

    public function down(): void
    {
        Schema::table('sedes', function (Blueprint $table) {
            $table->dropColumn('llegada_con_qr');
        });
        Schema::dropIfExists('pantallas_sede');
    }
};
