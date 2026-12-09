<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

/**
 * Lo que una persona dejó en el formulario público de pre-registro (temporal,
 * para reunir probadores antes de publicar en Play Store). No es una cuenta:
 * el administrador la crea después. Las fotos (fachada del negocio y de cada
 * propiedad) se guardan en el disco privado y solo las ve el administrador.
 */
class PreRegistro extends Model
{
    protected $table = 'pre_registros';

    public const OFERTAS = [
        'productos' => 'Solo productos',
        'servicios' => 'Solo servicios',
        'ambos' => 'Productos y servicios',
    ];

    /** Topes del formulario. */
    public const MAX_PRODUCTOS = 5;

    public const MAX_SERVICIOS = 5;

    public const MAX_PROPIEDADES = 3;

    /** Carpeta de las fotos en el disco privado («local»). */
    public const CARPETA_FOTOS = 'pre-registros';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'lat' => 'float',
            'lng' => 'float',
            'tiene_negocio' => 'boolean',
            'negocio' => 'array',
            'productos' => 'array',
            'servicios' => 'array',
            'propiedades' => 'array',
            'terminos_aceptados_at' => 'datetime',
        ];
    }

    public function nombreCompleto(): string
    {
        return trim($this->nombre.' '.$this->apellidos);
    }

    /** ¿Ya hay una cuenta en la app con este celular? */
    public function tieneCuenta(): bool
    {
        return User::where('telefono', $this->telefono)->exists();
    }

    /** Rutas de todas sus fotos en el disco privado. */
    public function fotos(): array
    {
        return collect([$this->negocio['foto'] ?? null])
            ->concat(collect($this->propiedades ?? [])->pluck('foto'))
            ->filter()->values()->all();
    }

    protected static function booted(): void
    {
        // Al borrar un pre-registro se van sus fotos.
        static::deleted(fn (self $p) => Storage::disk('local')->delete($p->fotos()));
    }
}
