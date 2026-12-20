<?php

use App\Models\User;
use App\Support\FotoOptimizada;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

// Toda foto que se sube queda liviana para que las páginas carguen rápido:
// lado mayor ≤ 1600 px, derecha y en WebP (o JPEG si el servidor no tiene WebP).

beforeEach(fn () => Storage::fake('public'));

/** Imagen con algo de detalle (un degradado) para que comprimir se note. */
function lienzoDePrueba(int $ancho, int $alto, bool $transparente = false): GdImage
{
    $im = imagecreatetruecolor($ancho, $alto);
    if ($transparente) {
        imagealphablending($im, false);
        imagesavealpha($im, true);
        imagefill($im, 0, 0, imagecolorallocatealpha($im, 0, 0, 0, 127));
        imagefilledrectangle($im, (int) ($ancho / 4), (int) ($alto / 4), (int) ($ancho * 3 / 4), (int) ($alto * 3 / 4), imagecolorallocate($im, 30, 90, 200));

        return $im;
    }
    for ($x = 0; $x < $ancho; $x += 8) {
        imagefilledrectangle($im, $x, 0, $x + 7, $alto, imagecolorallocate($im, (int) (255 * $x / $ancho), 120, 40));
    }

    return $im;
}

function archivoDePrueba(string $bytes, string $nombre, string $tipo): UploadedFile
{
    $ruta = tempnam(sys_get_temp_dir(), 'foto').'-'.$nombre;
    file_put_contents($ruta, $bytes);

    return new UploadedFile($ruta, $nombre, $tipo, null, true);
}

/** JPEG de $ancho×$alto; con $orientacion, lleva la etiqueta EXIF como las fotos de cámara. */
function jpegDePrueba(int $ancho, int $alto, ?int $orientacion = null): UploadedFile
{
    ob_start();
    imagejpeg(lienzoDePrueba($ancho, $alto), null, 95);
    $jpeg = (string) ob_get_clean();
    if ($orientacion) {
        // TIFF little endian con una sola entrada: Orientation (0x0112), SHORT, 1 valor.
        $tiff = 'II'.pack('v', 42).pack('V', 8).pack('v', 1)
            .pack('v', 0x0112).pack('v', 3).pack('V', 1).pack('v', $orientacion).pack('v', 0)
            .pack('V', 0);
        $app1 = "Exif\0\0".$tiff;
        $jpeg = "\xFF\xD8\xFF\xE1".pack('n', strlen($app1) + 2).$app1.substr($jpeg, 2);
    }

    return archivoDePrueba($jpeg, 'foto.jpg', 'image/jpeg');
}

function guardadaPublica(string $publica): string
{
    return Storage::disk('public')->get(substr($publica, strlen('/storage/')));
}

function medidasGuardada(string $publica): array
{
    return array_slice(getimagesizefromstring(guardadaPublica($publica)), 0, 2);
}

it('achica una foto grande de cámara a 1600 px y la guarda en el formato liviano', function () {
    $foto = jpegDePrueba(3200, 2400);
    $ruta = FotoOptimizada::guardar($foto, 'propiedades');

    expect($ruta)->toStartWith('/storage/propiedades/')->toEndWith('.'.FotoOptimizada::extension())
        ->and(medidasGuardada($ruta))->toBe([1600, 1200])
        ->and(strlen(guardadaPublica($ruta)))->toBeLessThan($foto->getSize());
});

it('guarda en WebP cuando el servidor lo soporta', function () {
    $ruta = FotoOptimizada::guardar(jpegDePrueba(2400, 1800), 'productos');

    expect($ruta)->toEndWith('.webp')
        ->and(getimagesizefromstring(guardadaPublica($ruta))[2])->toBe(IMAGETYPE_WEBP);
})->skip(! function_exists('imagewebp'), 'GD sin WebP');

it('crea una tarjeta ligera al subir y elimina las dos versiones juntas', function (string $carpeta, int $lado) {
    $ruta = FotoOptimizada::guardarEn(jpegDePrueba(1500, 1050), $carpeta);
    $tarjeta = FotoOptimizada::tarjeta($ruta);
    expect($tarjeta)->toStartWith('/storage/miniaturas/')
        ->and(medidasGuardada($tarjeta)[0])->toBe($lado)
        ->and(medidasGuardada('/storage/'.$ruta)[0])->toBe(1500)
        ->and(strlen(guardadaPublica($tarjeta)))->toBeLessThan(Storage::disk('public')->size($ruta))
        ->and(FotoOptimizada::prepararTarjeta($ruta))->toBeFalse();
    FotoOptimizada::eliminarCatalogo($ruta);
    Storage::disk('public')->assertMissing([$ruta, substr($tarjeta, strlen('/storage/'))]);
})->with([['negocios', 800], ['productos', 480]])->skip(! function_exists('imagewebp'), 'GD sin WebP');

