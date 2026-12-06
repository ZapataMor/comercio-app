<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * «Me postulo» a una vacante: quién, a qué celular quiere que le escriban y
 * un mensaje corto. Solo lo ve quien publicó la vacante.
 */
class EmpleoPostulacion extends Model
{
    protected $table = 'empleo_postulaciones';

    protected $fillable = ['telefono', 'mensaje'];

    public function empleo(): BelongsTo
    {
        return $this->belongsTo(Empleo::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
