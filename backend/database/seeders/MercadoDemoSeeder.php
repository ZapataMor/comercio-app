<?php

namespace Database\Seeders;

use App\Models\Ajuste;
use App\Models\Categoria;
use App\Models\Negocio;
use App\Models\Solicitud;
use App\Models\TipoNegocio;
use App\Models\TipoProducto;
use App\Models\User;
use App\Support\ConsultaMercado;
use App\Support\HorarioNegocio;
use App\Support\Solicitudes;
use App\Support\TiempoEntrega;
use Illuminate\Database\Seeder;

/**
 * «Cotiza tu mercado» con movimiento: tres tiendas abiertas a toda hora, con
 * precios distintos, y la lista de Laura (3990000004, clave 1920) ya cotizada
 * por las tres: una la tiene completa, a las otras les falta algo.
 *
 *     php artisan db:seed --class=MercadoDemoSeeder
 *
 * Los dueños de las dos tiendas nuevas entran con 3990000021 y 3990000022
 * (clave 1920). Al correrlo otra vez solo rehace las listas de Laura; estas
 * duran 2 horas, no los 30 minutos de las de verdad.
 */
class MercadoDemoSeeder extends Seeder
{
    /** celular, dueño, tienda, barrio, dirección, lat, lng, catálogo (nombre => precio) */
    private const TIENDAS = [
        ['3990000021', ['Beto', 'Solano'], 'Tienda Don Beto', 'Centro', 'Calle 13 # 10-22', 11.3792, -72.2412, [
            'Arroz Roa 1 kg' => 4600, 'Aceite vegetal 1 L' => 10500, 'Azúcar 1 kg' => 4300, 'Panela x2' => 3800, 'Huevo AA' => 700,
            'Huevos AA x30' => 17500, 'Leche entera 1 L' => 4400, 'Café molido 250 g' => 9800, 'Pan tajado' => 6200, 'Jabón de baño' => 3500,
        ]],
        ['3990000022', ['Nubia', 'Gómez'], 'Minimercado La Bendición', 'San José', 'Carrera 12 # 18-40', 11.3851, -72.2388, [
            'Arroz Diana 1 kg' => 5000, 'Aceite vegetal 1 L' => 10900, 'Azúcar 1 kg' => 4600, 'Huevos AA x30' => 18500, 'Leche entera 1 L' => 4100,
            'Café molido 250 g' => 9200, 'Atún en lata' => 6300, 'Papel higiénico x12' => 16500, 'Frijol rojo 500 g' => 5400, 'Pasta espagueti 250 g' => 2900,
        ]],
    ];

    private const LISTA = [
        ['nombre' => 'Arroz Diana 1 kg', 'cantidad' => 2],
        ['nombre' => 'Huevos', 'cantidad' => 30],
        ['nombre' => 'Aceite', 'cantidad' => 1],
        ['nombre' => 'Leche', 'cantidad' => 4],
        ['nombre' => 'Café', 'cantidad' => 1],
        ['nombre' => 'Papel higiénico', 'cantidad' => 1],
    ];

    public function run(): void
    {
        $ahorro = Negocio::where('nombre', 'Supermercado El Ahorro')->first();
        if (! $ahorro) {
            (new NegociosDemoSeeder)->solo(['Supermercado El Ahorro'])->run();
            $ahorro = Negocio::where('nombre', 'Supermercado El Ahorro')->firstOrFail();
        }
        $tiendas = collect(self::TIENDAS)->map(fn (array $t) => $this->tienda(...$t))->push($ahorro);
        $tiendas->each(fn (Negocio $n) => $n->fill([
            'horario' => HorarioNegocio::normalizar([HorarioNegocio::SIEMPRE => true]),
        ])->forceFill(['activo' => true, 'cierre_original' => null, 'cierre_ajustado' => null])->save());

        $laura = app(SalidasDemoSeeder::class)->cuenta('3990000004', 'Laura', 'Díaz');
        $casa = $laura->clienteDirecciones()->whereNotNull('lat')->first() ?? $laura->clienteDirecciones()->create([
            'nombre' => 'Casa', 'direccion' => 'Calle 12 # 10-20', 'barrio' => 'Centro', 'lat' => 11.377942, 'lng' => -72.237155, 'es_principal' => true,
        ]);
        Solicitud::where('user_id', $laura->id)->where('tipo', 'mercado')->whereNull('pedido_id')->delete();
        $this->listaCotizada($laura, $casa, $tiendas);
    }

