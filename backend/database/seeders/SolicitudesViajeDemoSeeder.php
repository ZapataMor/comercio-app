<?php

namespace Database\Seeders;

use App\Models\Viaje;
use Illuminate\Database\Seeder;

/**
 * Gente pidiendo viaje en Maicao ahora mismo: tres en carro, uno en taxi, uno
 * en moto y un acarreo. Sirve para ver el mapa de solicitudes del conductor.
 *
 *     php artisan db:seed --class=SolicitudesViajeDemoSeeder
 *
 * Las solicitudes de verdad se cierran a los 10 minutos; estas duran 2 horas.
 * Al correrlo otra vez borra los viajes de estos pasajeros y los pide de nuevo.
 * Los pasajeros entran con el celular (3990000011 a 3990000016) y la clave 1920.
 */
class SolicitudesViajeDemoSeeder extends Seeder
{
    /** celular, nombre, apellidos, vehículo, [recogida, lat, lng], [destino, lat, lng], metros, segundos, precio, notas */
    private const PEDIDOS = [
        ['3990000011', 'Marta', 'Epiayú', 'carro', ['Parque principal', 11.3776, -72.2408], ['Hospital San José', 11.38151, -72.26625], 3600, 600, 9000, null],
        ['3990000012', 'Andrés', 'Iguarán', 'carro', ['Barrio San José', 11.3862, -72.2365], ['Terminal de transportes', 11.3725, -72.2492], 2700, 480, 8000, 'Llevo una maleta'],
        ['3990000013', 'Sofía', 'Pushaina', 'carro', ['Mercado público', 11.3798, -72.2476], ['Riohacha', 11.544938, -72.915052], 76000, 4500, 120000, 'Somos dos'],
        ['3990000014', 'Rosa', 'Uriana', 'taxi', ['Parque principal', 11.3776, -72.2408], ['Barrio San José', 11.3862, -72.2365], 1500, 300, 7000, null],
        ['3990000015', 'Kevin', 'Mendoza', 'moto', ['Mercado público', 11.3798, -72.2476], ['Parque principal', 11.3776, -72.2408], 1100, 240, 3500, null],
        ['3990000016', 'Elena', 'Barros', 'carga', ['Barrio San José', 11.3862, -72.2365], ['Mercado público', 11.3798, -72.2476], 1900, 420, 45000, 'Una nevera y una cama'],
    ];

    public function run(): void
    {
        foreach (self::PEDIDOS as [$celular, $nombre, $apellidos, $vehiculo, $origen, $destino, $metros, $segundos, $precio, $notas]) {
            $pasajero = app(SalidasDemoSeeder::class)->cuenta($celular, $nombre, $apellidos);
            Viaje::where('pasajero_id', $pasajero->id)->delete();
            Viaje::create([
                'pasajero_id' => $pasajero->id, 'vehiculo' => $vehiculo,
                'origen_texto' => $origen[0], 'origen_lat' => $origen[1], 'origen_lng' => $origen[2],
                'destino_texto' => $destino[0], 'destino_lat' => $destino[1], 'destino_lng' => $destino[2],
                'distancia_m' => $metros, 'duracion_s' => $segundos, 'precio_sugerido' => $precio, 'precio_ofrecido' => $precio,
                'notas' => $notas, 'expira_at' => now()->addHours(2),
            ]);
        }
    }
}
