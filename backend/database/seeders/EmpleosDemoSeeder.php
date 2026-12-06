<?php

namespace Database\Seeders;

use App\Models\Empleo;
use App\Models\Negocio;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Vacantes de prueba en Maicao: unas a nombre de la panadería del comerciante
 * demo y otras de particulares, con algunas personas ya postuladas. Se puede
 * correr varias veces sin duplicar; todas quedan vigentes.
 */
class EmpleosDemoSeeder extends Seeder
{
    private const EMPLEOS = [
        [
            'area' => 'ventas', 'titulo' => 'Vendedor(a) de mostrador', 'jornada' => 'completo',
            'salario' => 1500000, 'periodo_pago' => 'mes', 'negocio' => true, 'barrio' => 'Centro', 'vacantes' => 2,
            'descripcion' => "Atender a los clientes en el mostrador, empacar los pedidos y mantener la vitrina organizada.\nHorario de 7:00 a. m. a 5:00 p. m., de lunes a sábado.",
            'requisitos' => "Buena actitud y trato amable.\nSaber manejar dinero y dar vueltas.\nNo se necesita experiencia: te enseñamos.",
            'lugar' => 'Calle 12 con carrera 10', 'horas' => 2, 'postulados' => 3,
        ],
        [
            'area' => 'domicilios', 'titulo' => 'Domiciliario con moto propia', 'jornada' => 'dias',
            'salario' => 60000, 'periodo_pago' => 'dia', 'empresa' => 'Comidas El Fogón', 'barrio' => 'San José', 'vacantes' => 3,
            'descripcion' => 'Llevar pedidos de comida en el barrio y alrededores, de 5:00 p. m. a 11:00 p. m. Se paga al terminar el turno, más propinas.',
            'requisitos' => "Moto propia con papeles al día.\nLicencia de conducción.\nCelular con datos.",
            'lugar' => null, 'horas' => 5, 'postulados' => 2,
        ],
        [
            'area' => 'cocina', 'titulo' => 'Auxiliar de cocina', 'jornada' => 'medio',
            'salario' => 800000, 'periodo_pago' => 'mes', 'empresa' => 'Restaurante Sabor Guajiro', 'barrio' => 'Los Olivos', 'vacantes' => 1,
            'descripcion' => 'Apoyar en la preparación de almuerzos: picar, lavar, servir y dejar la cocina limpia. De 10:00 a. m. a 3:00 p. m.',
            'requisitos' => 'Curso de manipulación de alimentos (o ganas de hacerlo).',
            'lugar' => null, 'horas' => 26, 'postulados' => 1,
        ],
        [
            'area' => 'ventas', 'titulo' => 'Cajero(a)', 'jornada' => 'completo',
            'salario' => 1600000, 'periodo_pago' => 'mes', 'empresa' => 'Supermercado Mi Barrio', 'barrio' => 'Centro', 'vacantes' => 1,
            'descripcion' => 'Manejo de caja registradora, datáfono y cuadre de caja al final del turno. Turnos rotativos de 8 horas.',
            'requisitos' => "Experiencia de 6 meses como cajero(a).\nBachiller.",
            'lugar' => null, 'horas' => 50, 'postulados' => 0,
        ],
        [
            'area' => 'oficios', 'titulo' => 'Ayudante de latonería y pintura', 'jornada' => 'dias',
            'salario' => 50000, 'periodo_pago' => 'dia', 'empresa' => 'Taller El Progreso', 'barrio' => 'Villa Inés', 'vacantes' => 1,
            'descripcion' => 'Lijar, masillar y preparar carros para pintura. Se trabaja por días según los carros que entren.',
            'requisitos' => null,
            'lugar' => 'Vía a Riohacha, diagonal a la bomba', 'horas' => 75, 'postulados' => 1,
        ],
        [
            'area' => 'cocina', 'titulo' => 'Mesero(a) fines de semana', 'jornada' => 'turnos',
            'salario' => 45000, 'periodo_pago' => 'turno', 'empresa' => 'Asadero La Brasa', 'barrio' => 'Majupay', 'vacantes' => 2,
            'descripcion' => 'Atender mesas viernes, sábado y domingo de 6:00 p. m. a 12:00 a. m. Las propinas son del mesero.',
            'requisitos' => 'Buena presentación y rapidez.',
            'lugar' => null, 'horas' => 98, 'postulados' => 0,
        ],
        [
            'area' => 'aseo', 'titulo' => 'Señora para oficios varios', 'jornada' => 'dias',
            'salario' => null, 'periodo_pago' => null, 'empresa' => 'Familia en el barrio Ziruma', 'barrio' => 'Ziruma', 'vacantes' => 1,
            'descripcion' => 'Aseo general de la casa y planchado dos días a la semana (martes y viernes). El pago se acuerda según la experiencia.',
            'requisitos' => 'Referencias de trabajos anteriores.',
            'lugar' => null, 'horas' => 130, 'postulados' => 0,
        ],
    ];

    public function run(): void
    {
        // La cuenta del comerciante demo (por correo o, después de
        // vitrina:cuentas-de-prueba, por su celular) y su panadería.
        $publica = User::where('email', 'comerciante@demo.co')->orWhere('telefono', '3000000000')->orderBy('id')->first()
            ?? User::where('email', 'cliente@demo.co')->orWhere('telefono', '3000000030')->orderBy('id')->first();
        if (! $publica) {
            return;
        }
        $negocio = Negocio::whereNull('archivado_at')->get()->first(fn (Negocio $n) => $n->administra($publica));
        $gente = User::whereNull('eliminado_at')->whereNull('suspendido_at')->whereKeyNot($publica->id)->orderBy('id')->get();

        foreach (self::EMPLEOS as $i => $datos) {
            $deNegocio = ($datos['negocio'] ?? false) && $negocio;
            $empleo = Empleo::firstOrNew(['titulo' => $datos['titulo']]);
            $empleo->fill(collect($datos)->except(['negocio', 'horas', 'postulados'])->all() + [
                'empresa' => $deNegocio ? $negocio->nombre : ($datos['empresa'] ?? 'Particular'),
                'contacto_nombre' => $publica->name,
                'contacto_telefono' => $publica->telefono ?: '30098766'.str_pad((string) $i, 2, '0', STR_PAD_LEFT),
                'activa' => true,
            ]);
            $empleo->user()->associate($publica);
            $empleo->negocio()->associate($deNegocio ? $negocio : null);
            $empleo->publicada_at = now()->subHours($datos['horas']);
            $empleo->save();

            foreach ($gente->slice($i, $datos['postulados']) as $persona) {
                if (! $empleo->postulaciones()->where('user_id', $persona->id)->exists()) {
                    $empleo->postulaciones()->forceCreate([
                        'user_id' => $persona->id,
                        'telefono' => $persona->telefono ?: '3001112233',
                        'mensaje' => 'Hola, me interesa el trabajo. Tengo disponibilidad inmediata.',
                    ]);
                }
            }
        }
    }
}