    /** @param  array{0: string, 1: string}  $dueno */
    private function tienda(string $celular, array $dueno, string $nombre, string $barrio, string $direccion, float $lat, float $lng, array $catalogo): Negocio
    {
        $usuario = app(SalidasDemoSeeder::class)->cuenta($celular, ...$dueno);
        $negocio = Negocio::where('nombre', $nombre)->first() ?? $usuario->negocio()->create(['nombre' => $nombre]);
        $negocio->fill([
            'descripcion' => 'Víveres, aseo y lo del diario, con domicilio en el barrio.', 'categoria' => 'Minimercado',
            'direccion' => $direccion, 'barrio' => $barrio, 'telefono' => $celular, 'lat' => $lat, 'lng' => $lng, 'tiempo_preparacion' => 15,
        ])->save();
        $negocio->miembros()->syncWithoutDetaching([$usuario->id => ['rol' => Negocio::ROL_PROPIETARIO, 'activo' => true]]);
        $negocio->tiposNegocio()->sync([TipoNegocio::firstOrCreate(['slug' => 'minimercado'], ['nombre' => 'Minimercado'])->id]);

        /** @var Categoria $categoria */
        $categoria = $negocio->categorias()->firstOrCreate(['nombre' => 'Despensa']);
        $tipo = TipoProducto::where('slug', 'otro')->value('id');
        foreach ($catalogo as $producto => $precio) {
            // No duplica ni revive lo que el comerciante borró.
            if (! $negocio->productos()->withTrashed()->where('nombre', $producto)->exists()) {
                $negocio->productos()->create([
                    'nombre' => $producto, 'precio' => $precio, 'tipo_venta' => 'cantidad', 'unidad_medida' => 'unidad',
                    'disponible' => true, 'categoria_id' => $categoria->id, 'tipo_producto_id' => $tipo,
                ]);
            }
        }

        return $negocio;
    }

    /** Cada tienda cotiza con lo que su propio catálogo sugiere, como si tocara «Cotizar con lo sugerido». */
    private function listaCotizada(User $laura, $casa, $tiendas): void
    {
        $lista = Solicitud::create([
            'user_id' => $laura->id, 'tipo' => 'mercado', 'texto' => ConsultaMercado::resumen(self::LISTA),
            'datos' => ['lista' => self::LISTA, 'nota' => 'Los huevos, rojos por favor', 'acepta_reemplazos' => true],
            'direccion_id' => $casa->id, 'barrio' => $casa->barrio, 'lat' => $casa->lat, 'lng' => $casa->lng, 'expira_at' => now()->addHours(2),
        ]);
        foreach ($tiendas as $i => $negocio) {
            $metros = (int) round(TiempoEntrega::km($casa->lat, $casa->lng, $negocio->lat, $negocio->lng) * 1000);
            $lista->destinos()->create(['negocio_id' => $negocio->id, 'distancia_m' => $metros]);
            $lineas = [];
            foreach (ConsultaMercado::sugeridos($negocio, $lista) as $s) {
                if ($p = $s['productos'][0] ?? null) {
                    $lineas[] = [
                        'producto_id' => $p['id'], 'nombre' => $p['nombre'], 'precio' => (int) $p['precio'],
                        'cantidad' => $p['cantidad'], 'unidad_medida' => 'unidad', 'item' => $s['item'],
                        'reemplazo' => $s['item'] === 0 && ! str_contains($p['nombre'], 'Diana'),
                    ];
                }
            }
            $oferta = $lista->ofertas()->create([
                'negocio_id' => $negocio->id, 'user_id' => $negocio->user_id, 'estado' => 'pendiente', 'lineas' => $lineas,
                'subtotal' => collect($lineas)->sum(fn ($l) => $l['precio'] * $l['cantidad']), 'costo_domicilio' => Ajuste::tarifaDomicilio(),
                'minutos' => Solicitudes::minutosEntrega($negocio, $lista), 'distancia_m' => $metros,
                'mensaje' => $i === 0 ? 'El arroz Diana se me acabó, te puse Roa.' : null,
            ]);
            $oferta->forceFill(['created_at' => now()->subMinutes(6 - 2 * $i)])->save();
        }
    }
}