it('evita las miniaturas de fotografías pequeñas o privadas', function () {
    Storage::fake('local');
    $pequena = FotoOptimizada::guardarEn(jpegDePrueba(320, 240), 'productos');
    $privada = FotoOptimizada::guardarEn(jpegDePrueba(1200, 900), 'productos', 'local');
    expect(FotoOptimizada::tarjeta($pequena))->toBeNull()
        ->and(FotoOptimizada::tarjeta($privada))->toBeNull()
        ->and(FotoOptimizada::prepararTarjeta('productos/../otra/foto.png'))->toBeFalse();
    Storage::disk('public')->assertMissing($privada);
});

it('prepara el catálogo existente y sirve las miniaturas sin perder la foto de detalle', function () {
    $tienda = User::factory()->create()->negocio()->create(['nombre' => 'Mercado', 'activo' => true]);
    $producto = $tienda->productos()->create(['nombre' => 'Arroz', 'precio' => 2200]);
    $tienda->forceFill(['imagen' => 'negocios/demo/mercado.jpg'])->save();
    $producto->forceFill(['imagen' => 'productos/demo/arroz.jpg'])->save();
    $original = jpegDePrueba(1500, 1050)->get();
    $disco = Storage::disk('public');
    $disco->put($tienda->imagen, $original);
    $disco->put($producto->imagen, $original);
    $listado = '/api/negocios?seccion=productos&vista=tarjetas';
    $detalle = "/api/negocios/{$tienda->id}?por_pagina=30&seccion=productos";
    $this->getJson($listado)->assertOk()->assertJsonPath('negocios.0.imagen', '/storage/'.$tienda->imagen);
    $this->getJson($detalle)->assertOk()->assertJsonPath('productos.0.imagen_tarjeta', null);

    $this->artisan('vitrina:preparar-tarjetas')->assertSuccessful();
    $portada = FotoOptimizada::tarjeta($tienda->imagen);
    $foto = FotoOptimizada::tarjeta($producto->imagen);
    expect($portada)->not->toBeNull()->and($foto)->not->toBeNull();
    $this->getJson($listado)->assertOk()->assertJsonPath('negocios.0.imagen', $portada);
    $this->getJson($detalle)->assertOk()
        ->assertJsonPath('negocio.imagen_tarjeta', $portada)
        ->assertJsonPath('negocio.imagen', '/storage/'.$tienda->imagen)
        ->assertJsonPath('productos.0.imagen_tarjeta', $foto)
        ->assertJsonPath('productos.0.imagen', '/storage/'.$producto->imagen);
    $this->getJson('/api/negocios')->assertOk()->assertJsonPath('negocios.0.imagen', '/storage/'.$tienda->imagen);
    expect($disco->get($producto->imagen))->toBe($original);
})->skip(! function_exists('imagewebp'), 'GD sin WebP');

it('lee la orientación EXIF y deja la foto derecha', function () {
    $foto = jpegDePrueba(2400, 1600, 6);
    expect(FotoOptimizada::orientacion($foto->getRealPath()))->toBe(6);

    // Acostada en el archivo, de pie al verla.
    expect(medidasGuardada(FotoOptimizada::guardar($foto, 'propiedades')))->toBe([1067, 1600]);
});

it('nunca deja una foto más pesada de lo que llegó', function () {
    $foto = jpegDePrueba(300, 200);
    $ruta = FotoOptimizada::guardar($foto, 'propiedades');

    expect(strlen(guardadaPublica($ruta)))->toBeLessThanOrEqual($foto->getSize())
        ->and(medidasGuardada($ruta))->toBe([300, 200]);
});

it('una foto WebP grande también se achica (antes pasaba sin tocar)', function () {
    ob_start();
    imagewebp(lienzoDePrueba(3000, 2000), null, 95);
    $ruta = FotoOptimizada::guardar(archivoDePrueba((string) ob_get_clean(), 'foto.webp', 'image/webp'), 'servicios');

    expect(medidasGuardada($ruta))->toBe([1600, 1067]);
})->skip(! function_exists('imagewebp'), 'GD sin WebP');

it('un PNG grande queda achicado y conserva la transparencia en WebP', function () {
    ob_start();
    imagepng(lienzoDePrueba(2400, 2400, transparente: true));
    $ruta = FotoOptimizada::guardar(archivoDePrueba((string) ob_get_clean(), 'logo.png', 'image/png'), 'negocios');

    expect(medidasGuardada($ruta))->toBe([1600, 1600]);
    $im = imagecreatefromstring(guardadaPublica($ruta));
    // La esquina era transparente y lo sigue siendo (127 = del todo transparente).
    expect(imagecolorsforindex($im, imagecolorat($im, 0, 0))['alpha'])->toBe(127);
})->skip(! function_exists('imagewebp'), 'GD sin WebP');

