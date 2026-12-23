<?php

namespace App\Console\Commands;

use App\Models\Negocio;
use App\Models\User;
use App\Support\Telefono\CodigosTelefono;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Role;

/**
 * Las dos cuentas para los revisores de Google Play y App Store. Los celulares
 * salen de WHATSAPP_CELULARES_REVISION, en este orden:
 *
 *  1. Cliente que también es domiciliario (para revisar el uso de la ubicación).
 *  2. Comerciante: trabajador administrador de un negocio de prueba.
 *
 * Al entrar ven el código en pantalla (ver CodigosTelefono::esDeRevision). Se
 * puede repetir: cambia la clave, desbloquea las cuentas y repara sus roles.
 */
class CuentasDeRevision extends Command
{
    protected $signature = 'vitrina:cuentas-de-revision
        {--clave= : Clave de 4 números para las dos cuentas}
        {--negocio= : Id del negocio de prueba que manejará el comerciante}';

    protected $description = 'Crea o repara las cuentas para los revisores de Google Play y App Store';

    public function handle(): int
    {
        $celulares = config('services.whatsapp.celulares_revision', []);
        $clave = (string) $this->option('clave');
        $negocio = Negocio::whereNull('archivado_at')->find($this->option('negocio'));

        if (count($celulares) !== 2 || collect($celulares)->contains(fn ($c) => CodigosTelefono::normalizar($c) !== $c)) {
            $this->error('Pon dos celulares de 10 dígitos en WHATSAPP_CELULARES_REVISION.');

            return self::FAILURE;
        }
        if (! preg_match('/\A\d{4}\z/', $clave) || ! $negocio) {
            $this->error('Faltan --clave (4 números) y --negocio (id de un negocio activo).');

            return self::FAILURE;
        }
        // Si el número ya es de una persona registrada, no se toca su cuenta.
        $ajena = User::whereIn('telefono', $celulares)->where('name', '!=', 'Revisión')->first();
        if ($ajena) {
            $this->error("El celular {$ajena->telefono} ya es de otra cuenta (id {$ajena->id}). Usa otro.");

            return self::FAILURE;
        }

        DB::transaction(function () use ($celulares, $clave, $negocio) {
            $cliente = $this->cuenta($celulares[0], 'Cliente', $clave, ['usuario', 'domiciliario']);
            $comerciante = $this->cuenta($celulares[1], 'Comerciante', $clave, ['usuario']);

            if (! $cliente->clienteDirecciones()->exists()) {
                $cliente->clienteDirecciones()->create(['direccion' => 'Calle 12 #10-20', 'barrio' => 'Centro', 'lat' => 11.3779, 'lng' => -72.2395, 'es_principal' => true]);
            }
            $negocio->miembros()->syncWithoutDetaching([$comerciante->id => [
                'rol' => Negocio::ROL_TRABAJADOR, 'activo' => true, 'cargo' => 'Administrador', 'administrador' => true,
                'gestionar_pedidos' => true, 'modificar_inventario' => true, 'cambiar_estado' => true,
            ]]);
        });

        $this->info("Listo: {$celulares[0]} (cliente y domiciliario) y {$celulares[1]} (comerciante de {$negocio->nombre}).");

        return self::SUCCESS;
    }

    private function cuenta(string $telefono, string $apellidos, string $clave, array $roles): User
    {
        $user = User::where('telefono', $telefono)->first() ?? new User;
        $user->forceFill([
            'name' => 'Revisión', 'apellidos' => $apellidos, 'telefono' => $telefono,
            'telefono_verificado_at' => now(), 'terminos_aceptados_at' => now(),
            'pin' => Hash::make($clave), 'pin_fallidos' => 0, 'pin_bloqueado_at' => null,
        ])->save();
        foreach ($roles as $rol) {
            $user->assignRole(Role::findOrCreate($rol, 'web'));
        }

        return $user;
    }
}
