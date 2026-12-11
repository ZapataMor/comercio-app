<?php

namespace Database\Seeders;

use App\Models\Cotizacion;
use App\Models\Negocio;
use Illuminate\Database\Seeder;

/**
 * Cotizaciones de prueba para Grumar (Pedidos a la medida): una en cada estado
 * (borrador, enviada, vencida, aprobada, rechazada) y trabajos en curso en
 * cada paso (uno atrasado, uno urgente en producción, uno listo, uno
 * entregado), para ver las listas, los filtros y la hoja impresa en la web. Se puede correr varias veces:
 * borra las de Grumar y las vuelve a crear.
 *
 *   php artisan db:seed --class=GrumarCotizacionesDemoSeeder
 */
class GrumarCotizacionesDemoSeeder extends Seeder
{
    public function run(): void
    {
        $negocio = Negocio::where('nombre', 'Grumar')->first();
        if (! $negocio) {
            $this->command?->warn('No existe Grumar: corre primero GrumarDemoSeeder.');

            return;
        }
        // Lo que se mandó a producción por estas cotizaciones queda suelto (cotizacion_id se vacía).
        $negocio->cotizaciones()->delete();
        $autor = $negocio->user_id;
        $hoy = today();

        $cotizaciones = [
            [
                'estado' => 'borrador', 'creada' => $hoy->copy(),
                'cliente_nombre' => 'Carlos Pérez', 'cliente_telefono' => '3004567812',
                'titulo' => 'Portón corredizo para garaje',
                'descripcion' => "Portón en lámina calibre 18 con tubo de 1½\", pintura anticorrosiva y esmalte negro.\nRiel inferior y guía superior.",
                'medidas' => '3,20 m de ancho × 2,30 m de alto',
                'lineas' => [['Portón corredizo en lámina cal. 18', 1, 2800000], ['Riel, ruedas y guía', 1, 450000], ['Instalación', 1, 300000]],
                'entrega' => 25, 'valida' => 15,
                'notas' => '50 % de anticipo para empezar y el resto al entregar. Garantía de 12 meses en soldadura y pintura.',
            ],
            [
                'estado' => 'enviada', 'creada' => $hoy->copy()->subDays(3),
                'cliente_nombre' => 'Luz Marina Ortiz', 'cliente_telefono' => '3015550198',
                'titulo' => 'Escalera de caracol para terraza',
                'descripcion' => 'Escalera en espiral con columna central, peldaños en lámina antideslizante y pasamanos curvo.',
                'medidas' => 'Diámetro 1,40 m · altura de piso a piso 2,70 m',
                'lineas' => [['Escalera de caracol 13 peldaños', 1, 4800000], ['Pasamanos curvo', 1, 650000], ['Instalación con anclajes', 1, 400000]],
                'entrega' => 30, 'valida' => 12,
                'notas' => 'No incluye resanes de obra civil.',
            ],
            [
                'estado' => 'enviada', 'creada' => $hoy->copy()->subDays(5),
                'cliente_nombre' => 'Andrés Epiayú', 'cliente_telefono' => '3127778899',
                'titulo' => 'Rejas para 4 ventanas',
                'descripcion' => 'Rejas en varilla cuadrada de ½" con diseño recto, pintadas en blanco.',
                'medidas' => '2 de 1,20 × 1,00 m y 2 de 0,80 × 1,00 m',
                'lineas' => [['Reja 1,20 × 1,00 m', 2, 380000], ['Reja 0,80 × 1,00 m', 2, 290000], ['Instalación', 4, 40000]],
                'entrega' => 8, 'valida' => 10,
                'notas' => null,
            ],
            [
                // Vencida: se mandó hace tres semanas y el precio ya no vale.
                'estado' => 'enviada', 'creada' => $hoy->copy()->subDays(22),
                'cliente_nombre' => 'Yolanda Uriana', 'cliente_telefono' => '3201234567',
                'titulo' => 'Puerta principal en hierro forjado',
                'descripcion' => 'Puerta de dos hojas con vidrio y rejilla decorativa.',
                'medidas' => '1,60 m × 2,40 m',
                'lineas' => [['Puerta de dos hojas en hierro forjado', 1, 3900000], ['Vidrio templado 6 mm', 1, 520000]],
                'entrega' => 20, 'valida' => -7,
                'notas' => null,
            ],
            [
                'estado' => 'aprobada', 'creada' => $hoy->copy()->subDays(10),
                'cliente_nombre' => 'Jorge Mendoza', 'cliente_telefono' => '3109876543',
                'titulo' => 'Baranda para balcón',
                'descripcion' => 'Baranda en tubo redondo de 1½" con platina, esmalte gris.',
                'medidas' => '6,50 m lineales × 1,00 m de alto',
                'lineas' => [['Baranda por metro lineal', 6.5, 280000], ['Instalación', 1, 250000]],
                'entrega' => 6, 'valida' => 5,
                'notas' => 'Anticipo recibido el día de la aprobación.',
            ],
            [
                'estado' => 'rechazada', 'creada' => $hoy->copy()->subDays(14),
                'cliente_nombre' => 'Marta Pushaina', 'cliente_telefono' => null,
                'titulo' => 'Techo en policarbonato para patio',
                'descripcion' => 'Estructura en perfil de 2" con lámina de policarbonato alveolar de 8 mm.',
                'medidas' => '4 m × 5 m',
                'lineas' => [['Estructura metálica', 1, 2100000], ['Policarbonato alveolar 8 mm (m²)', 20, 85000], ['Instalación', 1, 450000]],
                'entrega' => 15, 'valida' => 1,
                'notas' => null,
                'motivo' => 'Le pareció caro; lo va a hacer más adelante.',
            ],
            // Trabajos en curso (aprobadas), cada uno en un paso distinto.
            [
                'estado' => 'aprobada', 'trabajo' => 'en_produccion', 'prioridad' => 'urgente', 'creada' => $hoy->copy()->subDays(12),
                'cliente_nombre' => 'Constructora Riohacha', 'cliente_telefono' => '3176543210',
                'titulo' => '12 rejas para apartamentos',
                'descripcion' => 'Rejas iguales para las ventanas del edificio, en varilla de ½" y anticorrosivo gris.',
                'medidas' => '1,20 m × 1,10 m cada una',
                'lineas' => [['Reja 1,20 × 1,10 m', 12, 360000], ['Instalación', 12, 35000]],
                'entrega' => 16, 'valida' => 10,
                'notas' => 'Cliente grande: entrega por pisos.',
            ],
            [
                'estado' => 'aprobada', 'trabajo' => 'por_empezar', 'prioridad' => 'alta', 'creada' => $hoy->copy()->subDays(4),
                'cliente_nombre' => 'Carlos Pérez', 'cliente_telefono' => '3004567812',
                'titulo' => 'Puerta de patio en lámina',
                'descripcion' => 'Puerta de una hoja con chapa de seguridad.',
                'medidas' => '0,90 m × 2,10 m',
                'lineas' => [['Puerta en lámina cal. 18', 1, 980000], ['Chapa de seguridad', 1, 120000]],
                'entrega' => 25, 'valida' => 10,
                'notas' => null,
            ],
            [
                'estado' => 'aprobada', 'trabajo' => 'listo', 'prioridad' => 'normal', 'creada' => $hoy->copy()->subDays(20),
                'cliente_nombre' => 'Luz Marina Ortiz', 'cliente_telefono' => '3015550198',
                'titulo' => 'Pasamanos para escalera interior',
                'descripcion' => 'Pasamanos en tubo de 1½" con soportes a la pared.',
                'medidas' => '4,20 m',
                'lineas' => [['Pasamanos por metro', 4.2, 150000], ['Instalación', 1, 120000]],
                'entrega' => 21, 'valida' => 10,
                'notas' => null,
            ],
            [
                'estado' => 'aprobada', 'trabajo' => 'entregado', 'prioridad' => 'normal', 'creada' => $hoy->copy()->subDays(35),
                'cliente_nombre' => 'Jorge Mendoza', 'cliente_telefono' => '3109876543',
                'titulo' => 'Portón batiente de dos hojas',
                'descripcion' => 'Portón en tubo y lámina con pintura electrostática negra.',
                'medidas' => '3,00 m × 2,00 m',
                'lineas' => [['Portón batiente dos hojas', 1, 2600000], ['Instalación', 1, 250000]],
                'entrega' => 25, 'valida' => 10,
                'notas' => null,
            ],
        ];

        foreach ($cotizaciones as $i => $d) {
            $lineas = array_map(fn ($l) => ['descripcion' => $l[0], 'cantidad' => $l[1], 'precio' => $l[2]], $d['lineas']);
            $c = new Cotizacion([
                'cliente_nombre' => $d['cliente_nombre'],
                'cliente_telefono' => $d['cliente_telefono'],
                'titulo' => $d['titulo'],
                'descripcion' => $d['descripcion'],
                'medidas' => $d['medidas'],
                'lineas' => $lineas,
                'entrega_estimada' => $d['creada']->copy()->addDays($d['entrega']),
                // Negativo: ya venció (contado desde hoy).
                'valida_hasta' => $d['valida'] > 0 ? $d['creada']->copy()->addDays($d['valida']) : $hoy->copy()->addDays($d['valida']),
                'notas' => $d['notas'],
            ]);
            $creada = $d['creada']->copy()->setTime(9 + $i, 15);
            $c->forceFill([
                'negocio_id' => $negocio->id,
                'numero' => $i + 1,
                'creada_por' => $autor,
                'fotos' => [],
                'total' => (int) array_sum(array_map(fn ($l) => round($l['cantidad'] * $l['precio']), $lineas)),
                'estado' => $d['estado'],
                'enviada_at' => $d['estado'] === 'borrador' ? null : $creada,
                'aprobada_at' => $d['estado'] === 'aprobada' ? $creada->copy()->addDays(2) : null,
                'rechazada_at' => $d['estado'] === 'rechazada' ? $creada->copy()->addDays(4) : null,
                'motivo_rechazo' => $d['motivo'] ?? null,
                // La aprobada sin paso dicho (la baranda) quedó por empezar y ya se pasó de su fecha.
                'trabajo_estado' => $d['estado'] === 'aprobada' ? ($d['trabajo'] ?? 'por_empezar') : null,
                'prioridad' => $d['prioridad'] ?? 'normal',
                'empezado_at' => in_array($d['trabajo'] ?? null, ['en_produccion', 'listo', 'entregado'], true) ? $creada->copy()->addDays(3) : null,
                'listo_at' => in_array($d['trabajo'] ?? null, ['listo', 'entregado'], true) ? $creada->copy()->addDays(15) : null,
                'entregado_at' => ($d['trabajo'] ?? null) === 'entregado' ? $creada->copy()->addDays(24) : null,
                // La garantía de siempre: 12 meses desde la entrega.
                'garantia_hasta' => ($d['trabajo'] ?? null) === 'entregado' ? $creada->copy()->addDays(24)->startOfDay()->addMonthsNoOverflow(12) : null,
                'created_at' => $creada,
                'updated_at' => $creada,
            ])->save();
        }

        $this->command?->info('Grumar: '.count($cotizaciones).' cotizaciones de prueba.');
    }
}
