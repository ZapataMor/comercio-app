<?php

namespace App\Models;

use App\Models\Concerns\Buscable;
use App\Support\Busqueda;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class TipoNegocio extends Model
{
    use Buscable;

    /**
     * Negocios donde se vende comida: el pedido nuevo les sale en un aviso
     * grande para aceptarlo ya; a las demás tiendas, en un mensaje que no
     * tapa la pantalla para que revisen si tienen los productos.
     */
    public const SLUGS_COMIDA = ['restaurante', 'comidas-rapidas', 'cafe', 'heladeria', 'panaderia', 'postres', 'bar'];

    protected $table = 'tipos_negocio';

    protected $fillable = [
        'nombre',
        'slug',
    ];

    public function negocios(): BelongsToMany
    {
        return $this->belongsToMany(Negocio::class, 'negocio_tipo_negocio');
    }

    /** Texto para la búsqueda tolerante a errores. */
    public function textoBusqueda(): string
    {
        return Busqueda::indexar($this->nombre);
    }
}