it('un código QR se guarda sin pérdida para que se pueda escanear', function () {
    $qr = imagecreatetruecolor(900, 900);
    imagefill($qr, 0, 0, imagecolorallocate($qr, 255, 255, 255));
    for ($i = 0; $i < 900; $i += 60) {
        imagefilledrectangle($qr, $i, $i, $i + 29, $i + 29, imagecolorallocate($qr, 0, 0, 0));
    }
    ob_start();
    imagepng($qr);
    $ruta = FotoOptimizada::guardar(archivoDePrueba((string) ob_get_clean(), 'qr.png', 'image/png'), 'cuentas-pago', nitida: true);

    $guardado = imagecreatefromstring(guardadaPublica($ruta));
    // Sin pérdida: los bordes siguen siendo negro y blanco puros.
    expect(imagecolorat($guardado, 29, 29) & 0xFFFFFF)->toBe(0x000000)
        ->and(imagecolorat($guardado, 30, 30) & 0xFFFFFF)->toBe(0xFFFFFF);
})->skip(! function_exists('imagewebp'), 'GD sin WebP');

it('guarda en el disco privado y devuelve la ruta relativa', function () {
    Storage::fake('local');
    $ruta = FotoOptimizada::guardarEn(jpegDePrueba(3200, 2400), 'referencias-entrega', 'local');

    expect($ruta)->toStartWith('referencias-entrega/')->toEndWith('.'.FotoOptimizada::extension())
        ->and(array_slice(getimagesizefromstring(Storage::disk('local')->get($ruta)), 0, 2))->toBe([1600, 1200]);
    Storage::disk('public')->assertMissing($ruta);
});

it('lo que no sabe procesar lo guarda sin tocar', function () {
    $ruta = FotoOptimizada::guardar(UploadedFile::fake()->create('foto.heic', 50, 'image/heic'), 'propiedades');

    Storage::disk('public')->assertExists(substr($ruta, strlen('/storage/')));
});

it('aligera una foto ya guardada sin cambiarle el nombre ni el formato', function () {
    $foto = jpegDePrueba(3200, 2400);
    Storage::disk('public')->put('productos/vieja.jpg', file_get_contents($foto->getRealPath()));
    $antes = Storage::disk('public')->size('productos/vieja.jpg');

    expect(FotoOptimizada::aligerarGuardada('productos/vieja.jpg', 'public', soloMedir: true))->toBeGreaterThan(0)
        ->and(Storage::disk('public')->size('productos/vieja.jpg'))->toBe($antes);

    $ahorro = FotoOptimizada::aligerarGuardada('productos/vieja.jpg');
    $bytes = Storage::disk('public')->get('productos/vieja.jpg');
    expect($ahorro)->toBe($antes - strlen($bytes))
        ->and(array_slice(getimagesizefromstring($bytes), 0, 3))->toBe([1600, 1200, IMAGETYPE_JPEG]);

    // Ya optimizada: la segunda vez no hay nada que hacer.
    expect(FotoOptimizada::aligerarGuardada('productos/vieja.jpg'))->toBe(0);
});

it('el comando aligera las fotos subidas antes; con --probar no cambia nada', function () {
    Storage::fake('local');
    $grande = file_get_contents(jpegDePrueba(3200, 2400)->getRealPath());
    Storage::disk('public')->put('negocios/portada.jpg', $grande);
    Storage::disk('local')->put('comprobantes/pago.jpg', $grande);
    Storage::disk('local')->put('hojas-de-vida/cv.jpg', $grande);

    $this->artisan('vitrina:aligerar-fotos', ['--probar' => true])->assertSuccessful();
    expect(Storage::disk('public')->size('negocios/portada.jpg'))->toBe(strlen($grande));

    $this->artisan('vitrina:aligerar-fotos', ['--force' => true])
        ->expectsOutputToContain('2 de 2 fotos quedaron más livianas')
        ->assertSuccessful();
    expect(Storage::disk('public')->size('negocios/portada.jpg'))->toBeLessThan(strlen($grande))
        ->and(Storage::disk('local')->size('comprobantes/pago.jpg'))->toBeLessThan(strlen($grande))
        // Las hojas de vida son documentos: no se tocan.
        ->and(Storage::disk('local')->size('hojas-de-vida/cv.jpg'))->toBe(strlen($grande));
});
