<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/**
 * Guarda cada foto que se sube (web o app) en un tamaño y formato livianos
 * para que las páginas y la app carguen rápido: lado mayor de hasta 1600 px
 * y en WebP (pesa un 25-35 % menos que JPEG con la misma calidad, y lo leen
 * todos los navegadores y la app). Si el servidor no tiene WebP en GD, se
 * guarda en JPEG. Una foto de cámara pesa 4-8 MB; así queda en ~100-250 KB.
 *
 * Lee JPEG, PNG, WebP, GIF, BMP y AVIF. Respeta la orientación EXIF (el
 * celular guarda la foto acostada y anota cómo girarla; Docker no trae la
 * extensión exif, así que se lee del archivo) y conserva la transparencia
 * en WebP. Nunca deja una foto más pesada de lo que llegó, y si algo no se
 * puede procesar (HEIC, foto gigante para la memoria), se guarda tal cual:
 * nunca se pierde la foto.
 */
class FotoOptimizada
{
    public const LADO_MAXIMO = 1600;

    private const CALIDAD_JPEG = 82;

    private const CALIDAD_WEBP = 80;

    // Tamaños de las tarjetas a densidad alta, sin alterar la foto de detalle.
    private const TARJETAS = ['negocios' => 800, 'productos' => 480];

    /** Una foto ya en buen formato, derecha y de este peso o menos, no se toca. */
    private const PESO_LIVIANO = 200 * 1024;

    /** Extensión con la que se guardan las fotos nuevas: «webp», o «jpg» si GD no tiene WebP. */
    public static function extension(): string
    {
        return function_exists('imagewebp') ? 'webp' : 'jpg';
    }

    /**
     * Devuelve la ruta pública ("/storage/..."). Con $nitida (códigos QR,
     * capturas con letra pequeña) se guarda sin pérdida: no se emborrona.
     */
    public static function guardar(UploadedFile $foto, string $carpeta, bool $nitida = false): string
    {
        return '/storage/'.self::guardarEn($foto, $carpeta, 'public', $nitida);
    }

    /**
     * Igual que guardar(), pero en el disco indicado y devolviendo la ruta
     * relativa al disco ("negocios/abc.webp"), como la da UploadedFile::store().
     */
    public static function guardarEn(UploadedFile $foto, string $carpeta, string $disco = 'public', bool $nitida = false): string
    {
        try {
            $archivo = $foto->getRealPath();
            $resultado = $archivo ? self::comprimir($archivo, (int) $foto->getSize(), self::extension(), $nitida) : null;
            if ($resultado) {
                $ruta = trim($carpeta, '/').'/'.Str::random(40).'.'.self::extension();
                if (Storage::disk($disco)->put($ruta, $resultado)) {
                    if ($disco === 'public') {
                        self::prepararTarjeta($ruta);
                    }

                    return $ruta;
                }
            }
        } catch (Throwable) {
            // Se guarda la original.
        }

        $ruta = (string) $foto->store($carpeta, $disco);
        if ($disco === 'public') {
            self::prepararTarjeta($ruta);
        }

        return $ruta;
    }

    private static function miniatura(string $ruta): string
    {
        return 'miniaturas/'.$ruta.'.webp';
    }

    private static function ladoTarjeta(string $ruta): ?int
    {
        // También admite subcarpetas de las fotos importadas del catálogo.
        if (! preg_match('~^(negocios|productos)/(?:[\w-]+/)*[\w.-]+\.(?:jpe?g|png|webp)$~iD', $ruta, $partes)) {
            return null;
        }

        return self::TARJETAS[strtolower($partes[1])];
    }

    /** Solo se ejecuta al subir una foto o preparar el catálogo existente. */
    public static function prepararTarjeta(string $ruta): bool
    {
        $lado = self::ladoTarjeta($ruta);
        if (! $lado || ! function_exists('imagewebp')) {
            return false;
        }
        try {
            $disco = Storage::disk('public');
            $destino = self::miniatura($ruta);
            if ($disco->exists($destino) || ! $disco->exists($ruta)) {
                return false;
            }
            $archivo = $disco->path($ruta);
            $info = @getimagesize($archivo);
            if (! $info || max($info[0], $info[1]) <= $lado || $info[2] === IMAGETYPE_GIF) {
                return false;
            }
            $peso = $disco->size($ruta);
            $bytes = self::comprimir($archivo, $peso, 'webp', lado: $lado);

            return $bytes && strlen($bytes) < $peso && $disco->put($destino, $bytes);
        } catch (Throwable) {
            // En un servidor sin soporte de lectura local queda la original.
            return false;
        }
    }

