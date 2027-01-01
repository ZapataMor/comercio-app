<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Salida;
use App\Models\User;
use App\Models\Viaje;
use App\Support\Salidas;
use App\Support\UbicacionDomiciliario;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

/**
 * La página pública para seguir un viaje en vivo: la abre la familia con el
 * enlace que le mandó el pasajero (o el conductor), sin la app ni una cuenta.
 *
 * Muestra lo justo para estar tranquilos: el conductor, su vehículo y placa,
 * por dónde va y a dónde se dirige. Dice quién lo comparte; si es el
 * conductor, también a quién lleva (solo el primer nombre). Nunca los
 * celulares. Deja de funcionar una hora después de que el viaje termina.
 *
 * Sirve igual para los viajes programados (Salida), desde que salen.
 */
class SeguimientoViajeController extends Controller
{
    public function ver(string $token): Response
    {
        $viaje = $this->viaje($token);
        if (! $viaje) {
            return response()->view('publico.seguimiento-viaje', ['viaje' => null], 410)->header('X-Robots-Tag', 'noindex');
        }
        $viaje->loadMissing('conductor.conductor');

        $quien = $viaje->compartidoPor($token);

        return response()->view('publico.seguimiento-viaje', [
            'viaje' => $viaje, 'estado' => self::estadoDe($viaje), 'codigo' => $token,
            'comparte' => $quien ? self::textoComparte($viaje, $quien) : null,
            'lleva' => $quien && $quien->id === $viaje->conductor_id ? self::aQuienLleva($viaje) : null,
        ])
            ->header('X-Robots-Tag', 'noindex')
            ->header('Referrer-Policy', 'no-referrer')
            ->header('Cache-Control', 'no-store');
    }

    /** Lo que la página pregunta cada pocos segundos. */
    public function estado(string $token): JsonResponse
    {
        $viaje = $this->viaje($token);
        abort_unless($viaje, 410, 'Este enlace ya no está activo.');

        return response()->json(self::estadoDe($viaje))->header('Cache-Control', 'no-store');
    }

    /** «Laura está compartiendo su ubicación contigo por seguridad». */
    private static function textoComparte(Viaje|Salida $v, User $quien): string
    {
        $que = match (true) {
            $quien->id === $v->conductor_id => 'su ubicación contigo',
            $v instanceof Viaje && $v->para_nombre !== null => "contigo el viaje de {$v->para()}",
            $v instanceof Salida && $v->esCarga() => 'contigo el viaje de su carga',
            default => 'su ubicación contigo',
        };
        $verbo = in_array($v->estado, [...Viaje::CON_CONDUCTOR, 'en_camino'], true) ? 'está compartiendo' : 'compartió';

        return "{$quien->name} {$verbo} {$que} por seguridad";
    }

    /**
     * A quién lleva el conductor que comparte. Del pasajero, solo el primer
     * nombre: no fue él quien mandó el enlace. En un programado, cuántos van.
     */
    private static function aQuienLleva(Viaje|Salida $v): ?string
    {
        if ($v instanceof Viaje) {
            return $v->para_nombre ? $v->para() : ($v->pasajero ? Str::before($v->pasajero->name, ' ') : null);
        }
        $n = (int) $v->confirmadas()->sum('cupos');

        return match (true) {
            $n === 0 => null,
            $v->esCarga() => $n === 1 ? '1 espacio de carga' : "{$n} espacios de carga",
            default => $n === 1 ? '1 pasajero' : "{$n} pasajeros",
        };
    }

    private function viaje(string $codigo): Viaje|Salida|null
    {
        $token = substr($codigo, 0, 32);
        $viaje = Viaje::with('conductor')->where('seguimiento', $token)->first()
            ?? Salida::with('conductor')->where('seguimiento', $token)->first();

        return $viaje?->seguimientoActivo() ? $viaje : null;
    }

    /**
     * @return array{estado: string, titulo: string, detalle: string, en_camino: bool, conductor: ?array, origen: array, parada: ?array, destino: array}
     */
    public static function estadoDe(Viaje|Salida $v): array
    {
        if ($v instanceof Salida) {
            return self::estadoDeSalida($v);
        }
        $destino = $v->destino_texto ?: 'su destino';
        $enCamino = in_array($v->estado, Viaje::CON_CONDUCTOR, true);
        // Su última posición, aunque el GPS lleve unos minutos sin señal (se dice cuánto).
        $posicion = $enCamino ? UbicacionDomiciliario::de($v->conductor, true) : null;
        [$titulo, $detalle] = match ($v->estado) {
            'aceptado' => ['El conductor va a recogerlo', 'Va camino al punto de recogida.'],
            'en_sitio' => ['El conductor llegó a recogerlo', 'Está esperando en el punto de recogida.'],
            'en_curso' => ["Va camino a {$destino}", 'Ya se subió al vehículo.'],
            'terminado' => ['Llegó a su destino', 'El viaje terminó a las '.$v->terminado_at?->format('g:i a').'.'],
            default => ['El viaje se canceló', 'No se llegó a hacer.'],
        };

        return [
            'estado' => $v->estado,
            'titulo' => $titulo,
            'detalle' => $detalle,
            'en_camino' => $enCamino,
            'conductor' => $posicion,
            'origen' => ['texto' => $v->origen_texto, 'lat' => $v->origen_lat, 'lng' => $v->origen_lng],
            'parada' => $v->parada(),
            'destino' => ['texto' => $v->destino_texto, 'lat' => $v->destino_lat, 'lng' => $v->destino_lng],
        ];
    }

    /** Los municipios van con su punto; dentro del mismo no se sabe a qué sitio va. */
    private static function estadoDeSalida(Salida $s): array
    {
        $enCamino = $s->estado === 'en_camino';
        $posicion = $enCamino ? UbicacionDomiciliario::de($s->conductor, true) : null;
        // La de antes de salir (otro día, otro sitio) solo confundiría.
        if ($posicion && $posicion['hace_segundos'] > $s->inicio_at->diffInSeconds(now()) + 300) {
            $posicion = null;
        }
        $hora = fn ($f) => $f->format('g:i').($f->hour < 12 ? ' a. m.' : ' p. m.');
        $nada = ['lat' => null, 'lng' => null];
        $mismo = $s->origen === $s->destino;

        return [
            'estado' => $s->estado,
            'titulo' => $enCamino ? ($mismo ? "Va en camino por {$s->destino}" : "Va camino a {$s->destino}") : ($mismo ? 'El viaje terminó' : "Llegó a {$s->destino}"),
            'detalle' => $enCamino ? "Salió de {$s->origen} a las {$hora($s->inicio_at)}" : "El viaje terminó a las {$hora($s->terminada_at)}",
            'en_camino' => $enCamino,
            'conductor' => $posicion,
            'origen' => ['texto' => $s->origen] + (Salidas::punto($s->origen) ?? $nada),
            'parada' => null,
            'destino' => ['texto' => $s->destino] + ($mismo ? $nada : (Salidas::punto($s->destino) ?? $nada)),
        ];
    }
}
