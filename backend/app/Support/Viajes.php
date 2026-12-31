<?php

namespace App\Support;

use App\Models\User;
use App\Models\Viaje;
use App\Models\ViajeOferta;
use App\Notifications\AvisoViaje;
use Illuminate\Support\Facades\DB;

/**
 * Lo común de Transporte: cómo se le muestra un viaje a cada quien, las
 * estrellas de conductores y pasajeros, cerrar las solicitudes vencidas y
 * los avisos push.
 */
class Viajes
{
    /** Cierra la solicitud si pasaron los minutos de búsqueda sin elegir a nadie. */
    public static function vencer(Viaje $viaje): Viaje
    {
        if ($viaje->vencido()) {
            DB::transaction(function () use ($viaje) {
                $viaje->update([
                    'estado' => 'cancelado',
                    'cancelado_at' => now(),
                    'cancelado_por' => 'sistema',
                    'motivo_cancelacion' => 'Ningún conductor fue elegido a tiempo.',
                ]);
                $viaje->ofertas()->where('estado', 'pendiente')->update(['estado' => 'rechazada']);
            });
            EnVivo::viaje($viaje);
        }

        return $viaje;
    }

    /** Minutos de búsqueda desde ahora (al pedir, al subir la tarifa o si el conductor cancela). */
    public static function nuevaExpiracion(): \Illuminate\Support\Carbon
    {
        return now()->addMinutes((int) config('viajes.minutos_busqueda'));
    }

    /**
     * Promedio de estrellas y viajes terminados de cada persona, como
     * conductor o como pasajero, contando también los programados con cupos.
     *
     * @param  list<int>  $ids
     * @return array<int, array{estrellas: float|null, viajes: int}>
     */
    public static function estadisticas(array $ids, string $como): array
    {
        if ($ids === []) {
            return [];
        }
        $columnaId = $como === 'conductor' ? 'conductor_id' : 'pasajero_id';
        $columnaEstrellas = $como === 'conductor' ? 'estrellas_conductor' : 'estrellas_pasajero';

        $viajes = Viaje::query()->whereIn($columnaId, $ids)->where('estado', 'terminado')
            ->groupBy($columnaId)
            ->selectRaw("{$columnaId} as uid, count(*) as viajes, sum({$columnaEstrellas}) as suma, count({$columnaEstrellas}) as votos")
            ->toBase()->get();
        // Un programado cuenta como un viaje del conductor, vayan los que vayan, si de verdad salió.
        $cuenta = $como === 'conductor' ? 'count(distinct case when s.inicio_at is not null then s.id end)' : 'count(case when s.inicio_at is not null then 1 end)';
        $programados = DB::table('salida_reservas as r')->join('salidas as s', 's.id', '=', 'r.salida_id')
            ->where('s.estado', 'terminada')->where('r.estado', 'confirmada')->whereIn($columnaId, $ids)
            ->groupBy($columnaId)
            ->selectRaw("{$columnaId} as uid, {$cuenta} as viajes, sum({$columnaEstrellas}) as suma, count({$columnaEstrellas}) as votos")
            ->get();

        return $viajes->concat($programados)->groupBy('uid')->map(fn ($filas) => [
            'estrellas' => ($votos = (int) $filas->sum('votos')) ? round($filas->sum('suma') / $votos, 1) : null,
            'viajes' => (int) $filas->sum('viajes'),
        ])->all();
    }

    /** Lo que el pasajero ve de un conductor (en una oferta o en su viaje). */
    public static function conductor(User $u, ?array $stats, bool $conContacto): array
    {
        $c = $u->conductor;

        return [
            'id' => $u->id,
            'nombre' => $u->nombre_completo,
            'telefono' => $conContacto ? $u->telefono : null,
            'vehiculo' => $c?->vehiculo,
            'marca' => $c?->marca,
            'color' => $c?->color,
            'placa' => $c?->placa,
            'foto_persona' => $c?->urlFoto('persona'),
            'foto_vehiculo' => $c?->urlFoto('vehiculo'),
            'estrellas' => $stats['estrellas'] ?? null,
            'viajes' => $stats['viajes'] ?? 0,
        ];
    }

    /**
     * Lo que el conductor ve del pasajero: el nombre completo y el celular solo
     * cuando lo lleva. Si lo pidieron para otra persona, es a ella a quien
     * recoge y llama; quien lo pidió va en `pidio`.
     */
    public static function pasajero(Viaje $v, ?array $stats, bool $conContacto): array
    {
        $u = $v->pasajero;
        $pidio = ['nombre' => $conContacto ? $u->nombre_completo : $u->name, 'telefono' => $conContacto ? $u->telefono : null];

        return ($v->para_nombre ? [
            'nombre' => $conContacto ? $v->para_nombre : $v->para(),
            'telefono' => $conContacto ? $v->para_telefono : null,
            'pidio' => $pidio,
        ] : $pidio + ['pidio' => null]) + [
            'id' => $u->id,
            'estrellas' => $stats['estrellas'] ?? null,
            'viajes' => $stats['viajes'] ?? 0,
        ];
    }

