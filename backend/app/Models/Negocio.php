<?php

namespace App\Models;

use App\Models\Concerns\Buscable;
use App\Support\Busqueda;
use App\Support\Droguerias;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Negocio extends Model
{
    use Buscable;

    protected $table = 'negocios';

    /** Valores por defecto a nivel de modelo (coinciden con la migración). */
    protected $attributes = [
        'activo' => true,
        'tiempo_preparacion' => 20,
        'hace_domicilios' => true,
        'desde_casa' => false,
    ];

    protected $fillable = [
        'nombre',
        // Otros nombres con que lo buscan («barbería» para una peluquería).
        'nombres_alternos',
        'descripcion',
        'categoria',
        'direccion',
        // Barrio de Maicao (texto; ver Barrio::registrarSiEsNuevo).
        'barrio',
        'telefono',
        'activo',
        // Minutos que promete tardar en tener listo un pedido. La reputación
        // (reputacion, vetado_at...) NO es asignable: la maneja Support\Reputacion.
        'tiempo_preparacion',
        // Horario semanal (ver App\Support\HorarioNegocio).
        'horario',
        // Ubicación en el mapa (pin que fija el propietario).
        'lat',
        'lng',
        // ¿Lleva pedidos a domicilio? Si no, solo se le pide para recoger en la tienda.
        'hace_domicilios',
        // Sin local: trabaja bajo pedido desde su casa. No sale en ningún mapa y
        // su dirección solo la ve quien va a recoger o tiene cita (ver direccionPublica).
        'desde_casa',
    ];

    protected function casts(): array
    {
        return [
            'activo' => 'boolean',
            'hace_domicilios' => 'boolean',
            'desde_casa' => 'boolean',
            'tiempo_preparacion' => 'integer',
            // Minutos después de la entrada para avisar quién no ha llegado (null = apagado).
            'aviso_llegadas_min' => 'integer',
            'reputacion' => 'integer',
            'reputacion_pedidos' => 'integer',
            'resenas_total' => 'integer',
            'vetado_at' => 'datetime',
            'horario' => 'array',
            'nombres_alternos' => 'array',
            'activo_cambiado_at' => 'datetime',
            'cierre_original' => 'datetime',
            'cierre_ajustado' => 'datetime',
            'cierre_preguntado' => 'datetime',
            'archivado_at' => 'datetime',
            'desactivado_at' => 'datetime',
            'eliminado_at' => 'datetime',
            'rechazo_definitivo' => 'boolean',
            'lat' => 'float',
            'lng' => 'float',
            'gestion_activa' => 'boolean',
            'gestion_activada_at' => 'datetime',
            'aprobado_at' => 'datetime',
            'rechazado_at' => 'datetime',
        ];
    }

    /** ¿Tiene su pin puesto en el mapa? */
    public function tieneUbicacion(): bool
    {
        return $this->lat !== null && $this->lng !== null;
    }

    /**
     * La dirección para el catálogo. Quien trabaja desde su casa no la muestra:
     * solo el barrio, hasta que alguien vaya a recoger un pedido
     * (Pedido::clienteVeDondeRecoger y Pedido::domiciliarioVeDondeRecoger) o
     * tenga una cita confirmada (Cita::clienteVeLaCasa).
     */
    public function direccionPublica(): ?string
    {
        return $this->desde_casa ? null : $this->direccion;
    }

    /**
     * El punto para el catálogo, con la misma regla.
     *
     * @return array{lat: float|null, lng: float|null}
     */
    public function puntoPublico(): array
    {
        return $this->desde_casa ? ['lat' => null, 'lng' => null] : ['lat' => $this->lat, 'lng' => $this->lng];
    }

    /** Públicos y con un punto que cualquiera puede ver: los que salen en los mapas y al buscar en ellos. */
    public function scopeEnMapa(Builder $query): Builder
    {
        return $query->publicos()->whereNotNull('lat')->whereNotNull('lng')->where('desde_casa', false);
    }

    /** Roles posibles de un miembro dentro del negocio. */
    public const ROL_PROPIETARIO = 'propietario';

    public const ROL_TRABAJADOR = 'trabajador';

    /**
     * Al crear un negocio, su creador (user_id) queda automáticamente como
     * miembro 'propietario'. Cubre también seeders y código legado que crean
     * negocios con $user->negocio()->create(...).
     */
    protected static function booted(): void
    {
        // Aprobación del administrador: el negocio que crea un usuario desde la
        // app llega con aprobado_at = null puesto a propósito (NegocioController)
        // y queda en revisión. Los que crean seeders, comandos y pruebas sin
        // tocar el campo nacen aprobados.
        static::creating(function (Negocio $negocio) {
            if (! array_key_exists('aprobado_at', $negocio->getAttributes())) {
                $negocio->aprobado_at = now();
            }
        });

        static::created(function (Negocio $negocio) {
            $negocio->miembros()->syncWithoutDetaching([
                $negocio->user_id => ['rol' => self::ROL_PROPIETARIO, 'activo' => true],
            ]);
        });
    }

    /**
     * El dueño "original" del negocio (quien lo creó). Las autorizaciones se
     * hacen contra miembros(); esto queda para auditoría y compatibilidad.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** El administrador que lo eliminó (Tiendas eliminadas). */
    public function eliminadoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'eliminado_por');
    }

    /** Lo que confirma el administrador antes de restaurarlo. */
    public function preguntaRestaurar(): string
    {
        return '¿Restaurar «'.$this->nombre.'»? '.($this->aprobado_at === null
            ? 'Vuelve a «Por revisar» y su dueño la recupera.'
            : 'Vuelve a la app con su catálogo y su equipo.');
    }

    /** Miembros del negocio (propietarios y trabajadores) con su rol. */
    public function miembros(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'negocio_user')
            ->withPivot(['rol', 'activo', 'permisos_gestion', 'sede_id', 'cargo', 'horario', ...self::PERMISOS])
            ->withTimestamps();
    }

    /** Sedes del negocio (Vitrina Gestión). */
    public function sedes(): HasMany
    {
        return $this->hasMany(Sede::class);
    }

    /** Módulos opcionales de Vitrina Gestión (encendidos o apagados). */
    public function modulosGestion(): HasMany
    {
        return $this->hasMany(NegocioModulo::class);
    }

    /** Plantilla de Vitrina Gestión que se le aplicó. */
    public function plantillaGestion(): BelongsTo
    {
        return $this->belongsTo(PlantillaGestion::class, 'plantilla_gestion_id');
    }

    /** Solo miembros activos (los que reciben pedidos y administran). */
    public function miembrosActivos(): BelongsToMany
    {
        return $this->miembros()->wherePivot('activo', true);
    }

    /** ¿Este usuario es miembro ACTIVO del negocio (cualquier rol)? */
    public function esMiembroActivo(User $user): bool
    {
        return ! $this->archivado_at && $this->miembrosActivos()->whereKey($user->id)->exists();
    }

    /** ¿Este usuario es propietario activo del negocio? */
    public function esPropietario(User $user): bool
    {
        return ! $this->archivado_at && $this->miembrosActivos()
            ->wherePivot('rol', self::ROL_PROPIETARIO)
            ->whereKey($user->id)
            ->exists();
    }

    public const PERMISOS = ['modificar_inventario', 'gestionar_pedidos', 'cambiar_estado', 'administrador'];

    public function permisosPara(User $user): array
    {
        $miembro = ! $this->archivado_at ? $this->miembrosActivos()->whereKey($user->id)->first() : null;
        $admin = $miembro && ($miembro->pivot->rol === self::ROL_PROPIETARIO || $miembro->pivot->administrador);

        return collect(self::PERMISOS)->mapWithKeys(fn ($permiso) => [
            $permiso => (bool) ($miembro && ($admin || $miembro->pivot->$permiso)),
        ])->all();
    }

    /**
     * Los del equipo con un permiso (el dueño y los administradores lo tienen
     * todo). Para avisar solo a quien le toca: los pedidos a quien los atiende.
     *
     * @return Collection<int, User>
     */
    public function equipoConPermiso(string $permiso): Collection
    {
        if ($this->archivado_at) {
            return new Collection;
        }

        return $this->miembrosActivos()->get()
            ->filter(fn (User $m) => $m->pivot->rol === self::ROL_PROPIETARIO || $m->pivot->administrador || $m->pivot->$permiso)
            ->values();
    }

    public function puede(User $user, string $permiso): bool
    {
        return $this->permisosPara($user)[$permiso] ?? false;
    }

    public function administra(User $user): bool
    {
        return $this->puede($user, 'administrador');
    }

    /** Cotizaciones de «Pedidos a la medida». */
    public function cotizaciones(): HasMany
    {
        return $this->hasMany(Cotizacion::class);
    }

    /** Reclamos de garantía de los trabajos a la medida. */
    public function reclamosGarantia(): HasMany
    {
        return $this->hasMany(ReclamoGarantia::class);
    }

    /** Visitas para medir de «Pedidos a la medida». */
    public function visitasMedida(): HasMany
    {
        return $this->hasMany(VisitaMedida::class);
    }

    /** Materiales y herramientas del panel web. */
    public function articulosInventario(): HasMany
    {
        return $this->hasMany(InventarioArticulo::class);
    }

    /** Cada herramienta física del inventario, con su hoja de vida. */
    public function herramientas(): HasMany
    {
        return $this->hasMany(Herramienta::class);
    }

    /** Lo que se hace, por etapas (Inventario y producción). */
    public function producciones(): HasMany
    {
        return $this->hasMany(Produccion::class);
    }

    /** Modelos de lo que se hace, con sus materiales predeterminados. */
    public function modelosProduccion(): HasMany
    {
        return $this->hasMany(ModeloProduccion::class);
    }

    /** Tareas asignadas a sus trabajadores desde el panel web. */
    public function tareas(): HasMany
    {
        return $this->hasMany(TareaTrabajo::class);
    }

    /** Llegadas y salidas del personal (módulo «personal» de Vitrina Gestión). */
    public function llegadas(): HasMany
    {
        return $this->hasMany(Llegada::class);
    }

    /** Equipos del taller que muestran el código QR para marcar la llegada. */
    /** Niveles de cliente del negocio (Clientes preferenciales). */
    public function nivelesCliente(): HasMany
    {
        return $this->hasMany(NivelCliente::class)->orderByDesc('descuento')->orderBy('nombre');
    }

    /** Clientes con nivel en este negocio. */
    public function clientesNegocio(): HasMany
    {
        return $this->hasMany(ClienteNegocio::class);
    }

    public function pantallasSede(): HasMany
    {
        return $this->hasMany(PantallaSede::class);
    }

    /** Permisos, incapacidades y vacaciones del personal. */
    public function novedadesPersonal(): HasMany
    {
        return $this->hasMany(NovedadPersonal::class);
    }

    /** Invitaciones de trabajo enviadas por este negocio. */
    public function invitaciones(): HasMany
    {
        return $this->hasMany(InvitacionTrabajo::class);
    }

    /**
     * Los productos del catálogo de este negocio.
     */
    public function servicios(): HasMany
    {
        return $this->hasMany(Servicio::class);
    }

    public function productos(): HasMany
    {
        return $this->hasMany(Producto::class);
    }

    /**
     * Las categorías del catálogo de este negocio.
     */
    public function categorias(): HasMany
    {
        return $this->hasMany(Categoria::class);
    }

    /** Sus listas de sabores («Sabores de helado»). */
    public function listasSabores(): HasMany
    {
        return $this->hasMany(ListaSabores::class);
    }

    /**
     * Tipos del negocio para busqueda y filtros: panaderia, ferreteria, etc.
     */
    public function tiposNegocio(): BelongsToMany
    {
        return $this->belongsToMany(TipoNegocio::class, 'negocio_tipo_negocio');
    }

    /**
     * ¿Vende comida? Por sus tipos (Restaurante, Comidas rápidas…); si no
     * eligió ninguno, porque tiene platos de comida en su catálogo.
     */
    public function vendeComida(): bool
    {
        $slugs = $this->tiposNegocio()->pluck('slug');
        if ($slugs->isNotEmpty()) {
            return $slugs->intersect(TipoNegocio::SLUGS_COMIDA)->isNotEmpty();
        }

        return $this->productos()->whereHas('tipoProducto', fn ($q) => $q->where('slug', TipoProducto::SLUG_COMIDA))->exists();
    }

    /**
     * Lo que ve el público: aprobado por el administrador, sin veto, sin
     * archivar y sin desactivar (y sin droguerías mientras estén apagadas). `$tabla` sirve cuando la consulta une tablas.
     */
    public function scopePublicos(Builder $query, string $tabla = 'negocios'): Builder
    {
        return Droguerias::sinNegocios($query, $tabla)->whereNotNull($tabla.'.aprobado_at')
            ->whereNull($tabla.'.vetado_at')
            ->whereNull($tabla.'.archivado_at')
            ->whereNull($tabla.'.desactivado_at');
    }

    /** pendiente (en revisión), rechazado o aprobado. */
    public function estadoAprobacion(): string
    {
        return $this->aprobado_at !== null ? 'aprobado' : ($this->rechazado_at !== null ? 'rechazado' : 'pendiente');
    }

    /** ¿Vetado por baja reputación? No aparece ni recibe pedidos. */
    public function estaVetado(): bool
    {
        return $this->vetado_at !== null;
    }

    /** Pedidos recibidos por este negocio. */
    public function pedidos(): HasMany
    {
        return $this->hasMany(Pedido::class);
    }

    /** Dónde recibe transferencias (ver CuentaPago). */
    public function cuentasPago(): HasMany
    {
        return $this->hasMany(CuentaPago::class)->orderBy('orden')->orderBy('id');
    }

    /** ¿Ofrece pagar por transferencia? Solo si tiene alguna cuenta. */
    public function aceptaTransferencia(): bool
    {
        return $this->cuentasPago()->exists();
    }

    /** Texto para la búsqueda tolerante a errores. */
    public function textoBusqueda(): string
    {
        // Los otros nombres («barbería» para una peluquería) cuentan como el nombre.
        return Busqueda::indexar(implode(' ', [$this->nombre, ...($this->nombres_alternos ?? [])]), [$this->descripcion]);
    }
}
