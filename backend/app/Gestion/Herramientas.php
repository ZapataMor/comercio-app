<?php

namespace App\Gestion;

use App\Models\Herramienta;
use App\Models\HerramientaEvento;
use App\Models\InventarioArticulo;
use App\Models\Negocio;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Reglas de las herramientas con hoja de vida.
 *
 * - Cada herramienta física tiene un código (PUL-01) y todo lo que le pasa
 *   queda en su hoja de vida (herramienta_eventos).
 * - La existencia del artículo es cuántas no están de baja: llegar suma una
 *   entrada y darla de baja, una salida (App\Gestion\Inventario::mover).
 * - Con «cada cuántos días» el próximo mantenimiento se calcula solo desde
 *   el último que se registró.
 */
final class Herramientas
{
    /** Cuántas se pueden añadir de una vez. */
    public const MAXIMO_POR_VEZ = 100;

    /**
     * Añade $n herramientas al artículo, cada una con su código y su alta en
     * la hoja de vida. Con $mover suma la entrada a la existencia.
     *
     * @param  array{comprada_el?: ?string, costo?: ?int, sede_id?: ?int, cada_dias?: ?int, serial?: ?string, nota?: ?string}  $datos
     * @return Collection<int, Herramienta>
     */
    public static function agregar(InventarioArticulo $articulo, int $n, ?User $quien = null, array $datos = [], bool $mover = true): Collection
    {
        if (! $articulo->esHerramienta()) {
            throw ValidationException::withMessages(['cantidad' => '«'.$articulo->nombre.'» es un material: se cuenta con entradas y salidas.']);
        }
        if ($n < 1 || $n > self::MAXIMO_POR_VEZ) {
            throw ValidationException::withMessages(['cantidad' => 'Escribe cuántas llegaron: de 1 a '.self::MAXIMO_POR_VEZ.'.']);
        }

        return DB::transaction(function () use ($articulo, $n, $quien, $datos, $mover) {
            $negocio = $articulo->negocio()->lockForUpdate()->firstOrFail();
            $codigos = self::siguientesCodigos($negocio, self::prefijo($articulo->nombre), $n);
            $fecha = isset($datos['comprada_el']) ? Carbon::parse($datos['comprada_el']) : today();
            $cada = isset($datos['cada_dias']) ? (int) $datos['cada_dias'] : null;
            $costo = isset($datos['costo']) ? (int) $datos['costo'] : null;

            $nuevas = collect($codigos)->map(function (string $codigo) use ($articulo, $negocio, $quien, $datos, $fecha, $cada, $costo, $n) {
                $h = new Herramienta([
                    'articulo_id' => $articulo->id,
                    'codigo' => $codigo,
                    'serial' => $n === 1 ? self::texto($datos['serial'] ?? null) : null,
                    'sede_id' => array_key_exists('sede_id', $datos) ? $datos['sede_id'] : $articulo->sede_id,
                    'comprada_el' => $datos['comprada_el'] ?? null,
                    'costo' => $costo ?? $articulo->costo,
                    'cada_dias' => $cada,
                    'proximo_mantenimiento' => $cada ? $fecha->copy()->addDays($cada) : null,
                ]);
                $h->negocio()->associate($negocio);
                $h->save();
                $h->eventos()->create([
                    'user_id' => $quien?->id,
                    'tipo' => 'alta',
                    'fecha' => $fecha,
                    'descripcion' => self::texto($datos['nota'] ?? null),
                    'costo' => $costo,
                    'estado_despues' => 'disponible',
                ]);

                return $h;
            });

            if ($mover) {
                Inventario::mover($articulo, 'entrada', $n, $quien, 'Llegaron: '.self::rango($codigos));
            }

            return $nuevas;
        });
    }

    /** Cambia el estado y lo anota. Pasar a «baja» la saca de la existencia y no se deshace. */
    public static function cambiarEstado(Herramienta $h, string $estado, ?User $quien = null, ?string $nota = null, ?Carbon $fecha = null): HerramientaEvento
    {
        if (! isset(Herramienta::ESTADOS[$estado])) {
            throw ValidationException::withMessages(['estado' => 'Elige un estado.']);
        }
        if ($h->deBaja()) {
            throw ValidationException::withMessages(['estado' => $h->codigo.' ya está de baja.']);
        }
        if ($h->estado === $estado) {
            throw ValidationException::withMessages(['estado' => $h->codigo.' ya está «'.$h->estadoTexto().'».']);
        }
        if (in_array($estado, ['danada', 'baja'], true) && blank($nota)) {
            throw ValidationException::withMessages(['nota' => $estado === 'baja' ? 'Cuenta por qué sale del negocio: se perdió, se vendió, no tiene arreglo…' : 'Cuenta qué le pasó.']);
        }

        return DB::transaction(function () use ($h, $estado, $quien, $nota, $fecha) {
            $antes = $h->estado;
            $h->estado = $estado;
            if ($estado === 'baja') {
                $h->baja_at = $fecha ? $fecha->copy()->setTimeFrom(now()) : now();
                $h->proximo_mantenimiento = null;
            }
            $h->save();
            if ($estado === 'baja') {
                Inventario::mover($h->articulo, 'salida', 1, $quien, 'De baja '.$h->codigo.': '.Str::limit(trim((string) $nota), 200));
            }

            return $h->eventos()->create([
                'user_id' => $quien?->id,
                'tipo' => $estado === 'baja' ? 'baja' : 'estado',
                'fecha' => $fecha ?? today(),
                'descripcion' => self::texto($nota),
                'estado_antes' => $antes,
                'estado_despues' => $estado,
            ]);
        });
    }

