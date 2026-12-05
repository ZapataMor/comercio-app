<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Un cliente bloqueó a un domiciliario. Para ese domiciliario el cliente deja
 * de existir: no ve los pedidos que le llevó, no le llega la oferta de sus
 * pedidos nuevos y no puede tomarlos. El pedido que lleve en este momento
 * sigue hasta entregarlo. El domiciliario nunca sabe quién lo bloqueó.
 */
class BloqueoDomiciliario extends Model
{
    protected $table = 'bloqueos_domiciliario';

    protected $fillable = ['user_id', 'domiciliario_id'];

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function domiciliario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'domiciliario_id');
    }

    /** Ids (subconsulta) de los clientes que bloquearon a este domiciliario. */
    public static function clientesQueBloquean(int $domiciliarioId): Builder
    {
        return static::query()->where('domiciliario_id', $domiciliarioId)->select('user_id');
    }

    /** Ids (subconsulta) de los domiciliarios que bloqueó este cliente. */
    public static function bloqueadosPor(int $clienteId): Builder
    {
        return static::query()->where('user_id', $clienteId)->select('domiciliario_id');
    }

    public static function existe(int $clienteId, int $domiciliarioId): bool
    {
        return static::where('user_id', $clienteId)->where('domiciliario_id', $domiciliarioId)->exists();
    }
}
