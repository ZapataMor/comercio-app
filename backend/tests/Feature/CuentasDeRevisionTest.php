<?php

use App\Models\User;
use App\Support\Telefono\CodigosTelefono;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

/** WhatsApp de verdad encendido: a los demás el código les llega, no se muestra. */
beforeEach(function () {
    config([
        'services.whatsapp.driver' => 'cloud',
        'services.whatsapp.token' => 'token',
        'services.whatsapp.phone_number_id' => '123',
        'services.whatsapp.codigo_en_pantalla' => false,
        'services.whatsapp.celulares_revision' => ['3009999999', '3008888888'],
    ]);
    Http::fake(['*' => Http::response(['messages' => [['id' => 'x']]])]);
    $this->negocio = User::factory()->create()->negocio()->create(['nombre' => 'Tienda de prueba']);
});

function crearRevision($prueba, string $clave = '4826')
{
    return $prueba->artisan('vitrina:cuentas-de-revision', ['--clave' => $clave, '--negocio' => $prueba->negocio->id]);
}

test('los revisores entran con el código en pantalla, sin enviar WhatsApp y sin esperas', function () {
    crearRevision($this)->assertSuccessful();

    foreach (['3009999999', '3008888888'] as $celular) {
        $this->postJson('/api/login', ['telefono' => $celular, 'pin' => '4826'])->assertOk()->assertJsonStructure(['codigo_prueba']);
        // Otro intento enseguida también muestra un código.
        $codigo = $this->postJson('/api/login', ['telefono' => $celular, 'pin' => '4826'])->assertOk()->json('codigo_prueba');
        $this->postJson('/api/login/codigo', ['telefono' => $celular, 'pin' => '4826', 'codigo' => $codigo])
            ->assertOk()->assertJsonStructure(['token']);
    }
    Http::assertNothingSent();

    $cliente = User::firstWhere('telefono', '3009999999');
    expect($cliente->hasAllRoles(['usuario', 'domiciliario']))->toBeTrue()
        ->and(User::firstWhere('telefono', '3008888888')->negociosActivos()->pluck('negocios.id')->all())->toBe([$this->negocio->id]);
});

test('sin la clave no hay código, y «Olvidé mi clave» no lo muestra', function () {
    crearRevision($this)->assertSuccessful();

    $this->postJson('/api/login', ['telefono' => '3009999999', 'pin' => '1111'])->assertUnprocessable()->assertJsonMissingPath('codigo_prueba');
    $r = app(CodigosTelefono::class);
    foreach ([CodigosTelefono::CLAVE, CodigosTelefono::REGISTRO, CodigosTelefono::CAMBIO] as $proposito) {
        expect(fn () => $r->enviar('3009999999', $proposito))->toThrow(ValidationException::class);
    }
    Http::assertNothingSent();
});

test('a los demás el código les sigue llegando por WhatsApp', function () {
    $user = User::factory()->create(['telefono' => '3001234567']);
    $user->forceFill(['telefono_verificado_at' => now(), 'pin' => '4826'])->save();

    $this->postJson('/api/login', ['telefono' => '3001234567', 'pin' => '4826'])->assertOk()->assertJsonMissingPath('codigo_prueba');
    Http::assertSentCount(1);
});

test('las cuentas de prueba, por celular o por rango, también entran con el código en pantalla', function () {
    config(['services.whatsapp.celulares_prueba' => ['3000000000-3000000199', '3200000007', 'mal escrito']]);
    foreach (['3000000000', '3000000199', '3200000007'] as $celular) {
        User::factory()->create(['telefono' => $celular])->forceFill(['telefono_verificado_at' => now(), 'pin' => '1920'])->save();
        $this->postJson('/api/login', ['telefono' => $celular, 'pin' => '1111'])->assertUnprocessable()->assertJsonMissingPath('codigo_prueba');
        $codigo = $this->postJson('/api/login', ['telefono' => $celular, 'pin' => '1920'])->assertOk()->json('codigo_prueba');
        $this->postJson('/api/login/codigo', ['telefono' => $celular, 'pin' => '1920', 'codigo' => $codigo])->assertOk();
    }
    Http::assertNothingSent();

    // Justo por fuera del rango es una persona: le llega por WhatsApp.
    foreach (['3000000200', '3200000008', '3009999999'] as $celular) {
        expect(CodigosTelefono::esDePrueba($celular))->toBeFalse();
    }
});

test('repetir el comando desbloquea y cambia la clave; no toca la cuenta de otra persona', function () {
    crearRevision($this)->assertSuccessful();
    User::where('telefono', '3009999999')->update(['pin_bloqueado_at' => now(), 'pin_fallidos' => 5]);
    crearRevision($this, '7351')->assertSuccessful();
    $this->postJson('/api/login', ['telefono' => '3009999999', 'pin' => '7351'])->assertOk();
    expect(User::whereIn('telefono', ['3009999999', '3008888888'])->count())->toBe(2);

    User::where('telefono', '3008888888')->update(['name' => 'Ana']);
    crearRevision($this)->assertFailed();
});
