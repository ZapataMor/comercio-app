<?php

namespace App\Support;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Asistencia de los probadores (/admin/probadores): qué días entró cada uno a
 * la app. Temporal, mientras dura la prueba cerrada de Google Play.
 *
 * Un día cuenta como «entró» si el historial tiene algo hecho desde la app o si
 * la app se abrió con su sesión (el historial no ve a quien solo mira). Lo que
 * marque el administrador manda, salvo una ✗ puesta antes de que entrara.
 *
 * Para quitarlo: esta clase, ProbadoresController, sus vistas, admin-probadores.js,
 * las rutas, la pestaña de MenuAdmin, probadores:anotar y las tablas probador_*.
 */
class Probadores
{
    /** Primer día de la prueba cerrada: la tabla empieza aquí. */
    public const INICIO = '2026-12-28';

    /** Desde este día se detecta solo: antes, sin señal no se sabe si entró (no es una ✗). */
    public const DETECTA_DESDE = '2026-12-29';

    public const MAX_DIAS = 31;

    /** Cuentas reales: ni administradores, ni eliminadas, ni de prueba. */
    public static function cuentas(): Builder
    {
        return User::query()->reales()->whereNull('eliminado_at')
            ->whereDoesntHave('roles', fn ($q) => $q->where('name', 'administrador'))
            ->orderBy('name')->orderBy('apellidos')->orderBy('id');
    }

    public static function enTabla(): Builder
    {
        return self::cuentas()->whereNotIn('users.id', DB::table('probador_excluidos')->select('user_id'));
    }

    public static function excluidos(): Collection
    {
        return self::cuentas()->whereIn('users.id', DB::table('probador_excluidos')->select('user_id'))->get();
    }

    /**
     * Anota los días en que se abrió la app: cuándo se creó cada sesión y su último
     * uso. Ese último uso se pisa al volver a entrar; por eso corre cada diez minutos.
     */
    public static function anotarAperturas(): int
    {
        $filas = DB::table('personal_access_tokens')
            ->where('tokenable_type', (new User)->getMorphClass())
            ->whereIn('tokenable_id', self::cuentas()->reorder()->select('users.id'))
            ->get(['tokenable_id', 'created_at', 'last_used_at'])
            ->flatMap(fn ($t) => collect([$t->created_at, $t->last_used_at])->filter()
                ->map(fn ($cuando) => ['user_id' => $t->tokenable_id, 'fecha' => substr($cuando, 0, 10), 'created_at' => now()]))
            ->unique(fn ($f) => $f['user_id'].$f['fecha'])->values();

        return $filas->isEmpty() ? 0 : DB::table('probador_aperturas')->insertOrIgnore($filas->all());
    }

    /**
     * La tabla: por persona, sus días; y cuántos entraron cada día.
     *
     * @return array{dias: list<CarbonImmutable>, filas: Collection, porDia: array<string, int>}
     */
    public static function tabla(CarbonImmutable $desde, CarbonImmutable $hasta): array
    {
        $dias = [];
        for ($d = $desde; $d->lte($hasta); $d = $d->addDay()) {
            $dias[] = $d;
        }
        $personas = self::enTabla()->get();
        $ids = $personas->modelKeys();
        $rango = [$desde->toDateString(), $hasta->toDateString()];
        $clave = fn ($f) => $f->user_id.'|'.substr($f->fecha, 0, 10);

        $acciones = DB::table('historial')->selectRaw('user_id, date(created_at) as fecha, count(*) as cuantas, min(created_at) as primera')
            ->where('origen', 'app')->whereIn('user_id', $ids)
            ->whereBetween('created_at', [$rango[0].' 00:00:00', $rango[1].' 23:59:59'])
            ->groupByRaw('user_id, date(created_at)')->get()->keyBy($clave);
        $aperturas = DB::table('probador_aperturas')->whereIn('user_id', $ids)->whereBetween('fecha', $rango)->get()->keyBy($clave);
        $marcas = DB::table('probador_marcas')->whereIn('user_id', $ids)->whereBetween('fecha', $rango)->get()->keyBy($clave);

        $porDia = array_fill_keys(array_map(fn ($d) => $d->toDateString(), $dias), 0);
        $filas = $personas->map(function (User $u) use ($dias, $acciones, $aperturas, $marcas, &$porDia) {
            $celdas = [];
            foreach ($dias as $dia) {
                $fecha = $dia->toDateString();
                $k = $u->id.'|'.$fecha;
                $celda = self::celda($u, $fecha, $acciones->get($k), $aperturas->get($k), $marcas->get($k));
                $porDia[$fecha] += $celda['estado'] === 'si' ? 1 : 0;
                $celdas[$fecha] = $celda;
            }

            return ['persona' => $u, 'celdas' => $celdas, 'total' => count(array_filter($celdas, fn ($c) => $c['estado'] === 'si'))];
        });

        return compact('dias', 'filas', 'porDia');
    }

