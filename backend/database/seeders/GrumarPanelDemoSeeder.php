<?php

namespace Database\Seeders;

use App\Models\Cita;
use App\Models\Negocio;
use App\Models\Pedido;
use App\Models\PedidoReporte;
use App\Models\Producto;
use App\Models\Resena;
use App\Models\ResenaReporte;
use App\Models\TareaTrabajo;
use App\Models\User;
use App\Support\ModeracionResenas;
use App\Support\Resenas;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Datos para probar el panel web de Grumar: pedidos de la última semana (en
 * curso, entregados y cancelados), sus reseñas, citas de los próximos días y
 * tareas ya hechas. También lo que revisa el administrador: reportes de esos
 * pedidos (pendientes y atendidos) y reseñas reportadas. Sirve para revisar
 * filtros, paginación (más de 30 pedidos, citas y reseñas; más de 20 reportes),
 * calendario, vacíos y el refresco en vivo sin inventar datos a mano.
 *
 * Las fechas son relativas a hoy: cada vez que se corre, borra lo que sembró
 * antes (lo de sus clientes de prueba y sus tareas; los reportes se van con
 * sus pedidos y reseñas) y lo vuelve a crear, así
 * «Hoy» y «Ayer» siempre tienen pedidos. No toca nada más de Grumar.
 *
 *   php artisan db:seed --class=GrumarPanelDemoSeeder
 *
 * Los clientes son cliente.grumar1@demo.co … cliente.grumar5@demo.co
 * (clave password123). Necesita a Grumar (GrumarDemoSeeder).
 */
class GrumarPanelDemoSeeder extends Seeder
{
    private const CLIENTES = ['Carlos Pérez', 'Luz Marina Ortiz', 'Andrés Epiayú', 'Yolanda Uriana', 'Jorge Mendoza'];

    /**
     * Su celular (verificado), el mismo de sus cotizaciones de prueba
     * (GrumarCotizacionesDemoSeeder): así las ven y las aprueban en la app.
     * Entran con ese celular y la clave 1920.
     */
    private const CELULARES = ['3004567812', '3015550198', '3127778899', '3201234567', '3109876543'];

    private const DIRECCIONES = ['Calle 15 #8-20, Centro', 'Carrera 10 #22-14, San José', 'Calle 12 #3-45, Los Olivos', 'Carrera 6 #18-02, El Carmen', 'Calle 20 #19-41, La Floresta'];

    /** Tareas ya hechas (para el filtro «Hechas»): se reconocen por el título. */
    private const TAREAS_HECHAS = [
        'Entregar la reja de la Calle 15',
        'Comprar electrodos 6013',
        'Limpiar el taller de la Fábrica',
        'Pintar la puerta de la bodega',
        'Revisar el compresor',
        'Medir la ventana de la Carrera 6',
    ];

    public function run(): void
    {
        $negocio = Negocio::where('nombre', 'Grumar')->first();
        if (! $negocio) {
            $this->command?->warn('No existe Grumar: corre primero GrumarDemoSeeder.');

            return;
        }

        $clientes = $this->clientes();
        $this->limpiar($negocio, $clientes);

        $trabajadores = $negocio->miembrosActivos()->wherePivot('rol', '!=', Negocio::ROL_PROPIETARIO)->orderBy('name')->get();
        $pedidos = $this->pedidos($negocio, $clientes);
        $citas = $this->citas($negocio, $clientes, $trabajadores);
        $tareas = $this->tareas($negocio, $trabajadores, $pedidos);
        $resenas = $this->resenas($pedidos);
        $reportes = $this->reportesPedidos($pedidos);
        $reportadas = $this->reportesResenas($negocio, $clientes);

        $this->command?->info("Grumar: {$pedidos->count()} pedidos, {$resenas} reseñas, {$citas} citas y {$tareas} tareas de prueba.");
        $this->command?->info("Administrador: {$reportes} reportes de pedidos y {$reportadas} reseñas reportadas.");
    }

    /** @return Collection<int, User> */
    private function clientes(): Collection
    {
        return collect(self::CLIENTES)->map(function (string $nombre, int $i) {
            $correo = 'cliente.grumar'.($i + 1).'@demo.co';
            // El celular es de una sola cuenta: se le quita a otra que lo tuviera.
            User::where('telefono', self::CELULARES[$i])->where('email', '!=', $correo)->update(['telefono' => null, 'telefono_verificado_at' => null]);
            $user = User::updateOrCreate(['email' => $correo], ['name' => $nombre, 'password' => 'password123']);
            // Entran a la app con su celular y la clave de prueba de Grumar (1920).
            $user->forceFill(['telefono' => self::CELULARES[$i], 'telefono_verificado_at' => $user->telefono_verificado_at ?? now(), 'pin' => '1920', 'pin_fallidos' => 0, 'pin_bloqueado_at' => null])->save();
            $user->syncRoles(User::rolesDelTipo('usuario'));

            return $user;
        });
    }

