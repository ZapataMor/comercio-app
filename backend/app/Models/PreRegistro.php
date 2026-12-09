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

    public const TIPOS_PROPIEDAD = [
        'venta' => 'Casa en venta',
        'alquiler' => 'Casa en alquiler',
        'eventos' => 'Patio para eventos',
    ];

    public const DIAS = ['lun' => 'Lun', 'mar' => 'Mar', 'mie' => 'Mié', 'jue' => 'Jue', 'vie' => 'Vie', 'sab' => 'Sáb', 'dom' => 'Dom'];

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

    public static function pesos(int|float|null $valor): string
    {
        return '$'.number_format((int) $valor, 0, ',', '.');
    }

    public static function enlaceMapa(float|string $lat, float|string $lng): string
    {
        return 'https://www.openstreetmap.org/?mlat='.$lat.'&mlon='.$lng.'#map=18/'.$lat.'/'.$lng;
    }

    public function textoHorario(): string
    {
        $h = $this->negocio['horario'] ?? null;
        if (! $h) {
            return '';
        }
        if (! empty($h['siempre'])) {
            return '24 horas, todos los días';
        }
        $dias = collect($h['dias'] ?? [])->map(fn ($d) => self::DIAS[$d] ?? $d)->implode(', ');

        return trim($dias.' · '.($h['abre'] ?? '').' a '.($h['cierra'] ?? ''), ' ·');
    }

    public function textoProductos(): string
    {
        return collect($this->productos ?? [])->map(fn ($p) => $p['nombre'].' ('.self::pesos($p['precio']).')')->implode('; ');
    }

    public function textoServicios(): string
    {
        return collect($this->servicios ?? [])->map(fn ($s) => $s['nombre'].' ('.self::pesos($s['precio'])
            .($s['duracion_minutos'] ?? null ? ', '.$s['duracion_minutos'].' min' : '').')')->implode('; ');
    }

    /** «Casa en alquiler: Casa de 2 habitaciones, $900.000 al mes, Carrera 8 # 22-10 (San José)». */
    public function textoPropiedades(): string
    {
        return collect($this->propiedades ?? [])->map(fn ($p) => self::TIPOS_PROPIEDAD[$p['tipo']].': '.$p['titulo'].', '
            .self::precioPropiedad($p).', '.$p['direccion'].' ('.$p['barrio'].')')->implode('; ');
    }

    public static function precioPropiedad(array $p): string
    {
        return self::pesos($p['precio']).match ($p['tipo']) {
            'alquiler' => ' al mes', 'eventos' => ' por evento', default => '',
        }.(! empty($p['negociable']) ? ' (negociable)' : '');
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
