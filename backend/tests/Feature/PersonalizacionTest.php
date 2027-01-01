<?php

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Models\AccesoWeb;
use App\Models\TipoProducto;
use App\Models\User;
use App\Support\Personalizacion;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

// Características que pone el negocio (relleno, color, mensaje…) y elige el
// cliente al pedir un producto o una cita.

beforeEach(function () {
    Role::findOrCreate('usuario', 'web');
    Notification::fake();
    $this->dueno = User::factory()->create();
    $this->dueno->assignRole('usuario');
    $this->negocio = $this->dueno->negocio()->create(['nombre' => 'Repostería', 'activo' => true]);
    $this->caracteristicas = [
        ['nombre' => 'Relleno', 'tipo' => 'una', 'obligatoria' => true, 'maximo' => null, 'opciones' => [
            ['nombre' => 'Arequipe', 'precio' => 0, 'disponible' => true], ['nombre' => 'Nutella', 'precio' => 6000, 'disponible' => true], ['nombre' => 'Mora', 'precio' => 0, 'disponible' => false],
        ]],
        ['nombre' => 'Decoración', 'tipo' => 'varias', 'obligatoria' => false, 'maximo' => 2, 'opciones' => [
            ['nombre' => 'Fresas', 'precio' => 5000, 'disponible' => true], ['nombre' => 'Chispas', 'precio' => 0, 'disponible' => true], ['nombre' => 'Flores', 'precio' => 4000, 'disponible' => true],
        ]],
        ['nombre' => 'Mensaje', 'tipo' => 'texto', 'obligatoria' => false, 'maximo' => null, 'opciones' => []],
    ];
    $this->torta = $this->negocio->productos()->create([
        'nombre' => 'Torta', 'precio' => 40000, 'personalizacion' => $this->caracteristicas,
        'tipo_producto_id' => TipoProducto::where('slug', TipoProducto::SLUG_COMIDA)->value('id'),
    ]);
    $this->cliente = User::factory()->create();
    $this->cliente->assignRole('usuario');
    $this->pedir = function (array $elecciones, int $cantidad = 1) {
        Sanctum::actingAs($this->cliente);

        return $this->postJson('/api/pedidos', [
            'negocio_id' => $this->negocio->id,
            'items' => [['producto_id' => $this->torta->id, 'cantidad' => $cantidad, 'elecciones' => $elecciones]],
            'metodo_pago' => 'efectivo',
            ...direccionPedidoPrueba($this->cliente, 'Calle 1 #10-20'),
            'telefono_contacto' => '3001234567',
        ]);
    };
});

afterEach(fn () => Carbon::setTestNow());

/** ['Relleno' => ['Nutella'], 'Mensaje' => 'Hola'] como lo manda la app. */
function elecciones(array $elegido): array
{
    return collect($elegido)->map(fn ($v, $c) => is_array($v)
        ? ['caracteristica' => $c, 'opciones' => array_map(fn ($o) => ['nombre' => $o], $v)]
        : ['caracteristica' => $c, 'texto' => $v])->values()->all();
}

test('el pedido guarda lo elegido y suma el precio de hoy de cada opción', function () {
    ($this->pedir)(elecciones(['Mensaje' => " Feliz\n día ", 'Relleno' => ['Nutella'], 'Decoración' => ['Flores', 'Fresas']]), 2)->assertCreated();
    $pedido = $this->negocio->pedidos()->first();
    $item = $pedido->items()->first();
    expect((float) $item->precio)->toBe(55000.0)
        ->and($item->detalle())->toBe('Relleno: nutella · Decoración: fresas, flores · Mensaje: «Feliz día»');
    $this->getJson("/api/pedidos/{$pedido->id}")->assertOk()->assertJsonPath('items.0.opciones.elecciones.0.caracteristica', 'Relleno');
});