    /** El cliente puede seguir usando la original en catálogos sin preparar. */
    public static function tarjeta(?string $ruta): ?string
    {
        if (! $ruta || ! self::ladoTarjeta($ruta)) {
            return null;
        }
        $miniatura = self::miniatura($ruta);

        return is_file(Storage::disk('public')->path($miniatura)) ? '/storage/'.$miniatura : null;
    }

    public static function eliminarCatalogo(string|array $rutas): void
    {
        $archivos = (array) $rutas;
        foreach ((array) $rutas as $ruta) {
            if (self::ladoTarjeta($ruta)) {
                $archivos[] = self::miniatura($ruta);
            }
        }
        Storage::disk('public')->delete($archivos);
    }

    /**
     * Comprime una imagen ya guardada sin cambiarle el nombre ni el formato
     * (para aligerar las fotos que se subieron antes). Devuelve los bytes
     * ahorrados, o 0 si no valía la pena o no se pudo. Con $soloMedir no
     * escribe nada: solo dice cuánto se ahorraría.
     */
    public static function aligerarGuardada(string $ruta, string $disco = 'public', bool $soloMedir = false): int
    {
        $formato = match (strtolower(pathinfo($ruta, PATHINFO_EXTENSION))) {
            'jpg', 'jpeg' => 'jpg',
            'png' => 'png',
            'webp' => 'webp',
            default => null,
        };
        $almacen = Storage::disk($disco);
        if (! $formato || ($formato === 'webp' && ! function_exists('imagewebp')) || ! $almacen->exists($ruta)) {
            return 0;
        }
        try {
            $antes = $almacen->size($ruta);
            $bytes = self::comprimir($almacen->path($ruta), $antes, $formato, $formato === 'png');
            if (! $bytes || strlen($bytes) >= $antes || (! $soloMedir && ! $almacen->put($ruta, $bytes))) {
                return 0;
            }

            return $antes - strlen($bytes);
        } catch (Throwable) {
            return 0;
        }
    }

    /**
     * Achica, endereza y codifica la imagen en $formato (webp, jpg o png).
     * Devuelve null si ya estaba bien (liviana, derecha y del tamaño justo),
     * si no se puede leer o si el resultado pesaría más que el original.
     */
    private static function comprimir(string $archivo, int $peso, string $formato, bool $nitida = false, int $lado = self::LADO_MAXIMO): ?string
    {
        $info = @getimagesize($archivo);
        if (! $info || ! function_exists('imagecreatetruecolor')) {
            return null;
        }
        [$ancho, $alto, $tipo] = $info;
        $abrir = match ($tipo) {
            IMAGETYPE_JPEG => 'imagecreatefromjpeg',
            IMAGETYPE_PNG => 'imagecreatefrompng',
            IMAGETYPE_WEBP => 'imagecreatefromwebp',
            IMAGETYPE_GIF => 'imagecreatefromgif',
            IMAGETYPE_BMP => 'imagecreatefrombmp',
            IMAGETYPE_AVIF => 'imagecreatefromavif',
            default => null,
        };
        if (! $abrir || ! function_exists($abrir) || ! self::cabeEnMemoria($ancho * $alto)) {
            return null;
        }
        $orientacion = $tipo === IMAGETYPE_JPEG ? self::orientacion($archivo) : 1;
        $grande = max($ancho, $alto) > $lado;
        // Ya en el formato de destino, liviana, derecha y del tamaño justo: no se toca.
        $mismoFormato = match ($formato) {
            'webp' => $tipo === IMAGETYPE_WEBP,
            'jpg' => $tipo === IMAGETYPE_JPEG,
            'png' => $tipo === IMAGETYPE_PNG,
            default => false,
        };
        if ($mismoFormato && ! $grande && $orientacion === 1 && $peso <= self::PESO_LIVIANO) {
            return null;
        }

        $original = @$abrir($archivo);
        if (! $original) {
            return null;
        }
        $escala = min(1, $lado / max($ancho, $alto));
        $nuevoAncho = max(1, (int) round($ancho * $escala));
        $nuevoAlto = max(1, (int) round($alto * $escala));
        $imagen = imagecreatetruecolor($nuevoAncho, $nuevoAlto);
        if ($formato === 'jpg') {
            // JPEG no tiene transparencia: lo transparente queda sobre blanco.
            imagefill($imagen, 0, 0, imagecolorallocate($imagen, 255, 255, 255));
        } else {
            imagealphablending($imagen, false);
            imagesavealpha($imagen, true);
            imagefill($imagen, 0, 0, imagecolorallocatealpha($imagen, 255, 255, 255, 127));
        }
        imagecopyresampled($imagen, $original, 0, 0, 0, 0, $nuevoAncho, $nuevoAlto, $ancho, $alto);
        imagedestroy($original);
        $imagen = self::enderezar($imagen, $orientacion);

        ob_start();
        match ($formato) {
            'webp' => imagewebp($imagen, null, $nitida && defined('IMG_WEBP_LOSSLESS') ? IMG_WEBP_LOSSLESS : self::CALIDAD_WEBP),
            'png' => imagepng($imagen, null, 9),
            default => imagejpeg($imagen, null, self::CALIDAD_JPEG),
        };
        $bytes = (string) ob_get_clean();
        imagedestroy($imagen);

        if ($bytes === '') {
            return null;
        }
        // Si no hubo que achicarla ni enderezarla y no quedó más liviana, mejor la original
        // (siempre que el navegador la pueda mostrar tal cual).
        $seVeTalCual = in_array($tipo, [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP, IMAGETYPE_GIF], true);
        if (! $grande && $orientacion === 1 && $seVeTalCual && strlen($bytes) >= $peso) {
            return null;
        }

        return $bytes;
    }

