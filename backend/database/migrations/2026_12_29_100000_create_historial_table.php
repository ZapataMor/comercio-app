<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Historial de actividad: cada inicio de sesión y cada acción de los usuarios
 * en la app y en el panel web de los negocios (ver App\Support\Historial).
 * Las acciones del administrador en su panel siguen en `admin_acciones`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('historial', function (Blueprint $table) {
            $table->id();
            // Sin llave foránea: lo que pasó se conserva aunque el negocio ya no exista.
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('negocio_id')->nullable()->index();
            // sesion | cuenta | negocios | pedidos… (Historial::GRUPOS)
            $table->string('grupo', 20);
            // Lo que se lee en el panel: «Hizo el pedido K7M2».
            $table->string('texto');
            // app | web
            $table->string('origen', 8);
            // Solo al entrar: «Samsung A15» o «Chrome en Windows».
            $table->string('dispositivo', 80)->nullable();
            $table->timestamp('created_at')->index();
            $table->index(['user_id', 'id']);
            $table->index(['grupo', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('historial');
    }
};
