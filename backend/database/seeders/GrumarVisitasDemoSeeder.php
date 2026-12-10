<?php

namespace Database\Seeders;

use App\Models\Negocio;
use App\Models\VisitaMedida;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Storage;

/**
 * Visitas para medir de prueba para Grumar (Pedidos a la medida): pendientes
 * hoy, mañana y en la semana, una sin marcar (ya pasó la hora), una hecha por
 * cotizar con fotos, una hecha que ya tiene su cotización (COT-0001) y una
 * cancelada. Va después de GrumarCotizacionesDemoSeeder. Se puede correr
 * varias veces: borra las de Grumar y las vuelve a crear.
 *
 *   php artisan db:seed --class=GrumarVisitasDemoSeeder
 */
class GrumarVisitasDemoSeeder extends Seeder
{
    private const IMAGENES = 'database/seeders/imagenes/grumar';

    public function run(): void
    {
        $negocio = Negocio::where('nombre', 'Grumar')->first();
        if (! $negocio) {
            $this->command?->warn('No existe Grumar: corre primero GrumarDemoSeeder.');

            return;
        }
        foreach ($negocio->visitasMedida()->get() as $vieja) {
            foreach ($vieja->fotos ?? [] as $foto) {
                Storage::disk('public')->delete(substr($foto, strlen('/storage/')));
            }
        }
        $negocio->visitasMedida()->delete();

        // Quien sale a medir en Grumar es Óscar; si no está, el dueño.
        $oscar = $negocio->miembrosActivos()->where('name', 'Óscar')->value('users.id') ?? $negocio->user_id;
        $hoy = today();
        $porton = $negocio->cotizaciones()->where('numero', 1)->first();

        $visitas = [
            ['pendiente', $hoy->copy()->setTime(15, 0), 60, $oscar, 'Yolanda Ipuana', '3205551234', 'Calle 12 # 14-20, barrio Majupay', '3 ventanas corredizas para la sala'],
            ['pendiente', $hoy->copy()->addDay()->setTime(9, 0), 90, $oscar, 'Ferretería El Progreso', '3008889900', 'Carrera 10 # 15-04, centro', 'Marquesina para la entrada del local'],
            ['pendiente', $hoy->copy()->addDays(4)->setTime(10, 30), 60, null, 'Rosa Pushaina', '3157774411', 'Calle 20 # 3-18, barrio Los Olivos', 'Reja para el antejardín'],
            ['sin_marcar', $hoy->copy()->subDay()->setTime(16, 0), 60, $oscar, 'Martín Uriana', '3112223344', 'Calle 9 # 11-50, barrio San José', 'Puerta de patio en lámina'],
            ['hecha', $hoy->copy()->subDays(2)->setTime(8, 30), 60, $oscar, 'Diana Gómez', '3014445566', 'Carrera 7 # 18-22, barrio Villa Inés', 'Escalera recta para el segundo piso',
                'medidas' => 'Altura de piso a piso 2,80 m · ancho de escalera 0,90 m · espacio disponible 3,60 m de largo',
                'notas' => "Quiere peldaños en lámina antideslizante y pasamanos de un solo lado (pared a la izquierda).\nColor negro mate.",
                'fotos' => ['producto-escalera-recta.jpg', 'producto-baranda.jpg']],
            ['hecha', $hoy->copy()->subDays(1)->setTime(10, 0), 60, $oscar, 'Carlos Pérez', '3004567812', 'Calle 14 # 6-40, barrio Ernesto Ballesteros', 'Portón corredizo para garaje',
                'medidas' => '3,20 m de ancho × 2,30 m de alto', 'notas' => 'Riel inferior; el piso tiene buen nivel.',
                'fotos' => ['producto-porton-corredizo.jpg'], 'cotizacion' => $porton?->id],
            ['cancelada', $hoy->copy()->addDays(2)->setTime(14, 0), 60, $oscar, 'Luis Epinayú', '3189990011', 'Calle 3 # 22-10, barrio Aeropuerto', 'Base para tanque elevado',
                'motivo' => 'Ya lo mandó a hacer con otro taller.'],
        ];

        foreach ($visitas as $i => $d) {
            [$estado, $inicio, $duracion, $quien, $cliente, $tel, $direccion, $titulo] = $d;
            $v = new VisitaMedida([
                'cliente_nombre' => $cliente, 'cliente_telefono' => $tel, 'direccion' => $direccion, 'titulo' => $titulo,
                'inicio' => $inicio, 'duracion_minutos' => $duracion, 'trabajador_id' => $quien,
            ]);
            $v->forceFill([
                'negocio_id' => $negocio->id,
                'numero' => $i + 1,
                'creada_por' => $negocio->user_id,
                'estado' => $estado === 'sin_marcar' ? 'pendiente' : $estado,
                'medidas' => $d['medidas'] ?? null,
                'notas' => $d['notas'] ?? null,
                'fotos' => array_map(fn ($f) => $this->foto($f), $d['fotos'] ?? []),
                'hecha_at' => $estado === 'hecha' ? $inicio->copy()->addMinutes($duracion) : null,
                'cancelada_at' => $estado === 'cancelada' ? $hoy->copy()->subDay()->setTime(11, 0) : null,
                'motivo_cancelacion' => $d['motivo'] ?? null,
                'cotizacion_id' => $d['cotizacion'] ?? null,
                'created_at' => $inicio->copy()->subDays(3),
                'updated_at' => $inicio->copy()->subDays(3),
            ])->save();
        }

        $this->command?->info('Grumar: '.count($visitas).' visitas para medir de prueba.');
    }

    /** Copia una imagen de prueba al disco público y devuelve su ruta pública. */
    private function foto(string $archivo): string
    {
        $destino = 'visitas/grumar/'.$archivo;
        Storage::disk('public')->put($destino, file_get_contents(base_path(self::IMAGENES.'/'.$archivo)));

        return '/storage/'.$destino;
    }
}