test('no se pide si falta lo obligatorio, se acabó la opción o son demasiadas', function (array $elegido, string $motivo) {
    ($this->pedir)(elecciones($elegido))->assertUnprocessable()
        ->assertJsonPath('codigo', 'productos_con_problema')
        ->assertJsonPath('productos.0.motivo', fn ($m) => str_contains($m, $motivo));
    expect($this->negocio->pedidos()->count())->toBe(0);
})->with([
    [[], 'Falta elegir «Relleno»'],
    [['Relleno' => ['Mora']], 'Ya no hay «Mora»'],
    [['Relleno' => ['Pistacho']], 'Ya no hay «Pistacho»'],
    [['Relleno' => ['Arequipe', 'Nutella']], 'se elige una sola opción'],
    [['Relleno' => ['Arequipe'], 'Decoración' => ['Fresas', 'Chispas', 'Flores']], 'eligen máximo 2'],
]);

test('un texto obligatorio hay que escribirlo y lo que el negocio quitó se ignora', function () {
    $this->torta->update(['personalizacion' => [['nombre' => 'Mensaje', 'tipo' => 'texto', 'obligatoria' => true, 'maximo' => null, 'opciones' => []]]]);
    ($this->pedir)(elecciones(['Mensaje' => '  ']))->assertUnprocessable()->assertJsonPath('productos.0.motivo', fn ($m) => str_contains($m, 'Falta escribir «Mensaje»'));
    ($this->pedir)(elecciones(['Mensaje' => 'Hola', 'Relleno' => ['Nutella']]))->assertCreated();
    $item = $this->negocio->pedidos()->first()->items()->first();
    expect($item->detalle())->toBe('Mensaje: «Hola»')->and((float) $item->precio)->toBe(40000.0);
});

test('la app no puede poner el precio de una opción', function () {
    ($this->pedir)([['caracteristica' => 'Relleno', 'opciones' => [['nombre' => 'Nutella', 'precio' => -30000]]]])->assertCreated();
    expect((float) $this->negocio->pedidos()->first()->items()->first()->precio)->toBe(46000.0);
});

test('el comerciante las guarda limpias, y una app vieja no las borra', function () {
    Sanctum::actingAs($this->dueno);
    $ruta = "/api/negocios/{$this->negocio->id}/productos/{$this->torta->id}";
    $this->putJson($ruta, ['personalizacion' => [
        ['nombre' => ' Color ', 'tipo' => 'varias', 'obligatoria' => true, 'maximo' => 9, 'opciones' => [['nombre' => 'Rojo'], ['nombre' => 'rojo', 'precio' => 5], ['nombre' => ''], ['nombre' => 'Azul', 'precio' => 2000, 'disponible' => false]]],
        ['nombre' => '', 'tipo' => 'una', 'opciones' => [['nombre' => '']]],
    ]])->assertOk()->assertJsonPath('producto.personalizacion', [['nombre' => 'Color', 'tipo' => 'varias', 'obligatoria' => true, 'maximo' => 2, 'opciones' => [
        ['nombre' => 'Rojo', 'precio' => 0, 'disponible' => true], ['nombre' => 'Azul', 'precio' => 2000, 'disponible' => false],
    ]]]);
    $this->putJson($ruta, ['nombre' => 'Torta grande'])->assertOk()->assertJsonPath('producto.personalizacion.0.nombre', 'Color');
    $this->putJson($ruta, ['personalizacion' => null])->assertOk()->assertJsonPath('producto.personalizacion', []);
});

