<?php

namespace Database\Seeders;

use App\Models\SalidaAviso;
use App\Models\SalidaSerie;
use App\Models\User;
use App\Models\Viaje;
use App\Support\SeriesSalida;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

/**
 * Un conductor con movimiento: Carlos (carro, 3990000002, clave 1920) con seis
 * semanas de viajes hechos (para «Tus ganancias»), dos viajes para más tarde,
 * uno con parada; gente esperando viaje, y un programado que se repite.
 *
 *     php artisan db:seed --class=ConductorDemoSeeder
 *
 * Corre antes SalidasDemoSeeder y rehace todo desde hoy; no toca otras cuentas.
 */
class ConductorDemoSeeder extends Seeder
{
    /** Horas a las que pide la gente: temprano, al mediodía y al salir del trabajo. */
    private const HORAS = [6, 7, 7, 12, 12, 13, 17, 18, 18, 20];

    public function run(): void
    {
        $this->call(SalidasDemoSeeder::class);
        $carlos = User::where('telefono', '3990000002')->firstOrFail();
        $laura = User::where('telefono', '3990000004')->firstOrFail();
        $marta = app(SalidasDemoSeeder::class)->cuenta('3990000011', 'Marta', 'Epiayú');

        Viaje::where('conductor_id', $carlos->id)->delete();
        Viaje::whereIn('pasajero_id', [$laura->id, $marta->id])->delete();
        SalidaSerie::where('conductor_id', $carlos->id)->delete();
        SalidaAviso::whereIn('user_id', [$laura->id, $marta->id])->delete();

        for ($dias = 42; $dias >= 0; $dias--) {
            // Unos días más que otros, siempre igual al correrlo de nuevo.
            for ($n = 0; $n < [3, 5, 2, 4, 6, 7, 0][$dias % 7]; $n++) {
                $cuando = today()->subDays($dias)->setTime(self::HORAS[($dias + $n * 3) % 10], 10);
                if ($cuando->isPast()) {
                    $this->viaje($laura, $cuando, [
                        'conductor_id' => $carlos->id, 'estado' => 'terminado', 'precio_final' => 7000 + 1500 * (($dias + $n) % 4),
                        'aceptado_at' => $cuando, 'inicio_at' => $cuando, 'terminado_at' => $cuando->copy()->addMinutes(12), 'estrellas_conductor' => 5, 'estrellas_pasajero' => 5,
                    ]);
                }
            }
        }

        $this->viaje($laura, now(), ['estado' => Viaje::AGENDADO, 'programado_para' => today()->addDay()->setTime(5, 0), 'automatico' => true,
            'parada_texto' => 'Barrio San José', 'parada_lat' => 11.3862, 'parada_lng' => -72.2365, 'destino_texto' => 'Terminal de transportes', 'destino_lat' => 11.3725, 'destino_lng' => -72.2492]);
        $this->viaje($marta, now(), ['estado' => Viaje::AGENDADO, 'programado_para' => today()->addDays(2)->setTime(7, 30), 'automatico' => true,
            'conductor_id' => $carlos->id, 'precio_final' => 9000, 'aceptado_at' => now()]);

        foreach ([$laura, $marta] as $quien) {
            SalidaAviso::create(['user_id' => $quien->id, 'tipo' => 'personas', 'origen' => 'Maicao', 'destino' => 'Uribia', 'fecha' => today()->addDays(3), 'vence' => today()->addDays(3)]);
        }
        SeriesSalida::generar(SalidaSerie::create([
            'conductor_id' => $carlos->id, 'vehiculo' => 'carro', 'origen' => 'Maicao', 'destino' => 'Riohacha', 'punto_encuentro' => 'Terminal de transportes',
            'dias' => [1, 3, 5], 'hora' => '13:00', 'desde' => today(), 'cupos' => 4, 'precio_cupo' => 25000,
        ]));
    }

    private function viaje(User $pasajero, Carbon $pedido, array $datos): void
    {
        $viaje = new Viaje($datos + [
            'pasajero_id' => $pasajero->id, 'vehiculo' => 'carro', 'origen_texto' => 'Parque principal', 'origen_lat' => 11.3776, 'origen_lng' => -72.2408,
            'destino_texto' => 'Hospital San José', 'destino_lat' => 11.38151, 'destino_lng' => -72.26625, 'distancia_m' => 3600, 'duracion_s' => 600,
            'precio_sugerido' => 9000, 'precio_ofrecido' => 9000,
        ]);
        $viaje->created_at = $pedido;
        $viaje->save();
    }
}
