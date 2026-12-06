<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Transporte de prueba: los domiciliarios demo quedan también como
 * conductores (moto, carro y carga), fuera de línea. Así, con
 * vitrina:cuentas-de-prueba (que conserva a los domiciliarios), en el
 * emulador del Domiciliario se prueba el modo conductor y en el del Cliente
 * se pide el viaje. Se puede correr varias veces sin duplicar.
 */
class ViajesDemoSeeder extends Seeder
{
    private const VEHICULOS = [
        ['vehiculo' => 'moto', 'marca' => 'AKT NKD 125', 'color' => 'Negra', 'placa' => 'KLM45F'],
        ['vehiculo' => 'carro', 'marca' => 'Chevrolet Spark GT', 'color' => 'Gris plata', 'placa' => 'GTR482'],
        ['vehiculo' => 'carga', 'marca' => 'Chevrolet NHR', 'color' => 'Blanco', 'placa' => 'WPN219'],
    ];

    public function run(): void
    {
        $domiciliarios = User::role('domiciliario')->whereNull('eliminado_at')->orderBy('id')->limit(count(self::VEHICULOS))->get();

        foreach ($domiciliarios as $i => $user) {
            $user->conductor()->updateOrCreate([], self::VEHICULOS[$i] + ['en_linea' => false]);
        }
    }
}
