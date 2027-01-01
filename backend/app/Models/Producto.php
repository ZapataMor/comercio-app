<?php

namespace App\Models;

use App\Models\Concerns\Buscable;
use App\Support\Busqueda;
use App\Support\Droguerias;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Validation\ValidationException;

class Producto extends Model
{
    use Buscable, SoftDeletes;

    protected $table = 'productos';

    /** Los sabores viajan con el producto; no cuesta consulta si ninguno los usa. */
    protected $with = ['listaSabores'];

    protected static function booted(): void
    {
        static::saving(function (Producto $producto) {
            if ((float) $producto->precio <= 0) {
                throw ValidationException::withMessages([
                    'precio' => 'El precio del producto debe ser mayor que 0 pesos.',
                ]);
            }
            // Lo que no pasa por el formulario (producción de Gestión) también tiene tope.
            if ((float) $producto->precio > self::PRECIO_MAX) {
                throw ValidationException::withMessages([
                    'precio' => 'El precio no puede pasar de $'.number_format(self::PRECIO_MAX, 0, ',', '.').'.',
                ]);
            }
            // Los productos que no pasan por el formulario (datos de prueba,
            // producción de Gestión) toman un tiempo razonable.
            $producto->minutos_preparacion ??= self::minutosSugeridos($producto);
        });
    }

    /** Precio más alto que guarda la columna decimal(10,2), en pesos. */
    public const PRECIO_MAX = 99999999;

    /** Límites del tiempo de preparación o empaque de un producto, en minutos. */
    public const MINUTOS_MIN = 1;

    public const MINUTOS_MAX = 240;

    /**
     * Tiempo sugerido cuando nadie lo dijo: la comida (o sin tipo) tarda lo
     * que el negocio promete; lo demás, 5 minutos para empacar.
     */
    public static function minutosSugeridos(Producto $producto): int
    {
        $tipo = $producto->tipo_producto_id ? TipoProducto::find($producto->tipo_producto_id) : null;
        if ($tipo && $tipo->slug !== TipoProducto::SLUG_COMIDA) {
            return 5;
        }

        return (int) (Negocio::whereKey($producto->negocio_id)->value('tiempo_preparacion') ?? 20);
    }

    /** Valores por defecto a nivel de modelo (coinciden con la migración). */
    protected $attributes = [
        'disponible' => true,
        'domicilio' => true,
        'tipo_venta' => 'cantidad',
        'unidad_medida' => 'unidad',
    ];

    protected $fillable = [
        'nombre',
        'nombres_alternos',
        'descripcion',
        'precio',
        'tipo_venta',
        'unidad_medida',
        'disponible',
        // ¿Se puede llevar a domicilio? Si no, solo se pide para recoger en la tienda.
        'domicilio',
        // Minutos que tarda normalmente en estar listo: prepararlo si es
        // comida, empacarlo si es otra cosa.
        'minutos_preparacion',
        'categoria_id',
        'tipo_producto_id',
        'atributos',
        'colores',
        'ingredientes_fijos',
        'extras',
        // De qué lista elige sabores el cliente, cuántas porciones trae y cómo
        // se llama cada una (bola, porción o sabor).
        'lista_sabores_id',
        'porciones_sabor',
        'unidad_sabor',
        // Características que elige el cliente (App\Support\Personalizacion).
        'personalizacion',
    ];

    /** Tipos de venta válidos (cómo se selecciona la cantidad del producto). */
    public const TIPOS_VENTA = ['cantidad', 'peso', 'volumen', 'longitud'];

    protected function casts(): array
    {
        return [
            'precio' => 'decimal:2',
            'disponible' => 'boolean',
            'domicilio' => 'boolean',
            'minutos_preparacion' => 'integer',
            'nombres_alternos' => 'array',
            'atributos' => 'array',
            'colores' => 'array',
            'ingredientes_fijos' => 'array',
            'extras' => 'array',
            'porciones_sabor' => 'integer',
            'personalizacion' => 'array',
            'resenas_total' => 'integer',
            // Unidades listas para vender (null = no se lleva la cuenta).
            'existencias' => 'float',
        ];
    }

    /**
     * El negocio al que pertenece el producto.
     */
    public function negocio(): BelongsTo
    {
        return $this->belongsTo(Negocio::class);
    }

    /**
     * Categoría del producto (puede ser null: sin categoría).
     */
    public function categoria(): BelongsTo
    {
        return $this->belongsTo(Categoria::class);
    }

    /**
     * Tipo global del producto (Comida, Medicamento...). Null solo en
     * productos creados antes de existir esta función.
     */
    public function tipoProducto(): BelongsTo
    {
        return $this->belongsTo(TipoProducto::class);
    }

    /** Lista de sabores de la que elige el cliente (null: no se eligen sabores). */
    public function listaSabores(): BelongsTo
    {
        return $this->belongsTo(ListaSabores::class);
    }

    /** ¿El cliente tiene que repartir porciones entre sabores al pedirlo? */
    public function pideSabores(): bool
    {
        return $this->porciones_sabor > 0 && $this->listaSabores !== null;
    }

    /**
     * Categorías globales del catálogo (Comida, Bebidas...). Opcionales y
     * pueden ser varias.
     */
    public function categoriasCatalogo(): BelongsToMany
    {
        return $this->belongsToMany(CategoriaCatalogo::class, 'categoria_catalogo_producto');
    }

    /**
     * Modelo con el que se hace (Inventario y producción): sus materiales
     * predeterminados y, si es «con cada pedido», lo que se descuenta del
     * inventario cuando un pedido de este producto queda listo.
     */
    public function modelo(): BelongsTo
    {
        return $this->belongsTo(ModeloProduccion::class, 'modelo_id');
    }

    /**
     * Texto para la búsqueda tolerante a errores. Los otros nombres
     * («bolígrafo» para un lapicero) cuentan como el nombre.
     */
    public function textoBusqueda(): string
    {
        return Busqueda::indexar(
            implode(' ', [$this->nombre, ...($this->nombres_alternos ?? [])]),
            [$this->descripcion, $this->atributos ?? []],
        );
    }

    /**
     * Lo que se le ofrece al cliente: disponible, con precio y sin medicamentos
     * mientras las droguerías estén apagadas (ver App\Support\Droguerias).
     */
    public function scopeOfrecibles(Builder $query): Builder
    {
        return $query->sinMedicamentos()->where('productos.disponible', true)->where('productos.precio', '>', 0);
    }

    public function scopeSinMedicamentos(Builder $query): Builder
    {
        $oculto = Droguerias::tipoOculto();

        return $oculto === null ? $query : $query->where(fn ($q) => $q
            ->whereNull('productos.tipo_producto_id')->orWhere('productos.tipo_producto_id', '!=', $oculto));
    }
}
