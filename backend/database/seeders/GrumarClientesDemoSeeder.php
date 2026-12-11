<?php

namespace Database\Seeders;

use App\Gestion\ClientesPreferenciales;
use App\Models\Negocio;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Clientes preferenciales de prueba para Grumar: los niveles 1A (10 %),
 * 1B (5 %) y Constructoras (15 %), y tres de sus clientes de prueba con nivel
 * (Luz Marina es 1B: entra con ella en la app para ver su descuento).
 * Va después de GrumarDemoSeeder. Se puede correr varias veces.
 *
 *   php artisan db:seed --class=GrumarClientesDemoSeeder
 */
class GrumarClientesDemoSeeder extends Seeder
{
    public function run(): void
    {
        $negocio = Negocio::where('nombre', 'Grumar')->first();
        if (! $negocio) {
            $this->command?->warn('Falta Grumar: corre primero GrumarDemoSeeder.');

            return;
        }
        $dueno = $negocio->user;
        $negocio->clientesNegocio()->delete();
        $negocio->nivelesCliente()->delete();

        $niveles = collect([['1A', 10], ['1B', 5], ['Constructoras', 15]])
            ->mapWithKeys(fn ($n) => [$n[0] => ClientesPreferenciales::guardarNivel($negocio, ['nombre' => $n[0], 'descuento' => $n[1]])]);

        foreach (['cliente.grumar1@demo.co' => '1A', 'cliente.grumar2@demo.co' => '1B', 'cliente.grumar5@demo.co' => 'Constructoras'] as $correo => $nivel) {
            $cliente = User::where('email', $correo)->first();
            if ($cliente) {
                ClientesPreferenciales::asignar($negocio, $cliente, $niveles[$nivel], $dueno);
            }
        }
        $this->command?->info('Grumar: 3 niveles y 3 clientes con nivel (Luz Marina es 1B).');
    }
}