    /** Borra lo que este seeder creó antes (y solo eso). */
    private function limpiar(Negocio $negocio, Collection $clientes): void
    {
        $ids = $clientes->pluck('id');
        $pedidos = Pedido::where('negocio_id', $negocio->id)->whereIn('user_id', $ids)->pluck('id');
        TareaTrabajo::where('negocio_id', $negocio->id)
            ->where(fn ($q) => $q->whereIn('pedido_id', $pedidos)->orWhereIn('titulo', self::TAREAS_HECHAS))
            ->delete();
        // Sus reseñas se van con ellos: los promedios se vuelven a contar sin ellas.
        $resenados = Resena::whereIn('pedido_id', $pedidos)->whereNotNull('producto_id')->pluck('producto_id')->unique();
        // Los reportes se borrarían en cascada; se borran a mano por si la base no revisa llaves foráneas.
        ResenaReporte::whereIn('resena_id', Resena::whereIn('pedido_id', $pedidos)->select('id'))->delete();
        PedidoReporte::whereIn('pedido_id', $pedidos)->delete();
        Resena::whereIn('pedido_id', $pedidos)->delete();
        Pedido::whereIn('id', $pedidos)->each(function (Pedido $p) {
            $p->items()->delete();
            $p->delete();
        });
        Resenas::recalcular($negocio);
        Producto::whereIn('id', $resenados)->get()->each(fn (Producto $p) => Resenas::recalcular($p));
        Cita::where('negocio_id', $negocio->id)->whereIn('cliente_id', $ids)->delete();
    }

    /**
     * 36 pedidos en los últimos 6 días (6 por día). Los de hoy están en curso
     * (uno en cada paso); los demás, entregados, y uno de cada tres días cancelado.
     *
     * @return Collection<int, Pedido>
     */
    private function pedidos(Negocio $negocio, Collection $clientes): Collection
    {
        $productos = $negocio->productos()->orderBy('id')->get(['id', 'nombre', 'precio']);
        $domiciliario = User::where('email', 'domiciliario@demo.co')->first();
        $enCurso = ['pendiente', 'aceptado', 'listo', 'tomado', 'en_camino', 'pendiente'];
        $creados = collect();

        for ($i = 0; $i < 36; $i++) {
            $dia = intdiv($i, 6);
            $creado = today()->subDays($dia)->setTime(8 + ($i % 6) * 2, (7 * $i) % 60);
            if ($dia === 0 && $creado->isFuture()) {
                $creado = now()->subMinutes(10 * (6 - $i));
            }
            $estado = $dia === 0 ? $enCurso[$i] : ($i % 9 === 4 ? 'cancelado' : 'entregado');
            $cliente = $clientes[$i % $clientes->count()];

            $items = $productos->isEmpty()
                ? collect([['producto_id' => null, 'nombre' => 'Reja en hierro', 'precio' => 180000, 'cantidad' => 1]])
                : collect(range(0, $i % 3))->map(fn ($k) => $productos[($i + $k * 5) % $productos->count()])
                    ->unique('id')->map(fn ($p) => ['producto_id' => $p->id, 'nombre' => $p->nombre, 'precio' => (float) $p->precio, 'cantidad' => 1 + ($i % 2)]);
            $subtotal = $items->sum(fn ($it) => $it['precio'] * $it['cantidad']);
            $domicilio = 5000;

            $pedido = Pedido::create([
                'negocio_id' => $negocio->id, 'user_id' => $cliente->id, 'estado' => $estado,
                'metodo_pago' => $i % 3 === 0 ? 'transferencia' : 'efectivo',
                'pago_estado' => $i % 3 === 0 ? ($estado === 'entregado' ? 'confirmado' : 'informado') : null,
                'paga_con' => $i % 3 === 0 ? null : (ceil(($subtotal + $domicilio) / 50000) * 50000),
                'subtotal' => $subtotal, 'costo_domicilio' => $domicilio, 'total' => $subtotal + $domicilio,
                'direccion_entrega' => self::DIRECCIONES[$i % count(self::DIRECCIONES)],
                'telefono_contacto' => '30012345'.str_pad((string) ($i % 100), 2, '0', STR_PAD_LEFT),
                'minutos_preparacion' => $estado === 'pendiente' ? null : 40,
            ] + $this->tiempos($estado, $creado, $domiciliario));
            // La fecha y el nombre del negocio (copia para el historial) no se llenan en masa.
            $pedido->forceFill(['negocio_nombre' => $negocio->nombre, 'created_at' => $creado, 'updated_at' => $creado])->save();
            $pedido->items()->createMany($items->all());
            $creados->push($pedido);
        }

        return $creados;
    }

