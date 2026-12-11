<?php

namespace App\Http\Controllers\Web;

use App\Gestion\AccesosWeb;
use App\Gestion\Gestion;
use App\Gestion\PantallasSede;
use App\Http\Controllers\Controller;
use App\Models\AccesoWeb;
use App\Models\Negocio;
use App\Models\PantallaSede;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cookie;

/**
 * Pantalla de la sede (App\Gestion\PantallasSede).
 *
 * Desde el panel (pestaña Llegadas de Trabajadores), el dueño o el
 * administrador: abre la pantalla en el equipo del taller, la quita y decide
 * si una sede pide el código para marcar.
 *
 * /pantalla es la página que queda abierta en ese equipo: solo el código QR,
 * la hora y el saludo de quien acaba de marcar. No da entrada al panel.
 */
class PantallaSedeController extends Controller
{
    /**
     * «Abrir la pantalla en este equipo»: el equipo queda como pantalla de la
     * sede y la sesión del panel se cierra aquí (la tablet del taller no debe
     * quedar con el panel abierto).
     */
    public function abrir(Request $request): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->exigirAdministra($request, $negocio);
        $datos = $request->validate([
            'sede_id' => ['required', 'integer'],
            'nombre' => ['nullable', 'string', 'max:60'],
        ]);
        $sede = $negocio->sedes()->where('activa', true)->find($datos['sede_id']);
        abort_unless($sede, 422, 'Esa sede no existe o está cerrada.');
        if ($negocio->pantallasSede()->activas()->count() >= PantallasSede::MAXIMO) {
            return back()->with('error', 'Ya tienes '.PantallasSede::MAXIMO.' pantallas. Quita una que no uses antes de abrir otra.');
        }

        [, $token] = PantallasSede::crear($negocio, $sede, $request->user(), trim((string) ($datos['nombre'] ?? '')) ?: null);

        if (($id = $request->session()->get('acceso_web_id')) && ($acceso = AccesoWeb::find($id))) {
            AccesosWeb::cerrar($acceso);
        }
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        // Cookie larga, solo para este sitio y sin JavaScript: el equipo sigue siendo pantalla aunque se reinicie.
        return redirect()->route('pantalla')->withCookie(Cookie::forever(PantallasSede::COOKIE, $token, null, null, null, true, false, 'lax'));
    }

    public function quitar(Request $request, int $pantalla): RedirectResponse
    {
        $negocio = $this->negocio($request);
        $this->exigirAdministra($request, $negocio);
        $modelo = $negocio->pantallasSede()->activas()->findOrFail($pantalla);
        $modelo->forceFill(['quitada_at' => now()])->save();
        $mensaje = 'Listo: «'.$modelo->nombre.'» ya no muestra el código.'
            .($negocio->pantallasSede()->activas()->exists() ? '' : ' Sin pantallas, todos marcan con el botón de la app.');

        return redirect()->route('negocio.equipo', ['pestana' => 'llegadas'])->with('ok', $mensaje);
    }

    /** Si en esa sede la llegada se marca solo con el código. */
    public function pedirCodigo(Request $request, int $sede): RedirectResponse|JsonResponse
    {
        $negocio = $this->negocio($request);
        $this->exigirAdministra($request, $negocio);
        $modelo = $negocio->sedes()->where('activa', true)->findOrFail($sede);
        $pedir = $request->validate(['pedir' => ['required', 'boolean']])['pedir'];
        $pedir = filter_var($pedir, FILTER_VALIDATE_BOOLEAN);
        $modelo->forceFill(['llegada_con_qr' => $pedir])->save();
        $mensaje = $pedir
            ? 'Listo: en '.$modelo->nombre.' la llegada y la salida se marcan escaneando el código de la pantalla.'
            : 'Listo: en '.$modelo->nombre.' se puede marcar con el botón de la app.';

        if ($request->expectsJson()) {
            return response()->json(['message' => $mensaje, 'pedir' => $pedir]);
        }

        return redirect()->route('negocio.equipo', ['pestana' => 'llegadas'])->with('ok', $mensaje);
    }

    /** La página que queda abierta en el equipo del taller. */
    public function ver(Request $request): Response
    {
        $pantalla = PantallasSede::delToken($request->cookie(PantallasSede::COOKIE));
        if ($pantalla) {
            PantallasSede::vista($pantalla);
        }

        return response()->view('publico.pantalla-sede', [
            'pantalla' => $pantalla,
            'estado' => $pantalla ? $this->estadoDe($pantalla) : null,
        ], $pantalla ? 200 : 410)
            ->header('X-Robots-Tag', 'noindex')
            ->header('Referrer-Policy', 'no-referrer')
            ->header('Cache-Control', 'no-store');
    }

    /** Lo que la página pregunta cada pocos segundos: el código de ahora y quién acaba de marcar. */
    public function estado(Request $request): JsonResponse
    {
        $pantalla = PantallasSede::delToken($request->cookie(PantallasSede::COOKIE));
        abort_unless($pantalla, 410, 'Esta pantalla ya no está activa.');
        PantallasSede::vista($pantalla);

        return response()->json($this->estadoDe($pantalla))->header('Cache-Control', 'no-store');
    }

    /** @return array{qr: string, escrito: string, segundos: int, ventana: int, marcas: array<int, array<string, string>>} */
    private function estadoDe(PantallaSede $p): array
    {
        $escrito = PantallasSede::codigoEscrito($p);

        return [
            'qr' => PantallasSede::contenidoQr($p),
            // «K7P 2M4»: en dos grupos se lee y se escribe mejor.
            'escrito' => substr($escrito, 0, 3).' '.substr($escrito, 3),
            'segundos' => PantallasSede::segundosRestantes(),
            'ventana' => PantallasSede::VENTANA,
            'marcas' => PantallasSede::marcasRecientes($p),
        ];
    }

    private function exigirAdministra(Request $request, Negocio $negocio): void
    {
        abort_unless(Gestion::tieneModulo($negocio, 'personal') && $negocio->administra($request->user()), 403, 'Solo el dueño o el administrador del negocio maneja las pantallas de la sede.');
    }

    private function negocio(Request $request): Negocio
    {
        return $request->attributes->get('negocio_web');
    }
}
