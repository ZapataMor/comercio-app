<?php

namespace Database\Seeders;

use App\Models\Conductor;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Storage;

/**
 * Transporte de prueba: los domiciliarios demo quedan también como
 * conductores, uno por tipo de vehículo, fuera de línea y con fotos dibujadas.
 * Todos aprobados menos el motocarro, que queda «por revisar» para probar la
 * aprobación del administrador.
 *
 * Así, con vitrina:cuentas-de-prueba (que conserva a los domiciliarios), en el
 * emulador del Domiciliario se prueba el modo conductor y en el del Cliente
 * se pide el viaje. Se puede correr varias veces sin duplicar.
 */
class ViajesDemoSeeder extends Seeder
{
    private const VEHICULOS = [
        ['vehiculo' => 'moto', 'marca' => 'AKT NKD 125', 'color' => 'Negra', 'placa' => 'KLM45F'],
        ['vehiculo' => 'motocarro', 'marca' => 'Bajaj Torito', 'color' => 'Rojo', 'placa' => '381ABD'],
        ['vehiculo' => 'carga', 'marca' => 'Chevrolet NHR', 'color' => 'Blanco', 'placa' => 'WPN219'],
        ['vehiculo' => 'taxi', 'marca' => 'Hyundai Atos', 'color' => 'Amarillo', 'placa' => 'TXM507'],
        ['vehiculo' => 'carro', 'marca' => 'Chevrolet Spark GT', 'color' => 'Gris plata', 'placa' => 'GTR482'],
    ];

    public function run(): void
    {
        $domiciliarios = User::role('domiciliario')->whereNull('eliminado_at')->orderBy('id')->limit(count(self::VEHICULOS))->get();

        foreach ($domiciliarios as $i => $user) {
            $datos = self::VEHICULOS[$i];
            // Al conductor se le exigen apellidos: los domiciliarios demo no traen.
            $user->apellidos ?: $user->update(['apellidos' => 'Pérez']);
            $this->ficha($user, $datos);
        }
    }

    /**
     * La ficha de conductor con fotos y documentos dibujados y al día.
     *
     * @param  array{vehiculo: string, marca: string, color: string, placa: string}  $datos
     */
    public function ficha(User $user, array $datos): void
    {
        /** @var Conductor $conductor */
        $conductor = $user->conductor()->updateOrCreate([], $datos + ['en_linea' => false]);
        $conductor->forceFill([
            'foto_persona' => $this->cara($user->id),
            'foto_vehiculo' => $this->vehiculo($user->id, $datos['placa']),
            'foto_licencia' => $this->documento($user->id, 'licencia', 'LICENCIA'),
            'licencia_vence' => today()->addYears(6),
            'foto_soat' => $this->documento($user->id, 'soat', 'SOAT '.$datos['placa']),
            // El del camión se vence pronto: para ver el aviso en la app y el panel.
            'soat_vence' => $datos['vehiculo'] === 'carga' ? today()->addDays(10) : today()->addMonths(9),
            'foto_tecnomecanica' => $this->documento($user->id, 'tecnomecanica', 'TECNOMECANICA'),
            'tecnomecanica_vence' => today()->addMonths(7),
            'tecnomecanica_nueva' => false,
            'documentos_revisar_at' => null,
            'aprobado_at' => $datos['vehiculo'] === 'motocarro' ? null : now(),
            'rechazado_at' => null,
            'rechazo_motivo' => null,
        ])->save();
    }

    /** Una cara sencilla. */
    private function cara(int $id): string
    {
        $im = imagecreatetruecolor(500, 500);
        imagefill($im, 0, 0, imagecolorallocate($im, 203, 225, 234));
        $piel = imagecolorallocate($im, 198, 140, 100);
        $oscuro = imagecolorallocate($im, 50, 35, 30);
        imagefilledellipse($im, 250, 560, 420, 380, imagecolorallocate($im, 23, 110, 89));
        imagefilledellipse($im, 250, 215, 240, 260, $oscuro);
        imagefilledellipse($im, 250, 245, 210, 250, $piel);
        imagefilledellipse($im, 208, 235, 20, 24, $oscuro);
        imagefilledellipse($im, 292, 235, 20, 24, $oscuro);
        imagesetthickness($im, 6);
        imagearc($im, 250, 285, 90, 60, 20, 160, $oscuro);

        return $this->guardar($im, "conductores/demo-{$id}-persona.jpg");
    }

    /** Un vehículo sencillo con su placa legible. */
    private function vehiculo(int $id, string $placa): string
    {
        $im = imagecreatetruecolor(900, 600);
        $blanco = imagecolorallocate($im, 255, 255, 255);
        $negro = imagecolorallocate($im, 30, 30, 35);
        imagefill($im, 0, 0, imagecolorallocate($im, 190, 215, 225));
        imagefilledrectangle($im, 0, 440, 900, 600, imagecolorallocate($im, 130, 130, 130));
        $color = imagecolorallocate($im, 60 + $id * 47 % 160, 60 + $id * 83 % 140, 70 + $id * 29 % 150);
        imagefilledrectangle($im, 250, 110, 650, 270, $color);
        imagefilledrectangle($im, 160, 260, 740, 450, $color);
        imagefilledrectangle($im, 290, 140, 610, 250, $blanco);
        imagefilledellipse($im, 250, 455, 120, 120, $negro);
        imagefilledellipse($im, 650, 455, 120, 120, $negro);

        // La letra de GD es diminuta: se escribe pequeña y se agranda.
        $letrero = imagecreatetruecolor(62, 20);
        imagefill($letrero, 0, 0, imagecolorallocate($letrero, 250, 204, 21));
        imagestring($letrero, 5, 4, 2, $placa, imagecolorallocate($letrero, 20, 20, 20));
        imagecopyresized($im, $letrero, 326, 320, 0, 0, 248, 80, 62, 20);

        return $this->guardar($im, "conductores/demo-{$id}-vehiculo.jpg");
    }

    /** Un documento de mentiras con su nombre bien grande. */
    private function documento(int $id, string $clave, string $texto): string
    {
        $im = imagecreatetruecolor(800, 600);
        imagefill($im, 0, 0, imagecolorallocate($im, 236, 242, 247));
        imagefilledrectangle($im, 0, 0, 800, 90, imagecolorallocate($im, 23, 110, 89));
        $letrero = imagecreatetruecolor(160, 20);
        imagefill($letrero, 0, 0, imagecolorallocate($letrero, 236, 242, 247));
        imagestring($letrero, 5, 4, 2, $texto, imagecolorallocate($letrero, 30, 30, 35));
        imagecopyresized($im, $letrero, 60, 240, 0, 0, 680, 85, 160, 20);

        return $this->guardar($im, "conductores/demo-{$id}-{$clave}.jpg");
    }

    private function guardar(\GdImage $im, string $ruta): string
    {
        ob_start();
        imagejpeg($im, null, 85);
        Storage::disk('local')->put($ruta, (string) ob_get_clean());

        return $ruta;
    }
}
