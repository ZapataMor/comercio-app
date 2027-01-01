<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProductoResource;
use App\Models\Actividad;
use App\Models\Empleo;
use App\Models\Negocio;
use App\Models\Producto;
use App\Models\Propiedad;
use App\Models\Servicio;
use App\Models\TipoProducto;
use App\Support\HorarioNegocio;
use App\Support\Resenas;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Vitrina pública: lo que ve quien abre la app sin cuenta, antes de entrar.
 * No es el catálogo: son «anuncios» con un poco de todo (lo más vendido,
 * comidas, tiendas, servicios, propiedades, actividades y empleos), cada vez
 * en otro orden. Solo lectura y sin datos de contacto.
 */
class EscaparateController extends Controller
{
    /** Cuántos de cada cosa: alcanza para los anuncios sin pesar en datos. */
    private const PRODUCTOS = 10;

    private const NEGOCIOS = 10;

    private const OTROS = 6;

    public function index(): JsonResponse
    {
        [$vendidos, $productos] = $this->destacados();

        return response()->json([
            // Los primeros `vendidos` son lo más vendido, en orden; el resto
            // completa la fila al azar. mas_vendidos = false: aún no hay
            // ventas y todo va al azar (la app cambia el título).
            'destacados' => [
                'mas_vendidos' => $vendidos > 0,
                'vendidos' => $vendidos,
                'productos' => ProductoResource::collection($productos),
            ],
            'comidas' => ProductoResource::collection($this->comidas($productos->pluck('id')->all())),
            'negocios' => $this->negocios(),
            'servicios' => $this->servicios(),
            // Al azar, primero las que tienen foto.
            'propiedades' => Propiedad::query()->publicadas()
                ->inRandomOrder()->limit(self::OTROS * 2)->get()
                ->sortBy(fn (Propiedad $p) => empty($p->galeria) ? 1 : 0)
                ->take(self::OTROS)
                ->map(fn (Propiedad $p) => PropiedadController::resumen($p))->values(),
            'actividades' => Actividad::query()->publicadas()->withCount('participantes')->get()
                ->sortBy(fn (Actividad $a) => $a->proxima()?->timestamp ?? PHP_INT_MAX)
                ->take(self::OTROS)
                ->map(fn (Actividad $a) => ActividadController::resumen($a, false))->values(),
            'empleos' => Empleo::query()->publicadas()->with('negocio:id,imagen')
                ->latest('publicada_at')->limit(self::OTROS)->get()
                ->map(fn (Empleo $e) => EmpleoController::resumen($e, false))->values(),
        ]);
    }

    /**
     * Lo más vendido (veces que entró en un pedido entregado) y, si son pocos
     * o todavía nadie ha comprado, productos al azar para completar (primero
     * los que tienen foto).
     *
     * @return array{0: int, 1: Collection<int, Producto>}
     */
    private function destacados(): array
    {
        $ventas = DB::table('pedido_items')
            ->join('pedidos', 'pedidos.id', '=', 'pedido_items.pedido_id')
            ->where('pedidos.estado', 'entregado')
            ->whereNotNull('pedido_items.producto_id')
            ->groupBy('pedido_items.producto_id')
            ->selectRaw('pedido_items.producto_id, COUNT(DISTINCT pedidos.id) as veces')
            ->orderByDesc('veces')
            ->limit(self::PRODUCTOS * 3)
            ->pluck('veces', 'producto_id');

        $vendidos = $ventas->isEmpty() ? collect() : $this->productosVisibles()
            ->whereIn('productos.id', $ventas->keys())
            ->get()
            ->sortByDesc(fn (Producto $p) => $ventas[$p->id] ?? 0)
            ->take(self::PRODUCTOS)
            ->values();

        $relleno = $vendidos->count() < self::PRODUCTOS
            ? $this->alAzar($this->productosVisibles())
                ->whereNotIn('productos.id', $vendidos->pluck('id'))
                ->limit(self::PRODUCTOS - $vendidos->count())
                ->get()
            : collect();

        return [$vendidos->count(), $vendidos->concat($relleno)->values()];
    }

    /**
     * Platos de negocios de comida, al azar, sin repetir los destacados.
     *
     * @param  list<int>  $sin
     * @return Collection<int, Producto>
     */
    private function comidas(array $sin): Collection
    {
        return $this->alAzar($this->productosVisibles())
            ->whereHas('tipoProducto', fn ($q) => $q->where('slug', TipoProducto::SLUG_COMIDA))
            ->whereNotIn('productos.id', $sin)
            ->limit(self::PRODUCTOS)
            ->get();
    }

    /** Productos que el catálogo mostraría, con su negocio cargado. */
    private function productosVisibles(): Builder
    {
        return Producto::query()
            ->ofrecibles()
            ->whereHas('negocio', fn ($q) => $q->publicos())
            ->with(['categoria', 'negocio']);
    }

    /** Al azar, pero primero los que tienen foto (un anuncio sin foto luce poco). */
    private function alAzar(Builder $query): Builder
    {
        return $query->orderByRaw('productos.imagen IS NULL')->inRandomOrder();
    }

    /** Tiendas al azar (con foto primero) con lo justo para su anuncio. */
    private function negocios(): Collection
    {
        return Negocio::query()->publicos()
            ->with('tiposNegocio')
            ->withCount(['productos' => fn ($q) => $q->sinMedicamentos()->where('disponible', true), 'servicios' => fn ($q) => $q->where('disponible', true)])
            ->orderByRaw('negocios.imagen IS NULL')
            ->inRandomOrder()
            ->limit(self::NEGOCIOS)
            ->get()
            ->map(fn (Negocio $n) => [
                'id' => $n->id,
                'nombre' => $n->nombre,
                'descripcion' => $n->descripcion,
                'categoria' => $n->tiposNegocio->first()?->nombre ?? $n->categoria,
                'barrio' => $n->barrio,
                'imagen' => $n->imagen ? '/storage/'.$n->imagen : null,
                'productos' => $n->productos_count,
                'servicios' => $n->servicios_count,
                'abierto' => (bool) $n->activo,
                'estado_texto' => HorarioNegocio::estadoTexto($n),
                'resenas' => Resenas::resumen($n),
            ])
            ->values();
    }

    /** Ruta pública de una foto del disco (algunas ya traen /storage/). */
    private static function ruta(?string $foto): ?string
    {
        if (! $foto) {
            return null;
        }

        return str_starts_with($foto, '/storage/') || str_starts_with($foto, 'http') ? $foto : '/storage/'.$foto;
    }

    /** Servicios disponibles de negocios visibles, al azar. */
    private function servicios(): Collection
    {
        return Servicio::query()
            ->where('disponible', true)
            ->whereHas('negocio', fn ($q) => $q->publicos())
            ->with('negocio:id,nombre,imagen')
            ->inRandomOrder()
            ->limit(self::OTROS * 2)
            ->get()
            // Primero los que muestran fotos del trabajo.
            ->sortBy(fn (Servicio $s) => empty($s->galeria) ? 1 : 0)
            ->take(self::OTROS)
            ->map(fn (Servicio $s) => [
                'id' => $s->id,
                'nombre' => $s->nombre,
                'descripcion' => $s->descripcion,
                'precio' => $s->precio,
                'duracion_minutos' => $s->duracion_minutos,
                'entrega_minutos' => $s->entrega_minutos,
                // La primera foto del trabajo o, si no hay, la del negocio.
                'imagen' => self::ruta($s->galeria[0] ?? $s->negocio->imagen),
                'negocio' => ['id' => $s->negocio->id, 'nombre' => $s->negocio->nombre],
            ])
            ->values();
    }
}
