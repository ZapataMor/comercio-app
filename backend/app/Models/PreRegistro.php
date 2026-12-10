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

    /** Cómo le llegan los productos al cliente (si vende productos). */
    public const ENTREGAS = [
        'domicilio' => 'Solo a domicilio',
        'local' => 'Solo para recoger en el local',
        'ambos' => 'A domicilio y para recoger en el local',
    ];

    /** Dónde hace el trabajo (si ofrece servicios). */
    public const ATENCIONES = [
        'local' => 'Solo en su local',
        'cliente' => 'Solo donde el cliente (a domicilio)',
        'ambos' => 'En su local o donde el cliente',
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

    /**
     * «comerciante» si dejó un negocio, «propietario» si solo dejó casas o
     * patios, «cliente» si solo dejó sus datos (los mismos grupos de la lista
     * del administrador).
     */
    public function rol(): string
    {
        return match (true) {
            $this->tiene_negocio => 'comerciante',
            $this->propiedades !== null => 'propietario',
            default => 'cliente',
        };
    }

    /** Su puesto entre los inscritos de su mismo grupo, por orden de llegada (1, 2, 3…). */
    public function numeroEnSuGrupo(): int
    {
        return self::query()
            ->where('id', '<=', $this->id)
            ->when($this->rol() === 'comerciante', fn ($q) => $q->where('tiene_negocio', true))
            ->when($this->rol() === 'propietario', fn ($q) => $q->where('tiene_negocio', false)->whereNotNull('propiedades'))
            ->when($this->rol() === 'cliente', fn ($q) => $q->where('tiene_negocio', false)->whereNull('propiedades'))
            ->count();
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

    /** «Productos: solo a domicilio · Servicios: en su local o donde el cliente». Los primeros registros solo guardaban Sí/No. */
    public function textoEntrega(): string
    {
        $n = $this->negocio;
        if (! $n) {
            return '';
        }
        if (! array_key_exists('entrega', $n) && ! array_key_exists('atencion', $n)) {
            return ($n['domicilios'] ?? false) ? 'Hace domicilios' : 'Solo para recoger en el local';
        }

        return collect([
            isset($n['entrega']) ? 'Productos: '.mb_strtolower(self::ENTREGAS[$n['entrega']] ?? $n['entrega']) : null,
            isset($n['atencion']) ? 'Servicios: '.mb_strtolower(self::ATENCIONES[$n['atencion']] ?? $n['atencion']) : null,
        ])->filter()->implode(' · ');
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
