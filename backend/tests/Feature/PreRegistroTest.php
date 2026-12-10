<?php

use App\Models\PreRegistro;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Spatie\Permission\Models\Role;

// Pre-registro público (temporal) en /pre-registro: la persona, su negocio
// con productos y servicios, y sus propiedades, cada uno con su punto en el mapa.

function datosPreRegistro(array $cambios = []): array
{
    return array_replace_recursive([
        'nombre' => 'María José', 'apellidos' => 'Pérez Gómez', 'telefono' => '300 123 4567',
        'email' => '', 'calle' => '15', 'carrera' => '', 'numero' => '10-20', 'barrio' => 'Centro',
        'lat' => '11.3826', 'lng' => '-72.2432', 'acepta_terminos' => '1',
        'tiene_negocio' => '0', 'tiene_propiedad' => '0',
    ], $cambios);
}

function negocioPreRegistro(string $oferta = 'ambos'): array
{
    return [
        'tiene_negocio' => '1', 'oferta' => $oferta,
        'negocio' => [
            'nombre' => 'Panadería La Espiga', 'tipo' => 'Panadería', 'descripcion' => 'Pan artesanal',
            'telefono' => '', 'calle' => '12', 'carrera' => '9', 'numero' => '8-30', 'barrio' => 'Centro',
            'lat' => '11.38', 'lng' => '-72.24', 'entrega' => 'ambos', 'atencion' => 'cliente',
            'dias' => ['lun', 'mar', 'mie'], 'abre' => '07:00', 'cierra' => '19:00',
        ],
        'productos' => [['nombre' => 'Pan de bono', 'precio' => '2.500', 'descripcion' => '']],
        'servicios' => [['nombre' => 'Tortas por encargo', 'precio' => '45.000', 'duracion' => '60']],
    ];
}

function adminPreRegistros(): User
{
    Role::findOrCreate('administrador', 'web');

    return User::factory()->create()->assignRole('administrador');
}

it('muestra el formulario público sin sesión', function () {
    $this->get('/pre-registro')->assertOk()
        ->assertDontSee('¿Tienes un negocio?')
        ->assertDontSee('data-pregunta=', false)
        ->assertDontSee('Repetir animación con sonido')
        ->assertSee('Solo quiero ser cliente')
        ->assertSee('Solo tengo propiedades en alquiler/venta')
        ->assertSee('¿Ofreces solo productos?')
        ->assertSee('¿Ofreces solo servicios?')
        ->assertSee('¿Ofreces servicios y productos?')
        // Barrio: un solo campo que se escribe o se elige (la lista va en data-barrios).
        ->assertSee('role="combobox"', false)
        ->assertSee('data-barrios=', false)
        ->assertDontSee('pr-barrio-selector', false);
});

it('guarda a una persona sin negocio con su casa en el mapa', function () {
    $this->postJson('/pre-registro', datosPreRegistro())->assertOk()->assertJson(['ok' => true]);

    $r = PreRegistro::sole();
    expect($r->telefono)->toBe('3001234567')
        ->and($r->direccion)->toBe('Calle 15 # 10-20')
        ->and($r->tiene_negocio)->toBeFalse()
        ->and($r->negocio)->toBeNull()
        ->and($r->email)->toBeNull();
});

it('responde qué número de comerciante, propietario o cliente es cada inscrito', function () {
    $propiedad = ['tiene_propiedad' => '1', 'propiedades' => [[
        'tipo' => 'alquiler', 'titulo' => 'Casa de 2 habitaciones', 'precio' => '900.000',
        'calle' => '', 'carrera' => '8', 'numero' => '22-10', 'barrio' => 'San José', 'lat' => '11.37', 'lng' => '-72.25',
    ]]];

    $this->postJson('/pre-registro', datosPreRegistro(['telefono' => '3000000001']))
        ->assertOk()->assertJson(['rol' => 'cliente', 'numero' => 1]);
    $this->postJson('/pre-registro', datosPreRegistro(negocioPreRegistro() + ['telefono' => '3000000002']))
        ->assertOk()->assertJson(['rol' => 'comerciante', 'numero' => 1]);
    $this->postJson('/pre-registro', datosPreRegistro(['telefono' => '3000000003']))
        ->assertOk()->assertJson(['rol' => 'cliente', 'numero' => 2]);
    $this->postJson('/pre-registro', datosPreRegistro($propiedad + ['telefono' => '3000000004']))
        ->assertOk()->assertJson(['rol' => 'propietario', 'numero' => 1]);
    $this->postJson('/pre-registro', datosPreRegistro(negocioPreRegistro('productos') + ['telefono' => '3000000005']))
        ->assertOk()->assertJson(['rol' => 'comerciante', 'numero' => 2]);
});