    /** Las horas de cada paso según hasta dónde llegó el pedido. */
    private function tiempos(string $estado, Carbon $creado, ?User $domiciliario): array
    {
        if ($estado === 'cancelado') {
            return ['cancelado_por' => 'cliente', 'motivo_cancelacion' => 'Ya no lo necesito', 'cancelado_at' => $creado->copy()->addMinutes(4)];
        }
        $pasos = ['aceptado' => ['aceptado_at', 3], 'listo' => ['listo_at', 38], 'tomado' => ['tomado_at', 40],
            'recogido' => ['recogido_at', 45], 'en_camino' => ['en_camino_at', 46], 'entregado' => ['entregado_at', 62]];
        $hasta = array_search($estado, array_keys($pasos), true);
        $datos = [];
        if ($hasta === false) {
            return $datos; // pendiente
        }
        foreach (array_slice($pasos, 0, $hasta + 1, true) as [$campo, $minutos]) {
            $datos[$campo] = $creado->copy()->addMinutes($minutos);
        }
        if ($domiciliario && isset($datos['tomado_at'])) {
            $datos['domiciliario_id'] = $domiciliario->id;
        }

        return $datos;
    }

    /**
     * 36 citas en los próximos 9 días (4 por día), repartidas entre el dueño y
     * los trabajadores (cada trabajador ve solo las suyas), y 3 ya pasadas.
     */
    private function citas(Negocio $negocio, Collection $clientes, Collection $trabajadores): int
    {
        $servicios = $negocio->servicios()->orderBy('id')->get();
        $profesionales = collect([$negocio->user_id])->concat($trabajadores->take(3)->pluck('id'))->values();
        $horas = [8, 10, 14, 16];
        $total = 0;

        for ($i = -3; $i < 36; $i++) {
            $inicio = $i < 0 ? today()->subDays(-$i)->setTime(9, 0) : today()->addDays(1 + intdiv($i, 4))->setTime($horas[$i % 4], 0);
            $servicio = $servicios->isEmpty() ? null : $servicios[abs($i) % $servicios->count()];
            $cliente = $clientes[abs($i) % $clientes->count()];
            $estado = $i < 0 ? 'completada' : ($i % 7 === 3 ? 'pendiente' : ($i % 11 === 5 ? 'cancelada' : 'confirmada'));
            Cita::create([
                'negocio_id' => $negocio->id, 'servicio_id' => $servicio?->id, 'servicio_nombre' => $servicio?->nombre ?? 'Visita para tomar medidas',
                'cliente_id' => $cliente->id, 'cliente_nombre' => $cliente->name, 'profesional_id' => $profesionales[abs($i) % $profesionales->count()],
                'origen' => 'app', 'estado' => $estado, 'inicio' => $inicio, 'fin' => $inicio->copy()->addMinutes($servicio?->duracion_minutos ?: 60),
                'confirmar_antes_de' => $estado === 'pendiente' ? now()->addDay() : $inicio->copy()->subDay(),
                'motivo' => $estado === 'cancelada' ? 'El cliente pidió otra fecha' : null,
            ]);
            $total++;
        }

        return $total;
    }

    /** Tareas hechas (filtro «Hechas») y una para atender un pedido en curso. */
    private function tareas(Negocio $negocio, Collection $trabajadores, Collection $pedidos): int
    {
        if ($trabajadores->isEmpty()) {
            return 0;
        }
        foreach (self::TAREAS_HECHAS as $k => $titulo) {
            $negocio->tareas()->create([
                'user_id' => $trabajadores[$k % $trabajadores->count()]->id, 'creada_por' => $negocio->user_id,
                'titulo' => $titulo, 'fecha' => today()->subDays($k + 1), 'estado' => 'hecha', 'hecha_at' => today()->subDays($k + 1)->setTime(16, 0),
            ]);
        }
        // Un pedido de hoy asignado a alguien: sale con 👤 en Pedidos y con 🧾 en Tareas.
        $pedido = $pedidos->firstWhere('estado', 'aceptado');
        if ($pedido) {
            $negocio->tareas()->create([
                'user_id' => $trabajadores->first()->id, 'creada_por' => $negocio->user_id, 'pedido_id' => $pedido->id,
                'titulo' => 'Atender el pedido '.$pedido->codigo, 'fecha' => today(), 'urgente' => true, 'estado' => 'pendiente',
            ]);
        }

        return count(self::TAREAS_HECHAS) + ($pedido ? 1 : 0);
    }