test('no se guardan características a medias', function (array $caracteristica) {
    Sanctum::actingAs($this->dueno);
    $this->putJson("/api/negocios/{$this->negocio->id}/productos/{$this->torta->id}", ['personalizacion' => [['nombre' => 'Relleno', 'tipo' => 'texto'], $caracteristica]])
        ->assertUnprocessable();
    expect($this->torta->fresh()->personalizacion)->toEqual($this->caracteristicas);
})->with([
    'sin opciones' => [['nombre' => 'Color', 'tipo' => 'una', 'opciones' => []]],
    'sin nombre' => [['nombre' => '', 'tipo' => 'una', 'opciones' => [['nombre' => 'Rojo']]]],
    'repetida' => [['nombre' => 'RELLENO', 'tipo' => 'texto']],
    'tipo raro' => [['nombre' => 'Color', 'tipo' => 'otro']],
    'precio negativo' => [['nombre' => 'Color', 'tipo' => 'una', 'opciones' => [['nombre' => 'Rojo', 'precio' => -1]]]],
]);

test('sin sesión no se ve lo que suma cada opción', function () {
    $this->getJson("/api/negocios/{$this->negocio->id}")->assertOk()
        ->assertJsonPath('productos.0.personalizacion.0.opciones.1.nombre', 'Nutella')
        ->assertJsonPath('productos.0.personalizacion.0.opciones.1.precio', null);
});

test('la cita guarda cómo quiere el servicio y cuánto vale así', function () {
    Carbon::setTestNow('2026-11-09 08:00:00');
    $this->negocio->update(['horario' => ['lun' => ['abre' => '09:00', 'cierra' => '18:00']]]);
    $servicio = $this->negocio->servicios()->create(['nombre' => 'Decoración de fiesta', 'descripcion' => 'x', 'precio' => 100000, 'duracion_minutos' => 60, 'personalizacion' => $this->caracteristicas]);
    $base = "/api/negocios/{$this->negocio->id}";
    $datos = ['servicio_id' => $servicio->id, 'profesional_id' => $this->dueno->id, 'fecha' => '2026-11-09', 'hora' => '14:00'];

    Sanctum::actingAs($this->cliente);
    $this->getJson($base.'/disponibilidad?'.http_build_query($datos))->assertOk()
        ->assertJsonPath('precio', 100000)->assertJsonPath('personalizacion.0.nombre', 'Relleno');
    $this->postJson($base.'/solicitudes-cita', $datos)->assertUnprocessable()->assertJsonValidationErrors('elecciones');
    $id = $this->postJson($base.'/solicitudes-cita', [...$datos, 'elecciones' => elecciones(['Relleno' => ['Nutella'], 'Mensaje' => 'Hola'])])->assertCreated()
        ->assertJsonPath('cita.detalle', ['Relleno: nutella', 'Mensaje: «Hola»'])->assertJsonPath('cita.precio', 106000)->json('cita.id');

    // Reprogramar conserva lo elegido.
    $this->putJson("/api/citas/{$id}/reprogramar", ['fecha' => '2026-11-09', 'hora' => '16:00', 'profesional_id' => $this->dueno->id])->assertOk();
    $this->getJson('/api/citas')->assertOk()->assertJsonPath('citas.0.precio', 106000)->assertJsonPath('citas.0.detalle.0', 'Relleno: nutella');

    // En persona, quien agenda ya habló con el cliente: no se le exige.
    Sanctum::actingAs($this->dueno);
    $this->postJson($base.'/citas', [...$datos, 'hora' => '10:00', 'cliente_nombre' => 'Ana'])->assertCreated()
        ->assertJsonPath('cita.detalle', [])->assertJsonPath('cita.precio', null);
});

