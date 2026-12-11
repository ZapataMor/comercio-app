<?php

namespace App\Http\Controllers\Api;

use App\Gestion\Horario;
use App\Gestion\Llegadas;
use App\Gestion\PantallasSede;
use App\Http\Controllers\Controller;
use App\Models\Negocio;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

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

    /**
     * Marcar con el código de la pantalla de la sede: el QR escaneado o, si la
     * cámara no lo lee, el código corto escrito a mano. El negocio sale del
     * código (el trabajador puede estar en varios), y la marca queda en la sede
     * de esa pantalla. Un momento después, la pantalla lo saluda.
     */
    public function conCodigo(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'codigo' => ['required', 'string', 'max:80'],
            'accion' => ['required', Rule::in(['llegada', 'salida'])],
        ]);
        $escrito = ! str_starts_with(strtolower(trim($datos['codigo'])), 'vitrina-sede:');
        $pantalla = $escrito
            ? PantallasSede::leerEscrito($datos['codigo'], $request->user())
            : PantallasSede::leer($datos['codigo']);
        if (! $pantalla) {
            throw ValidationException::withMessages(['codigo' => $escrito
                ? 'Ese código no coincide o ya cambió. Escribe el que se ve ahora en la pantalla.'
                : 'Ese código ya cambió o no es de una pantalla de Vitrina. Vuelve a escanearlo.']);
        }
        $negocio = $pantalla->negocio;
        $user = $request->user();
        abort_unless(Llegadas::puedeMarcar($negocio, $user), 403, 'Esta pantalla es de '.$negocio->nombre.' y no eres trabajador de ese negocio.');

        $ahora = now();
        if ($datos['accion'] === 'llegada') {
            $llegada = Llegadas::marcarLlegada($negocio, $user, $ahora, $pantalla);
            $tarde = $llegada->minutosTarde();
            $mensaje = ($tarde ? 'Llegaste '.Llegadas::textoTarde($tarde).'. ¡Que te rinda el día!' : '¡Listo! Ya quedó tu llegada.').' 📍 '.$pantalla->sede->nombre;
        } else {
            Llegadas::marcarSalida($negocio, $user, $ahora, $pantalla);
            $mensaje = 'Ya quedó tu salida. ¡Buen descanso!';
        }
        PantallasSede::anotarMarca($pantalla, $user, $datos['accion'], $ahora);

        return response()->json([
            'message' => $mensaje,
            'negocio_id' => $negocio->id,
            'hoy' => Llegadas::hoyPara($negocio, $user),
        ]);
    }
}