    /**
     * El viaje como lo ve `$yo` (pasajero o conductor). Al pasajero que
     * busca le llegan las ofertas pendientes, de la más barata a la más cara.
     */
    public static function payload(Viaje $v, User $yo, ?ViajeOferta $miOferta = null, ?float $kmHastaRecogida = null): array
    {
        $soyPasajero = $v->pasajero_id === $yo->id;
        $conConductor = in_array($v->estado, Viaje::CON_CONDUCTOR, true);
        // Los que ya se comprometieron para más tarde también se pueden llamar.
        $contacto = $conConductor || ($v->agendado() && $v->conductor_id !== null && in_array($yo->id, [$v->pasajero_id, $v->conductor_id], true));
        $v->loadMissing(['pasajero', 'conductor.conductor']);

        $ofertas = [];
        if ($soyPasajero && $v->buscando()) {
            $pendientes = $v->ofertas()->where('estado', 'pendiente')->with('conductor.conductor')
                ->orderBy('precio')->orderBy('minutos')->get();
            $stats = self::estadisticas($pendientes->pluck('conductor_id')->all(), 'conductor');
            $ofertas = $pendientes->map(fn (ViajeOferta $o) => [
                'id' => $o->id,
                'precio' => $o->precio,
                'minutos' => $o->minutos,
                'conductor' => self::conductor($o->conductor, $stats[$o->conductor_id] ?? null, false),
                'creada_at' => $o->created_at?->toIso8601String(),
            ])->values()->all();
        }

        $conductor = null;
        if ($v->conductor) {
            $stats = self::estadisticas([$v->conductor_id], 'conductor');
            $conductor = self::conductor($v->conductor, $stats[$v->conductor_id] ?? null, $contacto)
                // Dónde va: el pasajero lo ve acercarse en el mapa.
                + ['ubicacion' => $conConductor ? UbicacionDomiciliario::de($v->conductor) : null];
        }
        $statsPasajero = self::estadisticas([$v->pasajero_id], 'pasajero');

        return [
            'id' => $v->id,
            'soy' => $soyPasajero ? 'pasajero' : 'conductor',
            'estado' => $v->estado,
            'vehiculo' => $v->vehiculo,
            'origen' => ['texto' => $v->origen_texto, 'lat' => $v->origen_lat, 'lng' => $v->origen_lng],
            // Pasa primero por aquí (null: va directo).
            'parada' => $v->parada(),
            'destino' => ['texto' => $v->destino_texto, 'lat' => $v->destino_lat, 'lng' => $v->destino_lng],
            'distancia_m' => $v->distancia_m,
            'duracion_s' => $v->duracion_s,
            'precio_sugerido' => $v->precio_sugerido,
            'precio_ofrecido' => $v->precio_ofrecido,
            'precio_final' => $v->precio_final,
            // El primer conductor que acepte ese precio se queda con el viaje.
            'automatico' => (bool) $v->automatico,
            // Para quién lo pedí, si no soy yo.
            'para' => $soyPasajero && $v->para_nombre ? ['nombre' => $v->para_nombre, 'telefono' => $v->para_telefono] : null,
            // Para que la familia lo siga en vivo desde el navegador (sin la app).
            'seguimiento' => $v->enlaceSeguimiento($yo),
            // Para el botón «Emergencia», después del 123.
            'policia' => filled(config('viajes.policia.telefono')) ? config('viajes.policia') : null,
            'precio_maximo' => TarifaViaje::ofertaMaxima($v->precio_sugerido),
            'notas' => $v->notas,
            'expira_at' => $v->expira_at?->toIso8601String(),
            // «Recógeme mañana a las 5»: null si es para ahora.
            'programado_para' => $v->programado_para?->toIso8601String(),
            'creado_at' => $v->created_at?->toIso8601String(),
            'aceptado_at' => $v->aceptado_at?->toIso8601String(),
            'en_sitio_at' => $v->en_sitio_at?->toIso8601String(),
            'inicio_at' => $v->inicio_at?->toIso8601String(),
            'terminado_at' => $v->terminado_at?->toIso8601String(),
            'cancelado_at' => $v->cancelado_at?->toIso8601String(),
            'cancelado_por' => $v->cancelado_por,
            'motivo_cancelacion' => $v->motivo_cancelacion,
            'ofertas' => $ofertas,
            'conductor' => $conductor,
            'pasajero' => $soyPasajero ? null : self::pasajero($v, $statsPasajero[$v->pasajero_id] ?? null, $contacto || $v->estado === 'terminado'),
            // Las estrellas que YO di (al conductor si soy pasajero, y al revés).
            'mis_estrellas' => $soyPasajero ? $v->estrellas_conductor : $v->estrellas_pasajero,
            // Solo para el conductor que mira una solicitud.
            'mi_oferta' => $miOferta ? ['id' => $miOferta->id, 'precio' => $miOferta->precio, 'minutos' => $miOferta->minutos, 'estado' => $miOferta->estado] : null,
            'km_hasta_recogida' => $kmHastaRecogida !== null ? round($kmHastaRecogida, 1) : null,
        ];
    }

