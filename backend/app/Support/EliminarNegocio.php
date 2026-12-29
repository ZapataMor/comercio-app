<?php

namespace App\Support;

use App\Models\Cita;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\ReputacionEvento;
use App\Models\User;
use Closure;
use Illuminate\Support\Facades\DB;

/**
 * El dueño borra su negocio para siempre desde la app. El administrador lo manda
 * a «Tiendas eliminadas»: queda archivado (nadie lo ve ni entra) con todos sus
 * datos, y desde ahí lo restaura o lo borra para siempre.
 */
class EliminarNegocio
{
    /** El dueño elimina su negocio (desde la app). */
    public static function ejecutar(Negocio $negocio, User $usuario): void
    {
        self::borrar($negocio, fn (Negocio $negocio) => abort_unless($negocio->esPropietario($usuario), 403));
    }

    /** A «Tiendas eliminadas». `$rechazo`: no pasó la revisión (AprobacionNegocios::rechazarDelTodo). */
    public static function retirar(Negocio $negocio, User $admin, string $motivo, bool $rechazo = false): Negocio
    {
        return DB::transaction(function () use ($negocio, $admin, $motivo, $rechazo) {
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            abort_if($negocio->eliminado_at !== null, 409, 'Esa tienda ya está en «Tiendas eliminadas».');
            abort_if($rechazo && $negocio->aprobado_at !== null, 409, 'Ese negocio ya está publicado. Para quitarlo, elimínalo.');
            self::exigirSinPedidos($negocio);
            AgendaCitas::cancelarFuturas(Cita::where('negocio_id', $negocio->id), 'El negocio ya no está en Vitrina.');
            $negocio->forceFill([
                'archivado_at' => $negocio->archivado_at ?? now(),
                'eliminado_at' => now(),
                'eliminado_por' => $admin->id,
                'eliminado_motivo' => $motivo,
                'rechazo_definitivo' => $rechazo,
            ])->save();

            return $negocio;
        });
    }

    /** Vuelve como estaba; la que no se había aprobado, a «Por revisar». Sus citas canceladas no vuelven. */
    public static function restaurar(Negocio $negocio): Negocio
    {
        return DB::transaction(function () use ($negocio) {
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            abort_if($negocio->eliminado_at === null, 409, 'Esa tienda ya no está en «Tiendas eliminadas».');
            abort_unless($negocio->miembrosActivos()->wherePivot('rol', Negocio::ROL_PROPIETARIO)->exists(), 409,
                'No se puede restaurar: su dueño eliminó la cuenta y nadie la podría atender.');
            $negocio->forceFill([
                'archivado_at' => null,
                'eliminado_at' => null,
                'eliminado_por' => null,
                'eliminado_motivo' => null,
                'rechazo_definitivo' => false,
            ] + ($negocio->aprobado_at === null ? ['rechazado_at' => null, 'rechazo_motivo' => null] : []))->save();

            return $negocio;
        });
    }

    /** El administrador borra para siempre una que ya está en «Tiendas eliminadas». */
    public static function definitivamente(Negocio $negocio): void
    {
        self::borrar($negocio, fn (Negocio $negocio) => abort_if($negocio->eliminado_at === null, 409, 'Primero elimina la tienda: quedará en «Tiendas eliminadas».'));
    }

    private static function exigirSinPedidos(Negocio $negocio): void
    {
        abort_if($negocio->pedidos()->whereIn('estado', Pedido::EN_CURSO)->exists(), 409,
            'Termina o cancela los pedidos activos antes de eliminar el negocio. Los pedidos en camino deben finalizar su entrega o devolución.');
    }

    private static function borrar(Negocio $negocio, Closure $permiso): void
    {
        DB::transaction(function () use ($negocio, $permiso) {
            $negocio = Negocio::lockForUpdate()->findOrFail($negocio->id);
            $permiso($negocio);
            self::exigirSinPedidos($negocio);

            $galerias = $negocio->servicios()->get()->flatMap(fn ($servicio) => $servicio->galeria ?? [])
                ->filter(fn ($ruta) => str_starts_with($ruta, '/storage/'))
                ->map(fn ($ruta) => substr($ruta, strlen('/storage/')));
            $imagenes = $negocio->productos()->withTrashed()->pluck('imagen')
                ->merge($galerias)->push($negocio->imagen)
                ->filter()->unique()->values()->all();

            // Estos eventos no tienen una clave foránea al negocio. Los de
            // otros sujetos conservan su puntaje y pierden el vínculo al pedido.
            ReputacionEvento::where('tipo', Reputacion::NEGOCIO)->where('sujeto_id', $negocio->id)->delete();
            AgendaCitas::cancelarFuturas(Cita::where('negocio_id', $negocio->id), 'El negocio fue eliminado definitivamente.');

            // Los pedidos ya terminados no se borran: son también el historial del
            // cliente y del domiciliario. Quedan sin negocio, con el nombre que tenía.
            Pedido::where('negocio_id', $negocio->id)->update(['negocio_nombre' => $negocio->nombre]);

            // Las claves foráneas borran catálogo (incluidos productos con
            // soft delete), carritos, citas, reseñas, equipo e invitaciones, y
            // desligan los pedidos.
            $negocio->delete();
            DB::afterCommit(fn () => FotoOptimizada::eliminarCatalogo($imagenes));
        });
    }
}
