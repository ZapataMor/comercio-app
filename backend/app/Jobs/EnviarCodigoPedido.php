<?php

namespace App\Jobs;

use App\Models\Pedido;
use App\Models\User;
use App\Support\Telefono\CodigosTelefono;
use App\Support\Telefono\EnviadorWhatsApp;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;

/**
 * Envía por WhatsApp el código de un pedido a domicilio a quien debe dictarlo:
 *
 *  - Recogida: al domiciliario cuando toma el pedido (se lo dice al negocio).
 *  - Entrega: al cliente cuando el domiciliario lo recoge (se lo dice a él).
 *
 * Es una ayuda: el código siempre está en la app. Por eso va en la cola, no se
 * reintenta y, si Meta falla, solo queda en el log; el pedido sigue igual.
 */
class EnviarCodigoPedido implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(public int $pedidoId, public string $estado, public string $codigo) {}

    /** Lo deja en la cola si está encendido y hay un código que enviar. */
    public static function programar(Pedido $pedido): void
    {
        if (config('services.whatsapp.codigos_pedidos') && $pedido->codigo_confirmacion
            && in_array($pedido->estado, ['tomado', 'recogido'], true)) {
            rescue(fn () => self::dispatch($pedido->id, $pedido->estado, $pedido->codigo_confirmacion));
        }
    }

    public function handle(): void
    {
        $pedido = Pedido::with(['cliente', 'domiciliario'])->find($this->pedidoId);
        // Mientras esperaba en la cola pudo cancelarse o cambiar de domiciliario.
        if (! $pedido || $pedido->codigo_confirmacion !== $this->codigo) {
            return;
        }

        $telefono = $this->celular($this->estado === 'tomado' ? $pedido->domiciliario : $pedido->cliente);
        if ($telefono === null) {
            return;
        }

        if (config('services.whatsapp.driver') !== 'cloud') {
            Log::info("[WhatsApp de prueba] Código del pedido {$pedido->codigo} para {$telefono}: {$this->codigo}");

            return;
        }

        rescue(fn () => EnviadorWhatsApp::desdeConfig()->enviar($telefono, $this->codigo, config('services.whatsapp.plantilla_pedido')));
    }

    /** Solo a un celular verificado: a otro número podría llegarle a un desconocido. */
    private function celular(?User $user): ?string
    {
        $telefono = $user?->telefono_verificado_at ? CodigosTelefono::normalizar($user->telefono) : null;

        return $telefono === null || CodigosTelefono::sinWhatsApp($telefono) ? null : $telefono;
    }
}