    /** Push a una o varias personas, sin romper nada si falla. */
    public static function avisar(mixed $destinatarios, Viaje $viaje, string $titulo, string $cuerpo, string $para = 'viaje'): void
    {
        Push::enviar($destinatarios, new AvisoViaje($viaje, $titulo, $cuerpo, $para));
    }

    /**
     * Dónde está el conductor, para saber qué solicitudes le quedan cerca. Vale
     * la última posición aunque el GPS lleve unos minutos sin señal.
     *
     * @return array{lat: float, lng: float, hace_segundos: int}|null
     */
    public static function posicion(User $u): ?array
    {
        $p = UbicacionDomiciliario::de($u, true);

        return $p && $p['hace_segundos'] <= (int) config('viajes.minutos_sin_senal') * 60 ? $p : null;
    }

    /** Conductores aprobados y en línea con ese vehículo, cerca del punto de recogida. */
    public static function conductoresCerca(Viaje $viaje): \Illuminate\Support\Collection
    {
        $radio = (float) config('viajes.radio_km');

        return User::query()
            ->whereHas('conductor', fn ($q) => $q->where('en_linea', true)->whereNotNull('aprobado_at')->where('vehiculo', $viaje->vehiculo))
            ->whereKeyNot($viaje->pasajero_id)
            ->whereNull('suspendido_at')->whereNull('eliminado_at')
            // Quien ya lleva a alguien no recibe solicitudes nuevas.
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('viajes as v2')
                ->whereColumn('v2.conductor_id', 'users.id')->whereIn('v2.estado', Viaje::CON_CONDUCTOR))
            // Ni a quien el pasajero ya le dijo que no, ni al que canceló este viaje.
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('viaje_ofertas as o')
                ->whereColumn('o.conductor_id', 'users.id')->where('o.viaje_id', $viaje->id)->where('o.estado', 'rechazada'))
            ->get()
            ->filter(function (User $u) use ($viaje, $radio) {
                $p = self::posicion($u);

                return $p !== null && TiempoEntrega::km($p['lat'], $p['lng'], $viaje->origen_lat, $viaje->origen_lng) <= $radio;
            })
            ->values();
    }

    /**
     * El viaje queda con el conductor de esa oferta. Va dentro de una
     * transacción con el viaje y el conductor ya bloqueados.
     */
    public static function asignar(Viaje $viaje, ViajeOferta $oferta): void
    {
        $viaje->update([
            'conductor_id' => $oferta->conductor_id,
            'precio_final' => $oferta->precio,
            'estado' => 'aceptado',
            'aceptado_at' => now(),
        ]);
        $viaje->enlaceSeguimiento();
        $oferta->update(['estado' => 'aceptada']);
        $viaje->ofertas()->whereKeyNot($oferta->id)->where('estado', 'pendiente')->update(['estado' => 'rechazada']);
        // Sus otras ofertas se retiran: ya va ocupado.
        ViajeOferta::where('conductor_id', $oferta->conductor_id)->where('viaje_id', '!=', $viaje->id)
            ->where('estado', 'pendiente')->update(['estado' => 'retirada']);
    }

    /** ¿Tiene esta persona un viaje en curso como conductor? */
    public static function conduciendo(User $u): ?Viaje
    {
        return Viaje::where('conductor_id', $u->id)->whereIn('estado', Viaje::CON_CONDUCTOR)->latest('id')->first();
    }

    public static function vehiculoTexto(string $vehiculo): string
    {
        return match ($vehiculo) {
            'carga' => 'acarreo',
            default => $vehiculo,
        };
    }

    public static function pesos(int $n): string
    {
        return '$'.number_format($n, 0, ',', '.');
    }
}
