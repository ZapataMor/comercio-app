<?php

namespace App\Models;

use App\Models\Concerns\Buscable;
use App\Support\Busqueda;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Servicio extends Model
{
    use Buscable;

    protected $fillable = ['nombre', 'descripcion', 'disponible', 'duracion_minutos', 'entrega_minutos', 'precio', 'permite_citas', 'personalizacion'];

    protected $attributes = ['disponible' => true, 'duracion_minutos' => 30, 'permite_citas' => true];

    protected function casts(): array
    {
        return ['disponible' => 'boolean', 'permite_citas' => 'boolean', 'duracion_minutos' => 'integer', 'entrega_minutos' => 'integer', 'precio' => 'integer', 'galeria' => 'array', 'personalizacion' => 'array'];
    }

    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    /** Secciones de la ciudad («Técnico de aires», «Electricistas»…) donde el negocio lo puso. */
    public function secciones(): BelongsToMany
    {
        return $this->belongsToMany(ServicioGeneral::class, 'servicio_seccion')->orderBy('servicios_generales.nombre');
    }

    /** Texto para la búsqueda tolerante a errores. */
    public function textoBusqueda(): string
    {
        return Busqueda::indexar($this->nombre, [$this->descripcion]);
    }
}
