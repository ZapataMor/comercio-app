<?php

namespace App\Support;

use App\Models\Negocio;
use App\Models\Producto;
use App\Models\Solicitud;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Lo propio de las consultas a droguerías:
 *
 *  - Señales de alarma: si lo que cuenta la persona puede ser una urgencia, la
 *    app le pide llamar al 123 o ir a urgencias antes de publicar.
 *  - Productos sugeridos: de lo que cuenta («Tengo cólicos») salen palabras de
 *    búsqueda («buscapina», «hioscina», «ibuprofeno»…) para que la droguería
 *    responda con un toque desde su propio catálogo.
 *
 * Vitrina no receta: solo ayuda a la droguería a encontrar lo que ya vende.
 * Ella decide qué ofrecer (venta libre, o con la fórmula si la persona la subió).
 */
class ConsultaDrogueria
{
    /**
     * Frases que piden urgencias y no una droguería. Se buscan en el texto en
     * minúscula, sin tildes y con un solo espacio.
     */
    private const URGENCIAS = [
        'dolor en el pecho', 'dolor de pecho', 'dolor fuerte en el pecho', 'pecho apretado', 'presion en el pecho',
        'no puedo respirar', 'no puede respirar', 'me falta el aire', 'le falta el aire', 'falta de aire', 'me ahogo', 'se ahoga',
        'desmay', 'convulsi', 'inconsciente', 'no despierta', 'no reacciona',
        'vomito con sangre', 'vomitando sangre', 'tosiendo sangre', 'sangrado abundante', 'mucha sangre', 'no para de sangrar',
        'cara torcida', 'boca torcida', 'no puedo hablar', 'no puede hablar', 'no siento el brazo', 'no siento la pierna', 'paralisis',
        'envenen', 'intoxic', 'sobredosis', 'se tomo un frasco', 'me tome un frasco',
        'mordedura de culebra', 'mordio una culebra', 'mordio una serpiente', 'picadura de alacran', 'pico un alacran',
        'golpe fuerte en la cabeza', 'accidente', 'quemadura grave', 'fractura', 'hueso roto',
        'recien nacido', 'bebe con fiebre', 'embarazada y sangr', 'sangrado en el embarazo',
    ];

    /** Frases de quien piensa en hacerse daño: otro mensaje y otra línea. */
    private const AUTOLESION = ['suicid', 'quiero morir', 'quitarme la vida', 'hacerme dano', 'matarme', 'no quiero vivir'];

    /**
     * Lo que suele contar la gente => con qué palabras se busca en el
     * catálogo de la droguería. Todo se compara «como suena» (Busqueda).
     */
    private const SINTOMAS = [
        'dolor de cabeza|cabeza|migrana|jaqueca' => ['acetaminofen', 'dolex', 'ibuprofeno', 'advil', 'naproxeno', 'analgesico', 'migradorixina', 'winadol'],
        'colico|colicos|menstrual|menstruacion|periodo|regla' => ['buscapina', 'hioscina', 'fem', 'ibuprofeno', 'naproxeno', 'acetaminofen', 'antiespasmodico'],
        'gripa|gripe|resfriado|resfriao|congestion|congestionado|mocos|estornudo' => ['antigripal', 'noxpirin', 'dristan', 'descongestionante', 'acetaminofen', 'loratadina', 'vitamina'],
        'tos' => ['tos', 'jarabe', 'ambroxol', 'bromhexina', 'acetilcisteina', 'dextrometorfano', 'expectorante'],
        'fiebre|calentura' => ['acetaminofen', 'dolex', 'ibuprofeno', 'termometro'],
        'diarrea|suelto|estomago descompuesto' => ['suero', 'electrolit', 'pedialyte', 'rehidratacion', 'loperamida', 'probiotico'],
        'acidez|agrieras|gastritis|reflujo|ardor de estomago' => ['omeprazol', 'esomeprazol', 'antiacido', 'sal de frutas', 'alka', 'milanta', 'hidroxido'],
        'dolor de estomago|estomago|barriga|gases|inflamado' => ['buscapina', 'hioscina', 'simeticona', 'antiacido', 'sal de frutas', 'omeprazol'],
        'muscular|espalda|golpe|torcedura|esguince|cuello|rodilla' => ['diclofenaco', 'ibuprofeno', 'naproxeno', 'voltaren', 'gel', 'relajante', 'acetaminofen'],
        'alergia|picazon|rasquina|ronchas|brote|urticaria' => ['loratadina', 'cetirizina', 'antialergico', 'difenhidramina', 'calamina'],
        'muela|diente|dental|encia' => ['ibuprofeno', 'acetaminofen', 'naproxeno', 'enjuague', 'crema dental'],
        'garganta|amigdalas|ronquera' => ['garganta', 'pastillas', 'strepsils', 'propoleo', 'ibuprofeno'],
        'mareo|nausea|nauseas|vomito|vomitos|maluquera' => ['dimenhidrinato', 'mareol', 'suero', 'electrolit'],
        'herida|cortada|raspon|quemadura' => ['gasa', 'curita', 'alcohol', 'yodopovidona', 'isodine', 'crema', 'esparadrapo', 'venda'],
        'estrenimiento|estrenido' => ['laxante', 'bisacodilo', 'fibra', 'lactulosa'],
        'hongos|pie de atleta|picazon en los pies' => ['clotrimazol', 'ketoconazol', 'antimicotico', 'talco'],
        'ojos|ojo rojo|ojos irritados' => ['lagrimas', 'colirio', 'gotas'],
        'piojos|liendres' => ['piojos', 'permetrina', 'shampoo'],
        'resaca|guayabo|ratón|raton' => ['sal de frutas', 'suero', 'electrolit', 'alka', 'acetaminofen'],
        'insolacion|sol|quemadura de sol' => ['bloqueador', 'aloe', 'suero'],
        'presion|tension' => ['tensiometro'],
        'azucar|diabetes|glucosa' => ['glucometro', 'tirillas', 'lancetas'],
        'bebe|panal|panales|pañal' => ['panal', 'pañitos', 'crema antipanalitis', 'suero'],
    ];

