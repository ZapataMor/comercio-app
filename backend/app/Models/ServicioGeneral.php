<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/**
 * Servicio general de la ciudad (plomería, latonería, aires acondicionados…),
 * no el de una tienda. Se ve en la sección Servicios de la app: los
 * «destacados» en la cuadrícula «Servicios más pedidos» y todos en «Más
 * servicios». Es una sección: los negocios ponen en ella sus servicios y al
 * tocarla la app los lista. La palabra de `buscar` solo encuentra los que aún
 * no están en ninguna sección. Las maneja el administrador desde el panel web.
 */
class ServicioGeneral extends Model
{
    protected $table = 'servicios_generales';

    /** La cuadrícula tiene ocho casillas: siete servicios y «Más servicios». */
    public const MAX_DESTACADOS = 7;

    /** Grupos de «Más servicios», en el orden en que se muestran. */
    public const GRUPOS = [
        'hogar' => 'Hogar y reparaciones',
        'vehiculos' => 'Carros, motos y bicicletas',
        'tecnologia' => 'Electrodomésticos y tecnología',
        'belleza' => 'Belleza y cuidado personal',
        'otros' => 'Otros servicios',
    ];

    /**
     * Íconos que la app sabe dibujar (components/Icon.tsx). Uno que la app
     * no tenga se ve como herramientas.
     */
    public const ICONOS = [
        'aire' => 'Aire acondicionado',
        'rayo' => 'Rayo (electricidad)',
        'grifo' => 'Grifo (plomería)',
        'llave' => 'Llave (cerrajería)',
        'brocha' => 'Brocha (pintura)',
        'casa' => 'Casa (construcción)',
        'herramientas' => 'Herramientas',
        'escoba' => 'Escoba (limpieza)',
        'escudo' => 'Escudo (fumigación, seguridad)',
        'carro' => 'Carro',
        'moto' => 'Moto',
        'llanta' => 'Llanta',
        'gota' => 'Gota (lavadero)',
        'bicicleta' => 'Bicicleta',
        'lavadora' => 'Lavadora',
        'nevera' => 'Nevera',
        'celular' => 'Celular',
        'computador' => 'Computador',
        'televisor' => 'Televisor',
        'tijeras' => 'Tijeras (barbería, costura)',
        'estrella' => 'Estrella (belleza)',
        'camion' => 'Camión (mudanzas)',
        'fiesta' => 'Fiesta (eventos)',
        'hospital' => 'Salud',
        'maletin' => 'Maletín',
        'tienda' => 'Tienda',
    ];

    /**
     * Los de arranque, pensados para Maicao (mucho calor, muchas motos):
     * [nombre, ícono, grupo, palabra para buscar, orden en «más pedidos» o null].
     * Los de la cuadrícula llevan palabras cortas: en una casilla angosta una
     * palabra larga («acondicionados») se parte por la mitad.
     */
    public const INICIALES = [
        ['Técnico de aires', 'aire', 'hogar', 'aire', 1],
        ['Electricistas', 'rayo', 'hogar', 'electricista', 2],
        ['Plomería', 'grifo', 'hogar', 'plomería', 3],
        ['Mecánica de carros', 'carro', 'vehiculos', 'mecánica', 4],
        ['Taller de motos', 'moto', 'vehiculos', 'moto', 5],
        ['Neveras y lavadoras', 'nevera', 'tecnologia', 'refrigeración', 6],
        ['Barbería', 'tijeras', 'belleza', 'barbería', 7],
        ['Cerrajería', 'llave', 'hogar', 'cerrajería', null],
        ['Pintura de casas', 'brocha', 'hogar', 'pintura', null],
        ['Albañilería y construcción', 'casa', 'hogar', 'construcción', null],
        ['Soldadura y ornamentación', 'herramientas', 'hogar', 'soldadura', null],
        ['Carpintería', 'herramientas', 'hogar', 'carpintería', null],
        ['Limpieza de casas', 'escoba', 'hogar', 'limpieza', null],
        ['Fumigación', 'escudo', 'hogar', 'fumigación', null],
        ['Latonería y pintura', 'carro', 'vehiculos', 'latonería', null],
        ['Montallantas', 'llanta', 'vehiculos', 'montallantas', null],
        ['Lavadero de carros', 'gota', 'vehiculos', 'lavadero', null],
        ['Arreglo de bicicletas', 'bicicleta', 'vehiculos', 'bicicleta', null],
        ['Electrodomésticos', 'lavadora', 'tecnologia', 'electrodomésticos', null],
        ['Celulares', 'celular', 'tecnologia', 'celular', null],
        ['Computadores', 'computador', 'tecnologia', 'computador', null],
        ['Televisores', 'televisor', 'tecnologia', 'televisor', null],
        ['Peluquería y belleza', 'tijeras', 'belleza', 'peluquería', null],
        ['Manicure y pedicure', 'estrella', 'belleza', 'manicure', null],
        ['Mudanzas y acarreos', 'camion', 'otros', 'acarreo', null],
        ['Costura y arreglos de ropa', 'tijeras', 'otros', 'costura', null],
        ['Lavandería', 'lavadora', 'otros', 'lavandería', null],
        ['Eventos y decoración', 'fiesta', 'otros', 'eventos', null],
        ['Mandados', 'moto', 'otros', 'mandados', null],
    ];

    protected $fillable = ['nombre', 'icono', 'grupo', 'buscar', 'destacado', 'orden', 'activo'];

    protected $hidden = ['pivot'];

    protected $attributes = ['activo' => true, 'destacado' => false, 'orden' => 0];

    protected function casts(): array
    {
        return ['destacado' => 'boolean', 'activo' => 'boolean', 'orden' => 'integer'];
    }

    public function scopeVisibles(Builder $q): Builder
    {
        return $q->where('activo', true)->orderBy('orden')->orderBy('nombre');
    }

    /** Servicios que los negocios pusieron en esta sección. */
    public function servicios(): BelongsToMany
    {
        return $this->belongsToMany(Servicio::class, 'servicio_seccion');
    }

    /** Con qué se encuentran los servicios que no están en ninguna sección. */
    public function textoBusqueda(): string
    {
        return $this->buscar ?: $this->nombre;
    }

    /** Filas para insertar los de arranque (los usa la migración). */
    public static function filasIniciales(): array
    {
        $ahora = now();

        return array_map(fn (array $s, int $i) => [
            'nombre' => $s[0],
            'icono' => $s[1],
            'grupo' => $s[2],
            'buscar' => $s[3],
            'destacado' => $s[4] !== null,
            'orden' => $s[4] ?? 10 + $i,
            'activo' => true,
            'created_at' => $ahora,
            'updated_at' => $ahora,
        ], self::INICIALES, array_keys(self::INICIALES));
    }
}