    /**
     * ¿Alcanza la memoria de PHP para decodificarla? GD usa unos 5 bytes por
     * píxel (más la copia achicada). Quedarse sin memoria es un error fatal
     * que no se puede atrapar: mejor guardar la original.
     */
    private static function cabeEnMemoria(int $pixeles): bool
    {
        $limite = self::bytes((string) ini_get('memory_limit'));
        if ($limite <= 0) {
            return true; // Sin límite.
        }
        $necesaria = $pixeles * 5 + self::LADO_MAXIMO ** 2 * 5 * 2 + 16 * 1024 * 1024;

        return memory_get_usage(true) + $necesaria < $limite;
    }

    private static function bytes(string $valor): int
    {
        $numero = (int) $valor;

        return match (strtolower(substr(trim($valor), -1))) {
            'g' => $numero * 1024 ** 3,
            'm' => $numero * 1024 ** 2,
            'k' => $numero * 1024,
            default => $numero,
        };
    }

    /** Gira o voltea según la etiqueta EXIF (1 = ya está derecha). */
    private static function enderezar(\GdImage $imagen, int $orientacion): \GdImage
    {
        if (in_array($orientacion, [2, 4, 5, 7], true)) {
            imageflip($imagen, $orientacion === 4 ? IMG_FLIP_VERTICAL : IMG_FLIP_HORIZONTAL);
        }
        // imagerotate gira en sentido contrario a las agujas del reloj.
        $grados = match ($orientacion) {
            3, 4 => 180,
            5, 6 => 270,
            7, 8 => 90,
            default => 0,
        };
        if ($grados) {
            $girada = imagerotate($imagen, $grados, 0);
            if ($girada) {
                imagedestroy($imagen);

                return $girada;
            }
        }

        return $imagen;
    }

    /** Etiqueta de orientación EXIF de un JPEG (0x0112), leída de sus primeros 128 KB. */
    public static function orientacion(string $archivo): int
    {
        $datos = (string) @file_get_contents($archivo, false, null, 0, 131072);
        if (! str_starts_with($datos, "\xFF\xD8")) {
            return 1;
        }
        $i = 2;
        $largo = strlen($datos);
        while ($i + 4 <= $largo && $datos[$i] === "\xFF") {
            $marcador = ord($datos[$i + 1]);
            $tamano = unpack('n', substr($datos, $i + 2, 2))[1];
            if ($marcador === 0xE1 && substr($datos, $i + 4, 6) === "Exif\0\0") {
                return self::orientacionTiff(substr($datos, $i + 10, $tamano - 8));
            }
            if ($marcador === 0xDA) {
                break; // Empiezan los datos de la imagen: no hay EXIF.
            }
            $i += 2 + $tamano;
        }

        return 1;
    }

    private static function orientacionTiff(string $tiff): int
    {
        if (strlen($tiff) < 8) {
            return 1;
        }
        $le = substr($tiff, 0, 2) === 'II';
        $u16 = fn (int $p) => unpack($le ? 'v' : 'n', substr($tiff, $p, 2))[1] ?? 0;
        $u32 = fn (int $p) => unpack($le ? 'V' : 'N', substr($tiff, $p, 4))[1] ?? 0;
        $ifd = $u32(4);
        if ($ifd + 2 > strlen($tiff)) {
            return 1;
        }
        $entradas = $u16($ifd);
        for ($n = 0; $n < $entradas; $n++) {
            $p = $ifd + 2 + $n * 12;
            if ($p + 12 > strlen($tiff)) {
                break;
            }
            if ($u16($p) === 0x0112) {
                $valor = $u16($p + 8);

                return $valor >= 1 && $valor <= 8 ? $valor : 1;
            }
        }

        return 1;
    }
}