    /**
     * Guarda lo que marcó el administrador. Si es lo mismo que se detecta solo,
     * no queda marca: el día vuelve a actualizarse por su cuenta.
     */
    public static function marcar(User $user, CarbonImmutable $dia, string $marca): void
    {
        $fecha = $dia->toDateString();
        DB::table('probador_marcas')->where('user_id', $user->id)->whereDate('fecha', $fecha)->delete();
        $fila = self::tabla($dia, $dia)['filas']->first(fn ($f) => $f['persona']->is($user));
        if ($marca !== 'auto' && $fila && $fila['celdas'][$fecha]['estado'] !== $marca) {
            DB::table('probador_marcas')->insert(['user_id' => $user->id, 'fecha' => $fecha, 'entro' => $marca === 'si', 'created_at' => now()]);
        }
    }

    /**
     * Un día de una persona. estado: si | no | vacio (no se sabe, o el día no ha
     * terminado) | antes (todavía no tenía cuenta). siguiente: lo que pone el próximo clic.
     *
     * @return array{estado: string, manual: bool, detalle: string, siguiente: ?string}
     */
    private static function celda(User $u, string $fecha, ?object $acciones, ?object $apertura, ?object $marca): array
    {
        $entro = $acciones || $apertura;
        if (! $entro && ! $marca && $fecha < $u->created_at->toDateString()) {
            return ['estado' => 'antes', 'manual' => false, 'detalle' => 'Todavía no tenía cuenta', 'siguiente' => null];
        }

        $auto = match (true) {
            $entro => 'si',
            $fecha >= self::DETECTA_DESDE && $fecha < now()->toDateString() => 'no',
            default => 'vacio',
        };
        $detectado = match (true) {
            (bool) $acciones => 'Entró a la app e hizo '.$acciones->cuantas.' '.($acciones->cuantas == 1 ? 'cosa' : 'cosas'),
            (bool) $apertura => 'Abrió la app, sin acciones en el historial',
            $auto === 'no' => 'No entró a la app',
            $fecha === now()->toDateString() => 'Hoy todavía no ha entrado',
            default => 'No hay datos de ese día',
        };

        // Una ✗ puesta cuando aún no había entrado se cae sola si luego entra.
        $primera = collect([$acciones?->primera, $apertura?->created_at])->filter()->min();
        if ($marca && ! $marca->entro && $primera && $primera > $marca->created_at) {
            $marca = null;
        }
        if (! $marca) {
            return ['estado' => $auto, 'manual' => false, 'detalle' => $detectado, 'siguiente' => $auto === 'si' ? 'no' : 'si'];
        }

        $estado = $marca->entro ? 'si' : 'no';

        return [
            'estado' => $estado,
            'manual' => true,
            'detalle' => 'Lo marcaste tú. '.$detectado,
            // De la marca se vuelve a lo automático; sin dato automático se pasa antes por la ✗.
            'siguiente' => $auto === 'vacio' && $estado === 'si' ? 'no' : 'auto',
        ];
    }
}