    /** Texto en minúscula, sin tildes y con un solo espacio. */
    private static function plano(string $texto): string
    {
        return trim(preg_replace('/\s+/', ' ', preg_replace('/[^a-z0-9ñ ]+/', ' ', Str::lower(Str::ascii($texto)))));
    }

    /**
     * Si el texto parece una urgencia: qué decirle y a dónde llamar. null si no.
     *
     * @return array{mensaje: string, telefonos: list<array{numero: string, texto: string}>}|null
     */
    public static function alerta(string $texto): ?array
    {
        $plano = ' '.self::plano($texto).' ';
        $contiene = fn (array $frases) => collect($frases)->contains(fn ($f) => str_contains($plano, $f));

        if ($contiene(self::AUTOLESION)) {
            return [
                'mensaje' => 'No estás solo. Si estás pensando en hacerte daño, habla ya con alguien: llama a la línea de salud mental o al 123.',
                'telefonos' => [
                    ['numero' => '192', 'texto' => 'Línea 192, opción 4 (salud mental)'],
                    ['numero' => '123', 'texto' => 'Emergencias 123'],
                ],
            ];
        }
        if ($contiene(self::URGENCIAS)) {
            return [
                'mensaje' => 'Lo que cuentas puede ser una urgencia. Llama al 123 o ve ya a urgencias: una droguería no puede atenderlo.',
                'telefonos' => [['numero' => '123', 'texto' => 'Emergencias 123']],
            ];
        }

        return null;
    }

    /**
     * Palabras para buscar en el catálogo, ya normalizadas «como suena»: las
     * de los síntomas que reconoce y las que escribió la persona (si escribe
     * «dolex», se busca «dolex»).
     *
     * @return list<string>
     */
    public static function terminos(string $texto): array
    {
        $plano = ' '.self::plano($texto).' ';
        $terminos = [];
        foreach (self::SINTOMAS as $claves => $buscar) {
            foreach (explode('|', $claves) as $clave) {
                if (str_contains($plano, ' '.self::plano($clave).' ')) {
                    array_push($terminos, ...$buscar);
                    break;
                }
            }
        }
        $propias = collect(explode(' ', self::plano($texto)))->filter(fn ($p) => mb_strlen($p) >= 4)
            ->reject(fn ($p) => in_array($p, ['tengo', 'tiene', 'dolor', 'mucho', 'mucha', 'desde', 'ayer', 'para', 'algo', 'necesito', 'quiero', 'tomar', 'bastante', 'fuerte', 'hace', 'dias', 'semana', 'unos', 'unas', 'estoy', 'esta', 'como', 'pero', 'porque'], true));

        return collect([...$terminos, ...$propias])
            ->flatMap(fn ($t) => explode(' ', Busqueda::normalizar($t)))
            ->filter(fn ($t) => strlen($t) >= 3)
            ->unique()->values()->all();
    }

    /**
     * Productos de la droguería que coinciden con la consulta, para ofrecerlos
     * con un toque. Los de venta libre y los demás: ella decide.
     *
     * @return Collection<int, array{id: int, nombre: string, precio: int, imagen: string|null, unidad_medida: string|null}>
     */
    public static function sugeridos(Negocio $negocio, Solicitud $solicitud, int $limite = 8): Collection
    {
        $terminos = self::terminos($solicitud->texto);
        if ($terminos === []) {
            return collect();
        }

        return $negocio->productos()
            ->where('disponible', true)->where('precio', '>', 0)
            ->where(fn ($q) => Busqueda::orContiene($q, 'busqueda', $terminos))
            ->orderBy('nombre')->limit(40)->get()
            // Primero los que coinciden con más palabras (nombre y descripción).
            ->sortByDesc(fn (Producto $p) => collect($terminos)->filter(fn ($t) => Busqueda::coincide((string) $p->busqueda, [[$t]]))->count())
            ->take($limite)
            ->map(fn (Producto $p) => self::producto($p))
            ->values();
    }

    /** Un producto del catálogo, como se ofrece. */
    public static function producto(Producto $p): array
    {
        return [
            'id' => $p->id,
            'nombre' => $p->nombre,
            'precio' => (int) round((float) $p->precio),
            'imagen' => $p->imagen ? '/storage/'.$p->imagen : null,
            'unidad_medida' => $p->unidad_medida,
        ];
    }
}
