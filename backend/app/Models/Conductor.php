<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;

/**
 * Quien lleva pasajeros en Transporte: su vehículo, sus fotos y si está «en
 * línea» (recibe solicitudes). Cualquier persona con cuenta y celular puede
 * pedirlo; sigue siendo cliente. Solo trabaja cuando el administrador lo
 * aprueba (ver Support\AprobacionConductores) y con sus documentos al día
 * (licencia, SOAT y técnico-mecánica). Su posición es la de users.ubicacion_*.
 */
class Conductor extends Model
{
    protected $table = 'conductores';

    /** «carga» es el camión (o la camioneta) de acarreos. */
    public const VEHICULOS = ['moto', 'motocarro', 'taxi', 'carro', 'carga'];

    public const NOMBRES = ['moto' => 'Moto', 'motocarro' => 'Motocarro', 'taxi' => 'Taxi', 'carro' => 'Carro', 'carga' => 'Camión'];

    /** Las fotos: la cara, el vehículo y los documentos. */
    public const FOTOS = ['persona', 'vehiculo', 'licencia', 'soat', 'tecnomecanica'];

    /** Documentos que vencen: foto_{clave} y {clave}_vence. */
    public const DOCUMENTOS = ['licencia' => 'Licencia de conducción', 'soat' => 'SOAT', 'tecnomecanica' => 'Revisión técnico-mecánica'];

    /** Desde cuántos días antes de vencer se le avisa. */
    public const DIAS_AVISO = 15;

    protected $fillable = ['vehiculo', 'marca', 'color', 'placa', 'en_linea'];

    protected $attributes = ['en_linea' => false];

    protected function casts(): array
    {
        return [
            'en_linea' => 'boolean', 'aprobado_at' => 'datetime', 'rechazado_at' => 'datetime', 'documentos_revisar_at' => 'datetime',
            'licencia_vence' => 'date', 'soat_vence' => 'date', 'tecnomecanica_vence' => 'date', 'tecnomecanica_nueva' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Con sus fotos y documentos, esperando al administrador. */
    public function scopePorRevisar(Builder $q): Builder
    {
        return $q->whereNull('conductores.aprobado_at')->whereNull('conductores.rechazado_at')->completos()
            ->whereHas('user', fn ($u) => $u->whereNull('eliminado_at'));
    }

    /** Ya aprobados que renovaron un documento: siguen trabajando y el administrador lo mira. */
    public function scopeDocumentosPorRevisar(Builder $q): Builder
    {
        return $q->whereNotNull('conductores.aprobado_at')->whereNotNull('conductores.documentos_revisar_at')
            ->whereHas('user', fn ($u) => $u->whereNull('eliminado_at'));
    }

    /** Subió todo lo que se pide (ver tieneFotos). */
    public function scopeCompletos(Builder $q): Builder
    {
        return $q->whereNotNull('foto_persona')->whereNotNull('foto_vehiculo')->whereNotNull('foto_licencia')->whereNotNull('foto_soat')
            ->where(fn ($t) => $t->whereNotNull('foto_tecnomecanica')->orWhere('tecnomecanica_nueva', true));
    }

    public function aprobado(): bool
    {
        return $this->aprobado_at !== null;
    }

    /** Las dos fotos y los documentos (la técnico-mecánica, salvo vehículo nuevo). */
    public function tieneFotos(): bool
    {
        return $this->foto_persona !== null && $this->foto_vehiculo !== null && $this->foto_licencia !== null
            && $this->foto_soat !== null && ($this->foto_tecnomecanica !== null || $this->tecnomecanica_nueva);
    }

    /**
     * Cada documento con su fecha y cómo está: falta | vigente | por_vencer
     * (vence en DIAS_AVISO días o menos) | vencido | no_aplica (técnico-mecánica
     * de un vehículo nuevo). Vale hasta el día que dice, incluido.
     *
     * @return array<string, array{nombre: string, vence: ?Carbon, estado: string, dias: ?int}>
     */
    public function documentos(): array
    {
        $lista = [];
        foreach (self::DOCUMENTOS as $clave => $nombre) {
            $vence = $this->{$clave.'_vence'};
            $dias = $vence ? (int) today()->diffInDays($vence, false) : null;
            $lista[$clave] = ['nombre' => $nombre, 'vence' => $vence, 'dias' => $dias, 'estado' => match (true) {
                $clave === 'tecnomecanica' && $this->tecnomecanica_nueva && ! $this->foto_tecnomecanica => 'no_aplica',
                ! $this->{'foto_'.$clave} || ! $vence => 'falta',
                $dias < 0 => 'vencido',
                $dias <= self::DIAS_AVISO => 'por_vencer',
                default => 'vigente',
            }];
        }

        return $lista;
    }

    /** El primer documento que le impide trabajar (vencido o sin subir), o null. */
    public function documentoPendiente(): ?array
    {
        return collect($this->documentos())->first(fn (array $d) => in_array($d['estado'], ['falta', 'vencido'], true));
    }

    /** Aprobado y con los documentos al día: puede ponerse en línea. */
    public function puedeTrabajar(): bool
    {
        return $this->aprobado() && $this->documentoPendiente() === null;
    }

    /** incompleto (le faltan fotos o documentos) | pendiente | rechazado | aprobado */
    public function estadoRevision(): string
    {
        return match (true) {
            $this->aprobado() => 'aprobado',
            $this->rechazado_at !== null => 'rechazado',
            ! $this->tieneFotos() => 'incompleto',
            default => 'pendiente',
        };
    }

    /**
     * Enlace temporal a una de sus fotos ('persona' o 'vehiculo'), o null. Son
     * datos personales: no hay una dirección pública. Vence al final del día
     * siguiente; dura fijo todo el día para que la app no la descargue en cada
     * refresco, y cambia (`v`) cuando el conductor sube otra.
     */
    public function urlFoto(string $tipo): ?string
    {
        $ruta = $this->{'foto_'.$tipo};

        return $ruta === null ? null : URL::temporarySignedRoute('conductores.foto', today()->addDays(2), [
            'conductor' => $this->id, 'tipo' => $tipo, 'v' => substr(md5($ruta), 0, 8),
        ], absolute: false);
    }

    /** «AKT 125 negra · ABC12D». */
    public function descripcion(): string
    {
        return trim($this->marca.' '.mb_strtolower($this->color)).' · '.$this->placa;
    }
}