test('el comerciante guarda las características de un servicio desde la app', function () {
    Sanctum::actingAs($this->dueno);
    $ruta = "/api/negocios/{$this->negocio->id}/servicios";
    $id = $this->postJson($ruta, ['nombre' => 'Uñas', 'descripcion' => 'Uñas acrílicas', 'precio' => 50000, 'duracion_minutos' => 60, 'personalizacion' => $this->caracteristicas])
        ->assertCreated()->assertJsonPath('servicio.personalizacion.0.nombre', 'Relleno')->json('servicio.id');
    $basico = ['nombre' => 'Uñas', 'descripcion' => 'Uñas acrílicas'];
    $this->putJson("{$ruta}/{$id}", [...$basico, 'personalizacion' => [['nombre' => 'Color', 'tipo' => 'una', 'opciones' => []]]])->assertUnprocessable()->assertJsonValidationErrors('personalizacion');
    $this->putJson("{$ruta}/{$id}", $basico)->assertOk()->assertJsonPath('servicio.personalizacion.0.nombre', 'Relleno');
    $this->putJson("{$ruta}/{$id}", [...$basico, 'personalizacion' => []])->assertOk();
    expect($this->negocio->servicios()->first()->personalizacion)->toBeNull();
});

test('en el panel web se escriben, se ven y se conservan', function () {
    Gestion::activar($this->negocio);
    $this->get('/login')->assertOk();
    AccesosWeb::aprobar(AccesoWeb::latest('id')->first()->codigo, $this->dueno);
    $this->getJson('/login/estado')->assertJsonPath('estado', 'listo');
    $datos = ['nombre' => 'Torta', 'precio' => '40.000', 'venta' => 'cantidad', 'tipo_producto_id' => $this->torta->tipo_producto_id, 'minutos_preparacion' => 5, 'disponible' => 1];
    $ruta = "/negocio/catalogo/productos/{$this->torta->id}";

    // Una página abierta de antes no manda la sección: no las borra.
    $this->put($ruta, $datos)->assertSessionHasNoErrors();
    expect($this->torta->fresh()->personalizacion)->toEqual($this->caracteristicas);

    $web = ['personalizacion_presente' => 1, 'personalizacion' => [
        3 => ['nombre' => 'Tamaño', 'tipo' => 'una', 'obligatoria' => 1, 'maximo' => '', 'opciones' => [['nombre' => 'Libra', 'precio' => '', 'disponible' => 1], 1001 => ['nombre' => 'Dos libras', 'precio' => '35.000'], ['nombre' => '', 'precio' => '']]],
    ]];
    $this->put($ruta, [...$datos, ...$web])->assertSessionHasNoErrors();
    expect($this->torta->fresh()->personalizacion)->toEqual([['nombre' => 'Tamaño', 'tipo' => 'una', 'obligatoria' => true, 'maximo' => null, 'opciones' => [
        ['nombre' => 'Libra', 'precio' => 0, 'disponible' => true], ['nombre' => 'Dos libras', 'precio' => 35000, 'disponible' => false],
    ]]]);
    $this->get('/negocio/catalogo')->assertOk()->assertSee('Dos libras + $35.000 (se acabó)')->assertSee('plantilla-caracteristica', false);
    $this->put($ruta, [...$datos, 'personalizacion_presente' => 1])->assertSessionHasNoErrors();
    expect($this->torta->fresh()->personalizacion)->toBeNull();

    $this->post('/negocio/catalogo/servicios', ['nombre' => 'Clase', 'descripcion' => 'Clase de repostería', 'precio' => '20000', 'duracion_minutos' => 60, ...$web])->assertSessionHasNoErrors();
    expect($this->negocio->servicios()->first()->personalizacion[0]['nombre'])->toBe('Tamaño');
    $this->get('/negocio/catalogo')->assertOk()->assertSee('Elige una');
});

test('los productos demo quedan con características válidas', function () {
    $espiga = $this->negocio;
    $espiga->update(['nombre' => 'Panaderia La Espiga']);
    $this->torta->update(['nombre' => 'Torta de chocolate por libra', 'personalizacion' => null]);
    $this->seed(Database\Seeders\PersonalizacionDemoSeeder::class);
    expect($this->torta->fresh()->personalizacion)->toHaveCount(4)
        ->and(Personalizacion::problema($this->torta->fresh()->personalizacion, elecciones(['Relleno' => ['Mora'], 'Color de la cobertura' => ['Azul']]), 'Torta'))->toBeNull();
});
