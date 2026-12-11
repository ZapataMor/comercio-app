{{-- Clientes del negocio (pedazo «resultados» de ClientesController@index). --}}
@php
    $dinero = fn ($v) => '$'.number_format((float) $v, 0, ',', '.');
    $dia = fn ($f) => $f?->locale('es')->translatedFormat('j M Y');
@endphp
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@if($clientes->isEmpty())
    @if($filtrado)
        <div class="vacio-filtros">
            <p class="inventario-vacio-titulo">Ningún cliente coincide con «{{ $buscar }}».</p>
            <p class="apagado">Aquí salen quienes te han pedido por Vitrina. Busca por nombre o por los últimos números del celular.</p>
            <a class="boton boton-claro boton-chico" href="{{ route('negocio.clientes') }}" data-parcial-nav>Quitar filtros</a>
        </div>
    @else
        <div class="inventario-vacio">
            <p class="inventario-vacio-titulo">Todavía no tienes clientes en Vitrina.</p>
            <p class="apagado">Cuando alguien te haga un pedido desde la app, sale aquí y le puedes poner un nivel.</p>
        </div>
    @endif
@else
    <div class="tabla-scroll">
        <table class="tabla clientes-tabla">
            <thead><tr><th>Cliente</th><th>Compras</th><th>Última compra</th><th>Nivel</th><th>Descuento</th></tr></thead>
            <tbody>
            @foreach($clientes as $c)
                <tr>
                    <td><span class="fuerte">{{ $c['nombre'] }}</span>@if($c['telefono'])<br><span class="apagado">{{ $c['telefono'] }}</span>@endif</td>
                    <td>{{ $c['compras'] }} · {{ $dinero($c['comprado']) }}</td>
                    <td>{{ $c['ultima'] ? $dia($c['ultima']) : 'Aún no recibe un pedido' }}</td>
                    <td>
                        @if($puedeGestionar && $niveles->isNotEmpty())
                            <form method="POST" action="{{ route('negocio.clientes.asignar', $c['id']) }}" class="cliente-nivel">
                                @csrf @method('PUT')
                                <select name="nivel_id" data-guardar-al-elegir aria-label="Nivel de {{ $c['nombre'] }}">
                                    <option value="">Sin nivel</option>
                                    @foreach($niveles as $n)<option value="{{ $n->id }}" @selected($c['nivel']?->id === $n->id)>{{ $n->nombre }} · {{ $n->descuento }} %</option>@endforeach
                                </select>
                                <button class="boton boton-claro boton-chico sin-js">Guardar</button>
                            </form>
                        @elseif($c['nivel'])
                            <span class="chip chip-acento">{{ $c['nivel']->nombre }}</span>
                        @else
                            <span class="apagado">{{ $niveles->isEmpty() ? 'Crea un nivel primero' : 'Sin nivel' }}</span>
                        @endif
                    </td>
                    <td>
                        @if(! $c['nivel'])
                            <span class="apagado">Precio normal</span>
                        @elseif($c['vencido'])
                            <span class="chip chip-aviso">Vencido</span>
                            <br><span class="apagado">Vuelve cuando compre</span>
                        @else
                            <span class="chip chip-exito">{{ $c['nivel']->descuento }} % menos</span>
                            <br><span class="apagado">Hasta el {{ $dia($c['vence']) }}</span>
                        @endif
                    </td>
                </tr>
            @endforeach
            </tbody>
        </table>
    </div>
    @if($buscar === '' && str_contains($cuentaTexto, ' de '))
        <p class="bloque-nota">Se ven los primeros 60: busca por nombre o celular para encontrar a los demás.</p>
    @endif
@endif
