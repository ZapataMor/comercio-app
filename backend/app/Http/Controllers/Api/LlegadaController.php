<?php

namespace App\Http\Controllers\Api;

use App\Gestion\Horario;
use App\Gestion\Llegadas;
use App\Http\Controllers\Controller;
use App\Models\Negocio;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * La tarjeta de llegada del trabajador en el Inicio de la app: ver cómo va su
 * día, marcar la llegada y la salida. Las reglas están en App\Gestion\Llegadas.
 */
class LlegadaController extends Controller
{
    public function hoy(Request $request, Negocio $negocio): JsonResponse
    {
        abort_unless(Llegadas::puedeMarcar($negocio, $request->user()), 403, 'Este negocio no lleva las llegadas en Vitrina.');

        return response()->json(['hoy' => Llegadas::hoyPara($negocio, $request->user())]);
    }

    public function llegada(Request $request, Negocio $negocio): JsonResponse
    {
        $llegada = Llegadas::marcarLlegada($negocio, $request->user());
        $tarde = $llegada->minutosTarde();

        return response()->json([
            'message' => $tarde ? 'Llegaste '.Llegadas::textoTarde($tarde).'. ¡Que te rinda el día!' : '¡Listo! Ya quedó tu llegada.',
            'hoy' => Llegadas::hoyPara($negocio, $request->user()),
        ]);
    }

    /** «Olvidé marcar la salida»: dice a qué hora salió un día anterior. */
    public function salidaOlvidada(Request $request, Negocio $negocio, int $llegada): JsonResponse
    {
        $hora = $request->validate(['hora' => ['required', 'string']], ['hora.required' => 'Elige a qué hora saliste.'])['hora'];
        $marcada = Llegadas::decirSalida($negocio, $request->user(), $llegada, $hora);

        return response()->json([
            'message' => 'Listo: saliste a las '.Horario::hora($marcada->salida_at->format('H:i')),
            'hoy' => Llegadas::hoyPara($negocio, $request->user()),
        ]);
    }

    public function salida(Request $request, Negocio $negocio): JsonResponse
    {
        Llegadas::marcarSalida($negocio, $request->user());

        return response()->json([
            'message' => 'Ya quedó tu salida. ¡Buen descanso!',
            'hoy' => Llegadas::hoyPara($negocio, $request->user()),
        ]);
    }
}
