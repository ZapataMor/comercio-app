<?php

namespace Database\Seeders;

use App\Models\Cotizacion;
use App\Models\Negocio;
use App\Models\ReclamoGarantia;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Storage;

/**
 * Garantías de prueba para Grumar (Pedidos a la medida): dos trabajos viejos
 * ya entregados (uno con la garantía por vencer y otro con la garantía
 * vencida) y un reclamo en cada estado: recibido, en revisión (demorado, con
 * revisión agendada), resuelto y uno que no procede (fuera de garantía).
 * Va después de GrumarCotizacionesDemoSeeder. Se puede correr varias veces.
 *
 *   php artisan db:seed --class=GrumarGarantiasDemoSeeder
 */
class GrumarGarantiasDemoSeeder extends Seeder
{
    private const IMAGENES = 'database/seeders/imagenes/grumar';

    public function run(): void
    {
        $negocio = Negocio::where('nombre', 'Grumar')->first();
        $entregado = $negocio?->cotizaciones()->where('trabajo_estado', 'entregado')->orderBy('numero')->first();
        if (! $negocio || ! $entregado) {
            $this->command?->warn('Faltan Grumar o sus cotizaciones: corre primero GrumarCotizacionesDemoSeeder.');

            return;
        }
        foreach ($negocio->reclamosGarantia()->get() as $viejo) {
            foreach ($viejo->fotos ?? [] as $foto) {
                Storage::disk('public')->delete(substr($foto, strlen('/storage/')));
            }
        }
        $negocio->reclamosGarantia()->delete();
        $negocio->cotizaciones()->whereIn('titulo', ['Baranda para escalera interna', 'Reja para ventana de cocina'])->delete();

        $hoy = today();
        $oscar = $negocio->miembrosActivos()->where('name', 'Óscar')->value('users.id') ?? $negocio->user_id;
        $siguiente = (int) $negocio->cotizaciones()->max('numero');

        // Dos trabajos viejos: la baranda (garantía por vencer) y la reja (garantía vencida).
        $baranda = $this->trabajoViejo($negocio, ++$siguiente, 'Baranda para escalera interna', 'Patricia Iguarán', '3043332211', 1650000, $hoy->copy()->subMonths(11)->subDays(10));
        $reja = $this->trabajoViejo($negocio, ++$siguiente, 'Reja para ventana de cocina', 'Hernán Ballesteros', '3176665544', 420000, $hoy->copy()->subMonths(20));

        $reclamos = [
            [$entregado, 'recibido', 'La rueda del portón suena y se traba', 'Dice que desde hace dos días cuesta abrirlo; cree que es la rueda de abajo.', $hoy->copy()->subDay(), null, null, null, []],
            [$baranda, 'en_revision', 'Pintura saltada en el pasamanos', 'En la parte donde más se agarra se ve el metal.', $hoy->copy()->subDays(10), $hoy->copy()->addDay()->setTime(9, 0), $oscar, null, ['producto-baranda.jpg']],
            [$baranda, 'resuelto', 'Un tornillo del anclaje flojo', null, $hoy->copy()->subMonths(2), null, $oscar, 'Se cambió el chazo y se ajustaron los cuatro anclajes.', []],
            [$reja, 'no_procede', 'Óxido en la parte de abajo', 'Le cae agua del lavaplatos.', $hoy->copy()->subDays(6), null, null, 'Ya no estaba en garantía (se entregó hace 20 meses). Se le ofreció lijar y repintar por $ 80.000.', []],
        ];
        foreach ($reclamos as $i => [$trabajo, $estado, $problema, $detalle, $reportado, $revision, $atiende, $respuesta, $fotos]) {
            $r = new ReclamoGarantia(['problema' => $problema, 'detalle' => $detalle, 'reportado_el' => $reportado, 'revision_at' => $revision, 'atiende_id' => $atiende]);
            $r->forceFill([
                'negocio_id' => $negocio->id,
                'cotizacion_id' => $trabajo->id,
                'numero' => $i + 1,
                'creado_por' => $negocio->user_id,
                'estado' => $estado,
                'en_garantia' => $trabajo->enGarantia($reportado),
                'respuesta' => $respuesta,
                'cerrado_at' => $respuesta ? $reportado->copy()->addDays(3)->setTime(16, 0) : null,
                'fotos' => array_map(fn ($f) => $this->foto($f), $fotos),
                'created_at' => $reportado->copy()->setTime(10, 0),
                'updated_at' => $reportado->copy()->setTime(10, 0),
            ])->save();
        }

        $this->command?->info('Grumar: '.count($reclamos).' reclamos de garantía de prueba.');
    }

    private function trabajoViejo(Negocio $negocio, int $numero, string $titulo, string $cliente, string $tel, int $total, $entregado): Cotizacion
    {
        $c = new Cotizacion([
            'cliente_nombre' => $cliente, 'cliente_telefono' => $tel, 'titulo' => $titulo,
            'lineas' => [['descripcion' => $titulo, 'cantidad' => 1, 'precio' => $total]], 'garantia_meses' => 12,
        ]);
        $c->forceFill([
            'negocio_id' => $negocio->id, 'numero' => $numero, 'creada_por' => $negocio->user_id, 'fotos' => [], 'total' => $total,
            'estado' => 'aprobada', 'enviada_at' => $entregado->copy()->subDays(30), 'aprobada_at' => $entregado->copy()->subDays(28),
            'trabajo_estado' => 'entregado', 'prioridad' => 'normal',
            'empezado_at' => $entregado->copy()->subDays(25), 'listo_at' => $entregado->copy()->subDays(3), 'entregado_at' => $entregado,
            'garantia_hasta' => $entregado->copy()->startOfDay()->addMonthsNoOverflow(12),
            'created_at' => $entregado->copy()->subDays(32), 'updated_at' => $entregado,
        ])->save();

        return $c;
    }

    private function foto(string $archivo): string
    {
        $destino = 'garantias/grumar/'.$archivo;
        Storage::disk('public')->put($destino, file_get_contents(base_path(self::IMAGENES.'/'.$archivo)));

        return '/storage/'.$destino;
    }
}
