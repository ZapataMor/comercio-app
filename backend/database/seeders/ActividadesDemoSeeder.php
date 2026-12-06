<?php

namespace Database\Seeders;

use App\Models\Actividad;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Actividades de prueba en Maicao (trote, bicicleta, baile y una carrera),
 * organizadas por los usuarios demo, con algunas personas ya unidas. Se puede
 * correr varias veces sin duplicar; la carrera queda siempre en el futuro.
 */
class ActividadesDemoSeeder extends Seeder
{
    private const ACTIVIDADES = [
        [
            'tipo' => 'trote', 'titulo' => 'Trote al amanecer',
            'descripcion' => "Salimos a trotar suave por el parque y las calles del centro, unos 5 km.\nTodos los ritmos son bienvenidos: nadie se queda solo. Trae agua.",
            'dias' => [2, 4], 'hora' => '05:30', 'lugar' => 'Parque Simón Bolívar, frente a la iglesia', 'barrio' => 'Centro',
            'lat' => 11.3843, 'lng' => -72.2425, 'precio' => null, 'cupo' => null, 'unidos' => 6,
        ],
        [
            'tipo' => 'baile', 'titulo' => 'Bailoterapia en el parque',
            'descripcion' => 'Una hora de baile con música tropical y urbana para quemar calorías y pasarla bien. Ropa cómoda y tenis.',
            'dias' => [1, 2, 3, 4, 5], 'hora' => '18:30', 'lugar' => 'Cancha del barrio San José', 'barrio' => 'San José',
            'lat' => 11.3738, 'lng' => -72.2392, 'precio' => 3000, 'cupo' => 40, 'unidos' => 9,
        ],
        [
            'tipo' => 'bicicleta', 'titulo' => 'Rodada a Paraguachón',
            'descripcion' => "Rodada de 38 km ida y vuelta por la vía a Paraguachón, a ritmo de paseo.\nCasco obligatorio, luces y dos botellas de agua. Paramos a desayunar.",
            'dias' => [7], 'hora' => '06:00', 'lugar' => 'Plaza Majupay', 'barrio' => 'Majupay',
            'lat' => 11.3790, 'lng' => -72.2465, 'precio' => null, 'cupo' => 30, 'unidos' => 4,
        ],
        [
            'tipo' => 'carreras', 'titulo' => 'Media maratón Maicao 21K',
            'descripcion' => "Carrera atlética de 21 km, 10 km y 5 km recreativa.\nLa inscripción incluye camiseta, número, hidratación y medalla.",
            'semanas' => 6, 'hora' => '05:00', 'lugar' => 'Salida en el Estadio Hernán Gaviria', 'barrio' => null,
            'lat' => null, 'lng' => null, 'precio' => 40000, 'cupo' => 500, 'unidos' => 3,
        ],
        [
            'tipo' => 'trote', 'titulo' => 'Club de corredores principiantes',
            'descripcion' => 'Para quien está empezando: caminamos y trotamos por intervalos, sin presión. En pocas semanas corres 5 km seguidos.',
            'dias' => [6], 'hora' => '06:00', 'lugar' => 'Entrada del Estadio Hernán Gaviria', 'barrio' => null,
            'lat' => null, 'lng' => null, 'precio' => null, 'cupo' => null, 'unidos' => 2,
        ],
        [
            'tipo' => 'baile', 'titulo' => 'Rumba aeróbica',
            'descripcion' => 'Clase de rumba aeróbica con instructora certificada. Trae toalla e hidratación.',
            'dias' => [2, 4], 'hora' => '19:00', 'lugar' => 'Gimnasio Cuerpo Sano', 'barrio' => 'Los Olivos',
            'lat' => 11.3767, 'lng' => -72.2474, 'precio' => 5000, 'cupo' => 25, 'unidos' => 5,
        ],
    ];

    public function run(): void
    {
        // Las cuentas demo: por correo recién sembradas o, después de
        // vitrina:cuentas-de-prueba, por su celular (Cliente Ana y Comerciante Demo).
        $organizadores = User::whereIn('email', ['cliente@demo.co', 'comerciante@demo.co'])
            ->orWhereIn('telefono', ['3000000030', '3000000000'])
            ->orderBy('id')->get()->values();
        if ($organizadores->isEmpty()) {
            return;
        }
        $gente = User::whereNull('eliminado_at')->whereNull('suspendido_at')->orderBy('id')->pluck('id');

        foreach (self::ACTIVIDADES as $i => $datos) {
            $organiza = $organizadores[$i % $organizadores->count()];
            $actividad = Actividad::firstOrNew(['titulo' => $datos['titulo']]);
            $semanas = $datos['semanas'] ?? null;
            $actividad->fill(collect($datos)->except(['unidos', 'semanas', 'dias'])->all() + [
                'dias' => $datos['dias'] ?? null,
                // La carrera: un domingo dentro de unas semanas.
                'fecha' => $semanas ? now()->addWeeks($semanas)->next('Sunday')->toDateString() : null,
                'contacto_nombre' => $organiza->name,
                'contacto_telefono' => $organiza->telefono ?: '30098765'.str_pad((string) $i, 2, '0', STR_PAD_LEFT),
                'activa' => true,
            ]);
            $actividad->user()->associate($organiza);
            $actividad->save();

            $unidos = $gente->reject(fn ($id) => $id === $organiza->id)->slice($i, $datos['unidos'])->all();
            $actividad->participantes()->syncWithoutDetaching($unidos);
        }
    }
}
