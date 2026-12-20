<?php

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

if (config('app.env') !== 'staging' || DB::connection()->getDatabaseName() !== 'vitrina_load') {
    throw new RuntimeException('Las fotos de prueba solo se instalan en vitrina_load/staging.');
}

$fixtures = json_decode(file_get_contents('/results/fixtures.json'), true, flags: JSON_THROW_ON_ERROR);
$tiendas = array_column($fixtures['stores'], 'id');
$disco = Storage::disk('public');
foreach (['negocios', 'productos'] as $tabla) {
    $fuentes = glob(database_path("seeders/imagenes/catalogo/$tabla/*.webp"));
    if (! $fuentes) {
        throw new RuntimeException("Faltan las fotos de ejemplo de $tabla.");
    }
    $filas = DB::table($tabla)->whereIn($tabla === 'negocios' ? 'id' : 'negocio_id', $tiendas)
        ->orderBy('id')->get(['id', 'imagen']);
    $bytes = 0;
    $pendientes = [];
    foreach ($filas as $i => $fila) {
        $origen = $fuentes[$i % count($fuentes)];
        $nombre = pathinfo($origen, PATHINFO_FILENAME);
        $ruta = "$tabla/carga-{$fila->id}-$nombre.webp";
        if ($fila->imagen && $fila->imagen !== $ruta) {
            throw new RuntimeException("La imagen de $tabla {$fila->id} no pertenece a esta prueba.");
        }
        if (! $disco->exists($ruta) && ! $disco->put($ruta, file_get_contents($origen))) {
            throw new RuntimeException("No se pudo guardar $ruta.");
        }
        if (! $fila->imagen) {
            $pendientes[$fila->id] = $ruta;
        }
        $bytes += $disco->size($ruta);
    }
    DB::transaction(function () use ($pendientes, $tabla) {
        foreach ($pendientes as $id => $ruta) {
            DB::table($tabla)->where('id', $id)->whereNull('imagen')->update(['imagen' => $ruta]);
        }
    });
    printf("%s: %d archivos de %d fuentes, %d bytes.\n", $tabla, count($filas), count($fuentes), $bytes);
}
