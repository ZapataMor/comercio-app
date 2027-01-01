<?php

namespace Database\Seeders;

use App\Models\User;
use App\Models\Viaje;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * Un viaje ya en camino para probar el enlace en vivo con un teléfono de
 * verdad: Carlos (3990000002, clave 1920) lleva a Laura (3990000004) al
 * hospital. Se entra como Carlos en el teléfono y se abre el enlace en otra
 * pantalla: debe seguirlo también con la pantalla apagada.
 *
 *     php artisan db:seed --class=ViajeEnVivoDemoSeeder
 *
 * Necesita antes ConductorDemoSeeder. Al repetirlo termina el anterior.
 */
class ViajeEnVivoDemoSeeder extends Seeder
{
    public function run(): void
    {
        $carlos = User::where('telefono', '3990000002')->firstOrFail();
        $laura = User::where('telefono', '3990000004')->firstOrFail();

        Viaje::where('conductor_id', $carlos->id)->where('pasajero_id', $laura->id)
            ->whereIn('estado', Viaje::CON_CONDUCTOR)->update(['estado' => 'terminado', 'terminado_at' => now()]);

        $viaje = new Viaje([
            'pasajero_id' => $laura->id, 'conductor_id' => $carlos->id, 'vehiculo' => 'carro', 'estado' => 'en_curso',
            'origen_texto' => 'Parque principal', 'origen_lat' => 11.3776, 'origen_lng' => -72.2408,
            'destino_texto' => 'Hospital San José', 'destino_lat' => 11.38151, 'destino_lng' => -72.26625,
            'distancia_m' => 3600, 'duracion_s' => 600, 'precio_sugerido' => 9000, 'precio_ofrecido' => 9000, 'precio_final' => 9000,
            'aceptado_at' => now(), 'inicio_at' => now(),
        ]);
        $viaje->seguimiento = Str::random(32);
        $viaje->save();

        $this->command?->info('Lo comparte Laura:  '.$viaje->enlaceSeguimiento($laura));
        $this->command?->info('Lo comparte Carlos: '.$viaje->enlaceSeguimiento($carlos));
    }
}
