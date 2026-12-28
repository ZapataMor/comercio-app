<?php

namespace Database\Seeders;

use App\Models\Salida;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Viajes programados de prueba: tres conductores (camión, carro y taxi) que NO
 * son domiciliarios, una clienta con cupos apartados y viajes en los próximos
 * días: con cupos, vacío y lleno.
 *
 *     php artisan db:seed --class=SalidasDemoSeeder
 *
 * Se entra con el celular (3990000001 a 3990000004) y la clave 1920. Al correrlo
 * otra vez borra solo los viajes de estos conductores y los crea desde hoy.
 */
class SalidasDemoSeeder extends Seeder
{
    private const CONDUCTORES = [
        'carga' => ['3990000001', 'Jorge', 'Mejía', ['vehiculo' => 'carga', 'marca' => 'Chevrolet NHR', 'color' => 'Blanco', 'placa' => 'SAL101']],
        'carro' => ['3990000002', 'Carlos', 'Pérez', ['vehiculo' => 'carro', 'marca' => 'Renault Logan', 'color' => 'Gris', 'placa' => 'SAL102']],
        'taxi' => ['3990000003', 'Luis', 'Gómez', ['vehiculo' => 'taxi', 'marca' => 'Hyundai Atos', 'color' => 'Amarillo', 'placa' => 'SAL103']],
    ];

    public function run(): void
    {
        DB::transaction(function () {
            $quien = [];
            foreach (self::CONDUCTORES as $tipo => [$celular, $nombre, $apellidos, $vehiculo]) {
                $quien[$tipo] = $this->cuenta($celular, $nombre, $apellidos);
                app(ViajesDemoSeeder::class)->ficha($quien[$tipo], $vehiculo);
            }
            // El SOAT de los camiones de prueba se vence en 10 días; este viaja sin líos.
            $quien['carga']->conductor()->update(['soat_vence' => today()->addMonths(9)]);
            $laura = $this->cuenta('3990000004', 'Laura', 'Díaz');

            Salida::whereIn('conductor_id', collect($quien)->pluck('id'))->delete();

            $this->salida($quien['carro'], 'Maicao', 'Riohacha', 'Terminal de transportes', 1, '06:00', 4, 25000, 'Una maleta por persona', [$laura, 1, 'Llevo una maleta']);
            $this->salida($quien['carga'], 'Maicao', 'Riohacha', 'Mercado nuevo', 2, '05:00', 6, 60000, 'Ayudo a cargar', [$laura, 2, 'Una nevera y 3 cajas']);
            $this->salida($quien['taxi'], 'Maicao', 'Uribia', 'Parque principal', 3, '14:30', 2, 18000, null, [$laura, 2, null]);
            $this->salida($quien['carro'], 'Riohacha', 'Maicao', 'Terminal de Riohacha', 4, '16:00', 4, 25000);
        });
    }

    /** Una cuenta de cliente con celular verificado y clave 1920. */
    public function cuenta(string $celular, string $nombre, string $apellidos): User
    {
        $user = User::firstOrNew(['telefono' => $celular]);
        $user->forceFill([
            'telefono' => $celular, 'name' => $nombre, 'apellidos' => $apellidos, 'email' => "viajes{$celular}@demo.co",
            'password' => $user->password ?? 'password123', 'pin' => Hash::make('1920'), 'pin_fallidos' => 0, 'pin_bloqueado_at' => null,
            'telefono_verificado_at' => $user->telefono_verificado_at ?? now(), 'terminos_aceptados_at' => $user->terminos_aceptados_at ?? now(),
        ])->save();
        $user->syncRoles(['usuario']);

        return $user;
    }

    /** @param  array{0: User, 1: int, 2: ?string}|null  $reserva */
    private function salida(User $conductor, string $origen, string $destino, string $punto, int $dias, string $hora, int $cupos, int $precio, ?string $notas = null, ?array $reserva = null): void
    {
        $salida = Salida::create([
            'conductor_id' => $conductor->id, 'vehiculo' => $conductor->conductor()->value('vehiculo'), 'origen' => $origen, 'destino' => $destino,
            'punto_encuentro' => $punto, 'sale_at' => today()->addDays($dias)->setTimeFromTimeString($hora),
            'cupos' => $cupos, 'precio_cupo' => $precio, 'notas' => $notas,
        ]);
        if ($reserva) {
            $salida->reservas()->create(['pasajero_id' => $reserva[0]->id, 'cupos' => $reserva[1], 'notas' => $reserva[2]]);
        }
    }
}
