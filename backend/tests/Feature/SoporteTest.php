<?php

use App\Support\Soporte;
use Illuminate\Support\Carbon;

// Soporte por WhatsApp en horario de oficina (ver App\Support\Soporte).

afterEach(fn () => Carbon::setTestNow());

test('sin número configurado la app no muestra el soporte', function () {
    config(['vitrina.soporte_whatsapp' => '']);

    $this->getJson('/api/ajustes')
        ->assertOk()
        ->assertJsonPath('soporte.whatsapp', null)
        ->assertJsonPath('soporte.horario', 'Lunes a viernes de 8:00 a. m. a 6:00 p. m.');
});

test('con número lo entrega solo en dígitos, también a quien explora sin cuenta', function () {
    config(['vitrina.soporte_whatsapp' => '+57 300 123 4567']);

    $this->getJson('/api/ajustes')->assertOk()->assertJsonPath('soporte.whatsapp', '573001234567');
});

test('el horario de oficina es de lunes a viernes de 8 a. m. a 6 p. m. en hora de Colombia', function () {
    $bogota = fn (string $fecha) => Carbon::parse($fecha, 'America/Bogota');

    expect(Soporte::enHorario($bogota('2026-12-04 08:00')))->toBeTrue()   // viernes
        ->and(Soporte::enHorario($bogota('2026-12-04 17:59')))->toBeTrue()
        ->and(Soporte::enHorario($bogota('2026-12-04 18:00')))->toBeFalse()
        ->and(Soporte::enHorario($bogota('2026-12-04 07:59')))->toBeFalse()
        ->and(Soporte::enHorario($bogota('2026-12-05 10:00')))->toBeFalse() // sábado
        ->and(Soporte::enHorario($bogota('2026-12-06 10:00')))->toBeFalse(); // domingo

    Carbon::setTestNow($bogota('2026-12-07 09:30')); // lunes
    $this->getJson('/api/ajustes')->assertJsonPath('soporte.en_horario', true);
});
