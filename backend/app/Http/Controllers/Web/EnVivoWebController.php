<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Support\EnVivo;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;

/**
 * Cambios en vivo para el panel web del negocio y el del administrador (panel-envivo.js).
 *
 * La app autoriza sus canales privados con su token en /api/broadcasting/auth;
 * la web no tiene token, así que usa su sesión (con NegocioWeb: código
 * aprobado, cuenta activa, negocio con panel). Es más estricto que el de la
 * app: solo se autoriza el canal del negocio que se está mirando, y la regla
 * de routes/channels.php (miembro activo) se sigue cumpliendo.
 *
 * El aviso solo dice qué cambió; lo que se ve se vuelve a pedir a las rutas
 * del panel, que aplican los permisos de cada quien.
 */
class EnVivoWebController extends Controller
{
    public function autorizar(Request $request)
    {
        $negocio = $request->attributes->get('negocio_web');
        abort_unless($negocio && $request->input('channel_name') === 'private-'.EnVivo::negocio($negocio->id), 403);

        return Broadcast::auth($request);
    }

    /**
     * Panel del administrador: solo el canal «admin» (la regla de
     * routes/channels.php vuelve a pedir el rol). Una cuenta suspendida no
     * escucha nada, igual que no puede entrar al panel (AdminWeb).
     */
    public function autorizarAdmin(Request $request)
    {
        abort_if($request->user()->suspendido_at !== null, 403);
        abort_unless($request->input('channel_name') === 'private-'.EnVivo::ADMIN, 403);

        return Broadcast::auth($request);
    }
}