it('guarda el negocio con sus productos, servicios y la foto de la fachada', function () {
    Storage::fake('local');
    $datos = datosPreRegistro(negocioPreRegistro());
    $datos['negocio']['foto'] = UploadedFile::fake()->image('fachada.jpg', 800, 600);

    $this->post('/pre-registro', $datos, ['Accept' => 'application/json'])->assertOk();

    $r = PreRegistro::sole();
    expect($r->oferta)->toBe('ambos')
        ->and($r->negocio['direccion'])->toBe('Calle 12 Carrera 9 # 8-30')
        ->and($r->negocio['horario'])->toBe(['dias' => ['lun', 'mar', 'mie'], 'abre' => '07:00', 'cierra' => '19:00'])
        ->and($r->productos[0])->toMatchArray(['nombre' => 'Pan de bono', 'precio' => 2500])
        ->and($r->servicios[0])->toMatchArray(['precio' => 45000, 'duracion_minutos' => 60]);
    Storage::disk('local')->assertExists($r->negocio['foto']);

    $r->delete();
    Storage::disk('local')->assertMissing($r->negocio['foto']);
});

it('pregunta cómo entrega los productos y dónde hace el trabajo según lo que ofrece', function () {
    // Productos: pide la entrega y no guarda dónde trabaja.
    $productos = negocioPreRegistro('productos');
    unset($productos['negocio']['entrega']);
    $this->postJson('/pre-registro', datosPreRegistro($productos))
        ->assertUnprocessable()->assertJsonValidationErrors(['negocio.entrega'])->assertJsonMissingValidationErrors(['negocio.atencion']);
    $productos['negocio']['entrega'] = 'local';
    $this->postJson('/pre-registro', datosPreRegistro($productos))->assertOk();
    $r = PreRegistro::sole();
    expect($r->negocio['entrega'])->toBe('local')->and($r->negocio['atencion'])->toBeNull()
        ->and($r->negocio['domicilios'])->toBeFalse()
        ->and($r->textoEntrega())->toBe('Productos: solo para recoger en el local');

    // Servicios: pide dónde trabaja, no la entrega; ir donde el cliente cuenta como domicilio.
    $servicios = negocioPreRegistro('servicios');
    unset($servicios['negocio']['atencion']);
    $this->postJson('/pre-registro', datosPreRegistro($servicios + ['telefono' => '3011112222']))
        ->assertUnprocessable()->assertJsonValidationErrors(['negocio.atencion'])->assertJsonMissingValidationErrors(['negocio.entrega']);
    $servicios['negocio']['atencion'] = 'ambos';
    $this->postJson('/pre-registro', datosPreRegistro($servicios + ['telefono' => '3011112222']))->assertOk();
    $r = PreRegistro::where('telefono', '3011112222')->sole();
    expect($r->negocio['entrega'])->toBeNull()->and($r->negocio['domicilios'])->toBeTrue()
        ->and($r->textoEntrega())->toBe('Servicios: en su local o donde el cliente');

    // Valores que no son de la lista, no.
    $mal = negocioPreRegistro('ambos');
    $mal['negocio']['entrega'] = 'volando';
    $this->postJson('/pre-registro', datosPreRegistro($mal + ['telefono' => '3022223333']))
        ->assertUnprocessable()->assertJsonValidationErrors(['negocio.entrega']);

    // Los primeros pre-registros solo guardaban Sí/No.
    $viejo = new PreRegistro(['negocio' => ['domicilios' => true]]);
    expect($viejo->textoEntrega())->toBe('Hace domicilios');
});

it('si solo ofrece productos no guarda servicios', function () {
    $this->postJson('/pre-registro', datosPreRegistro(negocioPreRegistro('productos')))->assertOk();

    expect(PreRegistro::sole()->servicios)->toBeNull();
});

it('no deja más de 5 productos ni un negocio sin su punto en el mapa', function () {
    $datos = datosPreRegistro(negocioPreRegistro('productos'));
    $datos['productos'] = array_fill(0, 6, ['nombre' => 'Pan', 'precio' => '1000']);
    $datos['negocio']['lat'] = '';

    $this->postJson('/pre-registro', $datos)->assertUnprocessable()
        ->assertJsonValidationErrors(['productos', 'negocio.lat']);
});

