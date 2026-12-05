<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Un cliente bloquea a un domiciliario que le llevó un pedido: ese
 * domiciliario deja de ver los pedidos que le llevó y no le llegan (ni puede
 * tomar) los nuevos de ese cliente. Ver App\Models\BloqueoDomiciliario.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('bloqueos_domiciliario', function (Blueprint $table) {
            $table->id();
            // Quien bloquea (el cliente).
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('domiciliario_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['user_id', 'domiciliario_id']);
            $table->index('domiciliario_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bloqueos_domiciliario');
    }
};