    /** Quién la tiene a cargo (null: nadie). */
    public static function asignar(Herramienta $h, ?User $responsable, ?User $quien = null, ?string $nota = null): HerramientaEvento
    {
        if ($h->deBaja()) {
            throw ValidationException::withMessages(['user_id' => $h->codigo.' está de baja.']);
        }
        if ($h->user_id === $responsable?->id) {
            throw ValidationException::withMessages(['user_id' => $responsable ? $responsable->name.' ya la tiene.' : 'Ya no la tiene nadie.']);
        }
        $antes = $h->responsable?->name;

        return DB::transaction(function () use ($h, $responsable, $quien, $nota, $antes) {
            $h->responsable()->associate($responsable);
            $h->save();
            $texto = $responsable
                ? 'Ahora la tiene '.$responsable->name.($antes ? ' (antes '.$antes.')' : '').'.'
                : 'Ya no la tiene nadie'.($antes ? ' (antes '.$antes.')' : '').'.';

            return $h->eventos()->create([
                'user_id' => $quien?->id,
                'tipo' => 'asignacion',
                'fecha' => today(),
                'descripcion' => $texto.(filled($nota) ? ' '.trim($nota) : ''),
            ]);
        });
    }

    /**
     * Registra un mantenimiento. Con «quedó lista» una herramienta en
     * mantenimiento o dañada vuelve a estar disponible.
     *
     * @param  array{fecha: string, clase: string, descripcion: string, costo?: ?int, hecho_por?: ?string, queda_lista?: bool}  $d
     */
    public static function mantenimiento(Herramienta $h, array $d, ?User $quien = null): HerramientaEvento
    {
        if ($h->deBaja()) {
            throw ValidationException::withMessages(['clase' => $h->codigo.' está de baja.']);
        }
        if (! isset(HerramientaEvento::CLASES[$d['clase'] ?? ''])) {
            throw ValidationException::withMessages(['clase' => 'Elige si fue preventivo, correctivo o una reparación.']);
        }

        return DB::transaction(function () use ($h, $d, $quien) {
            $antes = $h->estado;
            $lista = ($d['queda_lista'] ?? false) && in_array($antes, ['mantenimiento', 'danada'], true);
            $evento = $h->eventos()->create([
                'user_id' => $quien?->id,
                'tipo' => 'mantenimiento',
                'fecha' => $d['fecha'],
                'clase' => $d['clase'],
                'descripcion' => self::texto($d['descripcion'] ?? null),
                'costo' => $d['costo'] ?? null,
                'hecho_por' => self::texto($d['hecho_por'] ?? null),
                'estado_antes' => $lista ? $antes : null,
                'estado_despues' => $lista ? 'disponible' : null,
            ]);
            if ($lista) {
                $h->estado = 'disponible';
            }
            self::recalcularProximo($h);
            $h->save();

            return $evento;
        });
    }

    public static function nota(Herramienta $h, string $texto, ?User $quien = null): HerramientaEvento
    {
        return $h->eventos()->create(['user_id' => $quien?->id, 'tipo' => 'nota', 'fecha' => today(), 'descripcion' => trim($texto)]);
    }

    /** Solo se borran mantenimientos y notas (para corregir un error al anotarlos). */
    public static function borrarEvento(Herramienta $h, HerramientaEvento $e): void
    {
        if (! in_array($e->tipo, ['mantenimiento', 'nota'], true)) {
            throw ValidationException::withMessages(['evento' => 'Solo se pueden borrar mantenimientos y notas.']);
        }
        DB::transaction(function () use ($h, $e) {
            $e->delete();
            if ($e->tipo === 'mantenimiento') {
                self::recalcularProximo($h);
                $h->save();
            }
        });
    }

    /**
     * Con «cada cuántos días», el próximo mantenimiento sale del último
     * registrado (o de la compra o el alta si aún no tiene ninguno).
     */
    public static function recalcularProximo(Herramienta $h): void
    {
        if ($h->deBaja() || ! $h->cada_dias) {
            return;
        }
        $ultimo = $h->mantenimientos()->max('fecha');
        $desde = $ultimo ? Carbon::parse($ultimo) : ($h->comprada_el ?? $h->created_at ?? today());
        $h->proximo_mantenimiento = Carbon::parse($desde)->startOfDay()->addDays($h->cada_dias);
    }

    /** «Pulidora 4 1/2"» → «PUL»; «Équipo» → «EQU»; sin letras → «HER». */
    public static function prefijo(string $nombre): string
    {
        $letras = strtoupper(substr(preg_replace('/[^A-Za-z]/', '', Str::ascii($nombre)), 0, 3));

        return $letras === '' ? 'HER' : str_pad($letras, 3, 'X');
    }

    /** Los $n códigos libres que siguen para ese prefijo en el negocio (PUL-06, PUL-07…). */
    public static function siguientesCodigos(Negocio $negocio, string $prefijo, int $n): array
    {
        $ultimo = Herramienta::where('negocio_id', $negocio->id)->where('codigo', 'like', $prefijo.'-%')->pluck('codigo')
            ->map(fn (string $c) => (int) substr($c, strlen($prefijo) + 1))->max() ?? 0;

        return array_map(fn (int $i) => $prefijo.'-'.str_pad((string) ($ultimo + $i), 2, '0', STR_PAD_LEFT), range(1, $n));
    }

    /** «PUL-06» o «PUL-06 a PUL-09». */
    public static function rango(array $codigos): string
    {
        return count($codigos) === 1 ? $codigos[0] : reset($codigos).' a '.end($codigos);
    }

    private static function texto(?string $valor): ?string
    {
        return filled($valor) ? trim($valor) : null;
    }
}