it('guarda las propiedades con su mapa y solo las características de su tipo', function () {
    $this->postJson('/pre-registro', datosPreRegistro(['tiene_propiedad' => '1', 'propiedades' => [[
        'tipo' => 'eventos', 'titulo' => 'Patio La Ceiba', 'precio' => '800.000', 'calle' => '20', 'numero' => '5',
        'barrio' => 'Centro', 'lat' => '11.37', 'lng' => '-72.23', 'capacidad' => '120', 'habitaciones' => '3',
        'caracteristicas' => ['Sonido', 'Garaje'],
    ]]]))->assertOk();

    $p = PreRegistro::sole()->propiedades[0];
    expect($p)->toMatchArray(['tipo' => 'eventos', 'precio' => 800000, 'capacidad' => 120, 'habitaciones' => null])
        ->and($p['caracteristicas'])->toBe(['Sonido']);
});

it('pide dirección válida, términos y no repite el celular', function () {
    $this->postJson('/pre-registro', datosPreRegistro(['calle' => '', 'acepta_terminos' => '0']))
        ->assertUnprocessable()->assertJsonValidationErrors(['direccion', 'acepta_terminos']);

    $this->postJson('/pre-registro', datosPreRegistro())->assertOk();
    $this->postJson('/pre-registro', datosPreRegistro(['telefono' => '3001234567']))
        ->assertUnprocessable()->assertJsonValidationErrors(['telefono']);
});

it('solo el administrador ve los pre-registros y sus fotos', function () {
    Storage::fake('local');
    $datos = datosPreRegistro(negocioPreRegistro());
    $datos['negocio']['foto'] = UploadedFile::fake()->image('fachada.jpg');
    $this->post('/pre-registro', $datos, ['Accept' => 'application/json'])->assertOk();
    $r = PreRegistro::sole();

    $this->actingAs(User::factory()->create(), 'web')->get('/admin/pre-registros')->assertForbidden();

    $admin = adminPreRegistros();
    $this->actingAs($admin, 'web')->get('/admin/pre-registros')->assertOk()->assertSee('Panadería La Espiga');
    $this->actingAs($admin, 'web')->get("/admin/pre-registros/{$r->id}")->assertOk()->assertSee('Pan de bono');
    $this->actingAs($admin, 'web')->get("/admin/pre-registros/{$r->id}/foto/negocio")->assertOk();
    $this->actingAs($admin, 'web')->delete("/admin/pre-registros/{$r->id}")->assertRedirect('/admin/pre-registros');
    expect(PreRegistro::count())->toBe(0);
});

it('el módulo del administrador filtra, busca y descarga en Excel', function () {
    $this->postJson('/pre-registro', datosPreRegistro(negocioPreRegistro()))->assertOk();
    $this->postJson('/pre-registro', datosPreRegistro(['nombre' => 'Carlos', 'telefono' => '3204445566', 'tiene_propiedad' => '1', 'propiedades' => [[
        'tipo' => 'alquiler', 'titulo' => 'Casa del parque', 'precio' => '900000', 'calle' => '3', 'numero' => '4',
        'barrio' => 'San José', 'lat' => '11.37', 'lng' => '-72.23',
    ]]]))->assertOk();
    $admin = adminPreRegistros();

    $this->actingAs($admin, 'web')->get('/admin/pre-registros')->assertOk()
        ->assertSee('Panadería La Espiga')->assertSee('Pan de bono ($2.500)')->assertSee('Casa del parque')
        ->assertSee('Pre-registros');
    $this->actingAs($admin, 'web')->get('/admin/pre-registros?filtro=negocio')->assertOk()
        ->assertSee('Panadería La Espiga')->assertDontSee('Casa del parque');
    $this->actingAs($admin, 'web')->get('/admin/pre-registros?buscar=carlos')->assertOk()
        ->assertSee('Casa del parque')->assertDontSee('Panadería La Espiga');
    $this->actingAs($admin, 'web')->get('/admin/pre-registros?buscar=espiga')->assertOk()
        ->assertSee('Panadería La Espiga')->assertDontSee('Casa del parque');
    $this->actingAs($admin, 'web')->get('/admin/pre-registros?filtro=otro')->assertSessionHasErrors('filtro');

    $csv = $this->actingAs($admin, 'web')->get('/admin/pre-registros/exportar')->assertOk()->streamedContent();
    expect($csv)->toContain('Panadería La Espiga')->toContain('Pan de bono ($2.500)')
        ->toContain('Casa en alquiler: Casa del parque, $900.000 al mes')->toContain('3001234567');
});
