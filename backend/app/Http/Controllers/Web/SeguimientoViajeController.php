<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Viaje;
use App\Support\UbicacionDomiciliario;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

/**
 * La página pública para seguir un viaje en vivo: la abre la familia con el
 * enlace que le mandó el pasajero (o el conductor), sin la app ni una cuenta.
 *
 * Muestra lo justo para estar tranquilos: el conductor, su vehículo y placa,
 * por dónde va y a dónde se dirige. Nunca los celulares ni el nombre del
 * pasajero. Deja de funcionar una hora después de que el viaje termina.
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

        return response()->view('publico.seguimiento-viaje', ['viaje' => $viaje, 'estado' => self::estadoDe($viaje)])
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

    private function viaje(string $token): ?Viaje
    {
        $viaje = Viaje::with('conductor')->where('seguimiento', $token)->first();

        return $viaje?->seguimientoActivo() ? $viaje : null;
    }

    /**
     * @return array{estado: string, titulo: string, detalle: string, en_camino: bool, conductor: ?array, origen: array, parada: ?array, destino: array}
     */
    public static function estadoDe(Viaje $v): array
    {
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
}
