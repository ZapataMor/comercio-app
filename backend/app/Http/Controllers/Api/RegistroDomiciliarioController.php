<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\AuthController;
use App\Http\Controllers\Controller;
use App\Models\RegistroDomiciliario;
use App\Models\User;
use App\Support\AprobacionDomiciliarios;
use App\Support\FotoOptimizada;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

/**
 * Un cliente pide ser domiciliario: manda la placa (escrita y en foto), tres
 * fotos de su vehículo, la de su cara y su cédula por los dos lados. Sigue
 * siendo solo cliente hasta que el administrador lo aprueba en la web.
 */
class RegistroDomiciliarioController extends Controller
{
    /** Mi registro (null si no lo he enviado) y mi cuenta, por si ya me aprobaron. */
    public function show(Request $request): JsonResponse
    {
        return response()->json($this->estado($request->user()));
    }

    /** Enviar mis datos, o corregirlos: las fotos que ya están no hay que subirlas otra vez. */
    public function guardar(Request $request): JsonResponse
    {
        $yo = $request->user();
        abort_unless($yo->hasRole('usuario'), 403, 'Solo una cuenta de cliente puede hacerse domiciliaria.');
        abort_if($yo->suspendido_at !== null, 403, 'Tu cuenta está suspendida.');
        abort_if($yo->hasRole('domiciliario'), 409, 'Ya eres domiciliario.');
        abort_if(blank($yo->telefono), 422, 'Agrega tu teléfono en Mi información: el cliente y el negocio lo usan para llamarte.');
        abort_if(blank($yo->name) || blank($yo->apellidos), 422, 'Completa tu nombre y tus apellidos en Mi información: deben ser los de tu cédula.');

        if (is_string($request->input('placa'))) {
            $request->merge(['placa' => strtoupper(preg_replace('/[\s-]+/', '', $request->input('placa')))]);
        }
        $tiene = $yo->registroDomiciliario()->exists();
        // Placas de Colombia: moto ABC12D, carro ABC123, motocarro 123ABC.
        $reglas = ['placa' => ['required', 'string', 'regex:/\A([A-Z]{3}[0-9]{2}[0-9A-Z]|[0-9]{3}[A-Z]{3})\z/']];
        $mensajes = [
            'placa.required' => 'Escribe la placa de tu vehículo.',
            'placa.regex' => 'Revisa la placa (ej.: moto ABC12D, carro ABC123, motocarro 123ABC).',
        ];
        foreach (RegistroDomiciliario::FOTOS as $foto => $nombre) {
            $reglas['foto_'.$foto] = [$tiene ? 'sometimes' : 'required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'];
            $mensajes["foto_{$foto}.required"] = "Falta la foto: {$nombre}.";
            $mensajes["foto_{$foto}.max"] = "La foto «{$nombre}» puede pesar hasta 10 MB.";
            $mensajes["foto_{$foto}.*"] = "No pudimos leer la foto «{$nombre}». Prueba con otra.";
        }
        $datos = $request->validate($reglas, $mensajes);

        $nuevas = [];
        try {
            foreach (array_keys(RegistroDomiciliario::FOTOS) as $foto) {
                if ($request->hasFile('foto_'.$foto)) {
                    $ruta = FotoOptimizada::guardarEn($request->file('foto_'.$foto), 'domiciliarios', 'local');
                    abort_if($ruta === '', 500, 'No se pudo guardar la foto. Intenta de nuevo.');
                    $nuevas['foto_'.$foto] = $ruta;
                }
            }
            [$registro, $viejas, $avisar] = DB::transaction(function () use ($yo, $datos, $nuevas) {
                $yo = User::lockForUpdate()->findOrFail($yo->id);
                // Lo aprobaron mientras enviaba una corrección.
                abort_if($yo->hasRole('domiciliario'), 409, 'Ya eres domiciliario.');
                $registro = $yo->registroDomiciliario()->lockForUpdate()->first() ?? $yo->registroDomiciliario()->make();
                abort_if(! $registro->exists && count($nuevas) < count(RegistroDomiciliario::FOTOS), 422, 'Faltan fotos. Ponlas todas y vuelve a enviar.');
                $viejas = array_values(array_filter(array_map(fn (string $campo) => $registro->{$campo}, array_keys($nuevas))));
                $registro->forceFill(['placa' => $datos['placa']] + $nuevas);
                // Mientras espera puede cambiar algo; al administrador se le avisa una sola vez.
                $avisar = ! $registro->exists || $registro->estado() !== 'pendiente';
                $registro->forceFill(['aprobado_at' => null, 'aprobado_por' => null, 'rechazado_at' => null, 'rechazo_motivo' => null])->save();

                return [$registro->setRelation('user', $yo), $viejas, $avisar];
            });
        } catch (Throwable $e) {
            Storage::disk('local')->delete(array_values($nuevas));
            throw $e;
        }
        Storage::disk('local')->delete($viejas);
        if ($avisar) {
            AprobacionDomiciliarios::avisarAdministradores($registro);
        }

        return response()->json($this->estado($yo->fresh()) + ['message' => 'Recibimos tus datos. Te avisamos cuando te aprobemos.']);
    }

    /**
     * Una foto del registro. Sin sesión pero con enlace firmado y temporal:
     * solo lo tienen la persona y el administrador.
     */
    public function foto(RegistroDomiciliario $registro, string $tipo): StreamedResponse
    {
        $ruta = $registro->{'foto_'.$tipo};
        abort_unless(Storage::disk('local')->exists($ruta), 404);

        return Storage::disk('local')->response($ruta, null, ['Cache-Control' => 'private, max-age=86400', 'X-Content-Type-Options' => 'nosniff']);
    }

    private function estado(User $yo): array
    {
        $registro = $yo->registroDomiciliario()->first();

        return [
            'registro' => $registro ? [
                'placa' => $registro->placa,
                'estado' => $registro->estado(),
                'motivo' => $registro->rechazo_motivo,
                'fotos' => collect(RegistroDomiciliario::FOTOS)->map(fn ($n, string $foto) => $registro->urlFoto($foto))->all(),
            ] : null,
            'user' => AuthController::userPayload($yo),
        ];
    }
}
