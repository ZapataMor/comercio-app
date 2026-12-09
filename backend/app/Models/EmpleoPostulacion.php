<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\URL;

/**
 * «Me postulo» a una vacante: quién, a qué celular quiere que le escriban, un
 * mensaje corto y, si quiere, su hoja de vida. Solo lo ve quien publicó la
 * vacante (y la persona misma).
 */
class EmpleoPostulacion extends Model
{
    protected $table = 'empleo_postulaciones';

    protected $fillable = ['telefono', 'mensaje'];

    /** Carpeta del disco privado ('local') donde quedan las hojas de vida. */
    public const CARPETA_HOJAS = 'hojas-de-vida';

    public function empleo(): BelongsTo
    {
        return $this->belongsTo(Empleo::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * La hoja de vida para la app: nombre del archivo y enlace temporal, o
     * null si no adjuntó. Son datos personales: no hay una dirección pública.
     * El enlace dura fijo hasta el final del día siguiente y cambia (`v`) si
     * sube otra.
     */
    public function hojaVida(): ?array
    {
        if ($this->hoja_vida === null) {
            return null;
        }

        return [
            'nombre' => $this->hoja_vida_nombre ?: 'hoja-de-vida',
            'url' => URL::temporarySignedRoute('empleos.hoja_vida', today()->addDays(2), [
                'postulacion' => $this->id, 'v' => substr(md5($this->hoja_vida), 0, 8),
            ], absolute: false),
        ];
    }
}
