<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

#[Fillable(['name', 'apellidos', 'username', 'email', 'password', 'direccion', 'barrio', 'telefono'])]
// La ubicación del domiciliario solo sale por UbicacionDomiciliario::de(), a quien le toca verla.
#[Hidden(['password', 'pin', 'remember_token', 'ubicacion_lat', 'ubicacion_lng', 'ubicacion_at'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'telefono_verificado_at' => 'datetime',
            'password' => 'hashed',
            // Clave de 4 números (App\Support\ClavePin).
            'pin' => 'hashed',
            'pin_fallidos' => 'integer',
            'pin_bloqueado_at' => 'datetime',
            'terminos_aceptados_at' => 'datetime',
            'suspendido_at' => 'datetime',
            'en_turno' => 'boolean',
            'eliminado_at' => 'datetime',
            'reputacion_domiciliario' => 'integer',
            'reputacion_domiciliario_pedidos' => 'integer',
            'domiciliario_vetado_at' => 'datetime',
            'ubicacion_at' => 'datetime',
        ];
    }

    /**
     * Al crear un usuario se le asigna su código público único (ej. "U34F4D"):
     * lo comparte para que un negocio lo invite como trabajador. NUNCA se usa
     * para autenticación, solo para invitaciones.
     */
    protected static function booted(): void
    {
        static::creating(function (User $user) {
            if (blank($user->codigo_publico)) {
                $user->codigo_publico = self::generarCodigoPublico();
            }
        });
    }

    /**
     * Nombre(s) + apellidos, para mostrar a otras personas (pedidos, equipo,
     * invitaciones, admin). `name` guarda solo el/los nombre(s).
     */
    protected function nombreCompleto(): Attribute
    {
        return Attribute::get(fn () => trim($this->name.' '.($this->apellidos ?? '')));
    }

    /** Código de 6 caracteres sin ambiguos (sin 0/O ni 1/I/L), único. */
    public static function generarCodigoPublico(): string
    {
        $alfabeto = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
        do {
            $codigo = 'U';
            for ($i = 0; $i < 5; $i++) {
                $codigo .= $alfabeto[random_int(0, strlen($alfabeto) - 1)];
            }
        } while (self::where('codigo_publico', $codigo)->exists());

        return $codigo;
    }

    /**
     * El negocio del que este usuario es dueño "original" (negocios.user_id).
     * Solo para seeders y tests (crear un negocio con su creador); la
     * autorización siempre va por negocios() (membresías).
     */
    public function negocio(): HasOne
    {
        return $this->hasOne(Negocio::class);
    }

    /**
     * Negocios donde el usuario es miembro (propietario o trabajador).
     * El rol vive en la tabla pivote: una persona puede ser propietaria de un
     * negocio y trabajadora de otro a la vez.
     */
    public function negocios(): BelongsToMany
    {
        return $this->belongsToMany(Negocio::class, 'negocio_user')
            ->withPivot(['rol', 'activo', ...Negocio::PERMISOS])
            ->withTimestamps();
    }

    /** Solo las membresías activas (no suspendidas). */
    public function negociosActivos(): BelongsToMany
    {
        return $this->negocios()->wherePivot('activo', true)->whereNull('negocios.archivado_at');
    }

    /** Invitaciones de trabajo que ha recibido este usuario. */
    public function invitacionesTrabajo(): HasMany
    {
        return $this->hasMany(InvitacionTrabajo::class);
    }

    /** Reseñas públicas que ha escrito de tiendas y productos. */
    public function resenas(): HasMany
    {
        return $this->hasMany(Resena::class);
    }

    /** Pedidos que ha hecho como cliente. */
    public function pedidos(): HasMany
    {
        return $this->hasMany(Pedido::class, 'user_id');
    }

    /** Casas en venta o alquiler y patios para eventos que ha publicado. */
    public function propiedades(): HasMany
    {
        return $this->hasMany(Propiedad::class);
    }

    /** Su vehículo, si lleva pasajeros en Transporte. */
    public function conductor(): HasOne
    {
        return $this->hasOne(Conductor::class);
    }

    /** Lo que envió para ser domiciliario (placa, vehículo, cara y cédula). */
    public function registroDomiciliario(): HasOne
    {
        return $this->hasOne(RegistroDomiciliario::class);
    }

    /** Actividades que organiza (trote, bicicleta, baile…). */
    public function actividades(): HasMany
    {
        return $this->hasMany(Actividad::class);
    }

    /** Vacantes de trabajo que publica (a su nombre o de un negocio que administra). */
    public function empleos(): HasMany
    {
        return $this->hasMany(Empleo::class);
    }

    /** Ubicaciones guardadas por el cliente para sus pedidos. */
    public function clienteDirecciones(): HasMany
    {
        return $this->hasMany(ClienteDireccion::class);
    }

    /**
     * Tipos de cuenta y su nombre para mostrar. Toda cuenta nueva es Cliente
     * (rol 'usuario'); el Domiciliario es un cliente que además reparte, así
     * que lleva los dos roles. Ser comerciante no es un tipo: lo da tener un
     * negocio (membresía).
     */
    public const TIPOS = [
        'administrador' => 'Administrador',
        'usuario' => 'Cliente',
        'domiciliario' => 'Domiciliario',
    ];

    /** Roles que lleva cada tipo de cuenta. */
    public static function rolesDelTipo(string $tipo): array
    {
        return $tipo === 'domiciliario' ? ['usuario', 'domiciliario'] : [$tipo];
    }

    /** Tipo principal de la cuenta: administrador > domiciliario > cliente. */
    public function tipoCuenta(): ?string
    {
        foreach (['administrador', 'domiciliario', 'usuario'] as $tipo) {
            if ($this->hasRole($tipo)) {
                return $tipo;
            }
        }

        return null;
    }

    /** Usuarios de un tipo: los clientes son los que no reparten. */
    public function scopeDeTipo(Builder $query, string $tipo): Builder
    {
        return $tipo === 'usuario'
            ? $query->role('usuario')->withoutRole('domiciliario')
            : $query->role($tipo);
    }

    /** Sin las cuentas de prueba, que terminan en « - prueba» (en los apellidos o, si no tiene, en el nombre). */
    public function scopeReales(Builder $query): Builder
    {
        return $query->where('name', 'not like', '%- prueba')
            ->where(fn ($q) => $q->whereNull('apellidos')->orWhere('apellidos', 'not like', '%- prueba'));
    }

    /** ¿Vetado como domiciliario por baja reputación? No puede tomar pedidos. */
    public function domiciliarioVetado(): bool
    {
        return $this->domiciliario_vetado_at !== null;
    }

    /** Pedidos que lleva como domiciliario. */
    public function entregas(): HasMany
    {
        return $this->hasMany(Pedido::class, 'domiciliario_id');
    }

    /** Dispositivos (tokens FCM) donde el usuario recibe notificaciones push. */
    public function deviceTokens(): HasMany
    {
        return $this->hasMany(DeviceToken::class);
    }

    /** Teléfonos donde entra solo con su clave (ver App\Support\ClavePin). */
    public function dispositivosConfianza(): HasMany
    {
        return $this->hasMany(DispositivoConfianza::class);
    }

    /**
     * Canal FCM: a qué token(s) enviar las notificaciones push de este usuario.
     * La librería laravel-notification-channels/fcm llama aquí.
     * Devolver un array envía a todos sus dispositivos (multicast).
     */
    public function routeNotificationForFcm(): array
    {
        return $this->deviceTokens()->pluck('token')->all();
    }
}
