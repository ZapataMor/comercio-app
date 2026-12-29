<?php

namespace App\Http\Resources;

use App\Support\Festivos;
use App\Support\HorarioNegocio;
use App\Support\Reputacion;
use App\Support\Resenas;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class NegocioResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $categorias = $this->tiposNegocio
            ->pluck('nombre')
            ->values()
            ->all();

        return [
            'id' => $this->id,
            'nombre' => $this->nombre,
            // Otros nombres con que lo buscan («barbería» para una peluquería).
            'nombres_alternos' => $this->nombres_alternos ?? [],
            'descripcion' => $this->descripcion,
            'categoria' => $categorias[0] ?? $this->categoria,
            'categorias' => $categorias,
            'direccion' => $this->direccion,
            'barrio' => $this->barrio,
            'telefono' => $this->telefono,
            'activo' => $this->activo,
            'desactivado' => $this->desactivado_at !== null,
            'estado_texto' => HorarioNegocio::estadoTexto($this->resource),
            // Ruta relativa servida por el symlink storage (ej "/storage/negocios/x.jpg")
            // o null. La app le antepone la API_URL para formar la URL completa.
            'imagen' => $this->imagen ? '/storage/'.$this->imagen : null,
            'tiempo_preparacion' => $this->tiempo_preparacion,
            // false = solo se le pide para recoger en la tienda.
            'hace_domicilios' => $this->hace_domicilios ?? true,
            // true = trabaja desde su casa: su dirección y su punto no son públicos.
            'desde_casa' => (bool) $this->desde_casa,
            // Horario semanal (lun..dom → {abre, cierra} | null) y el texto de hoy.
            'horario' => HorarioNegocio::normalizar($this->horario),
            'horario_hoy' => HorarioNegocio::textoHoy($this->horario, now()),
            // Hoy rige el horario de festivos (la app lo resalta).
            'festivo_hoy' => Festivos::esFestivo(now()),
            'reputacion' => Reputacion::resumen(Reputacion::NEGOCIO, $this->resource),
            'resenas' => Resenas::resumen($this->resource),
            // Pin en el mapa (null = aún no lo ha fijado).
            'lat' => $this->lat,
            'lng' => $this->lng,
        ];
    }
}
