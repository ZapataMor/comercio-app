<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Cuánto tarda normalmente cada producto en estar listo: prepararlo si es
 * comida, empacarlo si es otra cosa. Con eso el pedido promete el tiempo del
 * producto que más tarda.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('productos', function (Blueprint $table) {
            $table->unsignedSmallInteger('minutos_preparacion')->nullable()->after('domicilio');
        });

        // Productos que ya existían: la comida (y los que no tienen tipo) toma
        // el tiempo del negocio; lo demás, 5 minutos para empacar.
        $comida = DB::table('tipos_producto')->where('slug', 'comida')->value('id');
        DB::table('productos')->chunkById(500, function ($productos) use ($comida) {
            $tiempos = DB::table('negocios')->whereIn('id', $productos->pluck('negocio_id')->unique())
                ->pluck('tiempo_preparacion', 'id');
            foreach ($productos as $p) {
                $minutos = $p->tipo_producto_id === null || (int) $p->tipo_producto_id === (int) $comida
                    ? (int) ($tiempos[$p->negocio_id] ?? 20)
                    : 5;
                DB::table('productos')->where('id', $p->id)->update(['minutos_preparacion' => $minutos]);
            }
        });
    }

    public function down(): void
    {
        Schema::table('productos', function (Blueprint $table) {
            $table->dropColumn('minutos_preparacion');
        });
    }
};