    /**
     * Reseñas de los pedidos entregados: la de la tienda y la de cada producto,
     * con el mismo servicio que usa la app (también recalcula los promedios).
     * Se borran solas con sus pedidos al volver a sembrar.
     */
    private function resenas(Collection $pedidos): int
    {
        $comentarios = [
            5 => ['Quedó perfecto y lo instalaron el mismo día.', 'Muy buen trabajo, la soldadura quedó limpia.', ''],
            4 => ['Buen trabajo, se demoraron un poco en llegar.', 'Todo bien, el precio justo.'],
            3 => ['Cumplieron, pero la pintura tuvo detalles.', ''],
            2 => ['Llegaron tarde y tocó repetir una medida.'],
        ];
        $estrellas = [5, 5, 4, 5, 3, 4, 5, 2, 4, 5];
        $total = 0;
        foreach ($pedidos->where('estado', 'entregado')->values() as $i => $pedido) {
            $opinion = function (int $k) use ($estrellas, $comentarios) {
                $e = $estrellas[$k % count($estrellas)];

                return ['estrellas' => $e, 'comentario' => $comentarios[$e][$k % count($comentarios[$e])] ?: null];
            };
            $productos = $pedido->items()->whereNotNull('producto_id')->pluck('producto_id')->unique()->values()
                ->map(fn ($id, $k) => ['producto_id' => $id] + $opinion($i + $k + 3))->all();
            Resenas::guardar($pedido, $opinion($i), $productos);
            $pedido->resenas()->update(['created_at' => $pedido->entregado_at ?? $pedido->created_at]);
            $total += 1 + count($productos);
        }

        return $total;
    }

    /**
     * Reportes de incumplimiento en los pedidos que ya terminaron (como los
     * que hace el cliente desde la app): más de 20 pendientes para ver la
     * paginación del administrador, y los 8 más viejos ya atendidos.
     */
    private function reportesPedidos(Collection $pedidos): int
    {
        $motivos = [
            'negocio' => ['La reja llegó con un lado más corto que la medida acordada.', 'Me cobraron la instalación aparte y no me lo habían dicho.', 'La pintura se peló a los pocos días.'],
            'domiciliario' => ['El domiciliario llegó dos horas tarde y sin avisar.', 'La puerta llegó rayada por cómo la cargaron.', 'No quiso subir el pedido al segundo piso.'],
        ];
        $admin = User::where('email', 'admin@demo.co')->value('id');
        $terminados = $pedidos->reject(fn (Pedido $p) => in_array($p->estado, Pedido::EN_CURSO, true))->sortBy('created_at')->values();
        foreach ($terminados as $i => $pedido) {
            $objetivo = $i % 3 === 2 ? 'domiciliario' : 'negocio';
            $reporte = PedidoReporte::registrar($pedido, $objetivo, 'reporte_usuario', $motivos[$objetivo][$i % 3], $pedido->user_id);
            $atendido = $i < 8;
            $reporte->forceFill([
                'created_at' => $pedido->created_at->copy()->addHours(3),
                'resuelto_at' => $atendido ? $pedido->created_at->copy()->addDay() : null,
                'resuelto_por' => $atendido ? $admin : null,
                'resolucion' => $atendido ? 'Se habló con el negocio y el cliente; quedó acordado el arreglo sin costo.' : null,
            ])->save();
        }

        return $terminados->count();
    }

    /**
     * Seis reseñas de la tienda reportadas por otros clientes de prueba (nunca
     * por su autor), para la lista «Reportadas» de la moderación.
     */
    private function reportesResenas(Negocio $negocio, Collection $clientes): int
    {
        $motivos = array_keys(ModeracionResenas::MOTIVOS_REPORTE);
        $resenas = Resena::where('negocio_id', $negocio->id)->whereNull('producto_id')
            ->whereIn('user_id', $clientes->pluck('id'))->orderBy('id')->limit(6)->get();
        foreach ($resenas as $i => $resena) {
            $otros = $clientes->where('id', '!=', $resena->user_id)->values();
            // Las dos primeras con dos reportes: la lista ordena por cuántos tiene.
            foreach ($otros->take($i < 2 ? 2 : 1) as $k => $quien) {
                ResenaReporte::firstOrCreate(['resena_id' => $resena->id, 'user_id' => $quien->id], ['motivo' => $motivos[($i + $k) % count($motivos)]]);
            }
        }

        return $resenas->count();
    }
}
