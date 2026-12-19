<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * La galería de un servicio guarda la ruta pública («/storage/servicios/x.jpg»).
 * vitrina:grumar-de-prueba la guardaba sin «/storage/» y sus fotos no cargaban.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('servicios')->whereNotNull('galeria')->orderBy('id')->each(function ($servicio) {
            $fotos = json_decode($servicio->galeria, true);
            if (! is_array($fotos)) {
                return;
            }
            $corregidas = array_map(
                fn ($f) => is_string($f) && str_starts_with($f, 'servicios/') ? '/storage/'.$f : $f,
                $fotos,
            );
            if ($corregidas !== $fotos) {
                DB::table('servicios')->where('id', $servicio->id)->update(['galeria' => json_encode($corregidas)]);
            }
        });
    }

    /** Las rutas corregidas son las buenas: no hay nada que devolver. */
    public function down(): void {}
};
