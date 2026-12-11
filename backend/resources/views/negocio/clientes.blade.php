@extends('layouts.negocio')
@section('titulo', 'Clientes preferenciales')
@section('contenido')
<header class="panel-encabezado">
    <span class="panel-ceja">Ventas</span>
    <h1>Clientes preferenciales</h1>
    <p>Crea tus niveles con un porcentaje de descuento para todo el catálogo y pónselos a tus mejores clientes. Lo ven en la app de Vitrina cuando compran en tu tienda; en otras tiendas pagan normal. El nivel vence si el cliente pasa {{ \App\Gestion\ClientesPreferenciales::MESES_VIGENCIA }} meses sin comprar y vuelve solo cuando compra otra vez.</p>
</header>

<div class="indicadores">
    <div class="indicador">
        <p>Clientes</p>
        <strong>{{ $resumen['clientes'] }}</strong>
        <span class="indicador-nota">Te han pedido por Vitrina</span>
    </div>
    <div class="indicador">
        <p>Con descuento</p>
        <strong>{{ $resumen['vigentes'] }}</strong>
        <span class="indicador-nota">Con un nivel vigente</span>
    </div>
    <div @class(['indicador', 'indicador-alerta' => $resumen['vencidos'] > 0])>
        <p>Nivel vencido</p>
        <strong>{{ $resumen['vencidos'] }}</strong>
        <span class="indicador-nota">{{ \App\Gestion\ClientesPreferenciales::MESES_VIGENCIA }} meses sin comprar</span>
    </div>
    <div class="indicador">
        <p>Niveles</p>
        <strong>{{ $resumen['niveles'] }}</strong>
        <span class="indicador-nota">{{ $niveles->isEmpty() ? 'Crea el primero abajo' : $niveles->map(fn ($n) => $n->nombre.' '.$n->descuento.' %')->join(' · ') }}</span>
    </div>
</div>

<section class="bloque niveles-cliente" id="niveles">
    <h2>Niveles</h2>
    <p class="bloque-texto">Un porcentaje para todo el catálogo, no un precio por producto. Si cambias el porcentaje, cuenta para los pedidos nuevos; los que ya entraron no cambian.</p>
    @if($niveles->isNotEmpty())
        <ul class="niveles-lista">
            @foreach($niveles as $n)
                <li>
                    @if($puedeGestionar)
                        <form method="POST" action="{{ route('negocio.clientes.niveles.guardar', $n->id) }}" class="nivel-form">
                            @csrf @method('PUT')
                            {{-- Los títulos «Nombre» y «Descuento» se ven solo en la primera fila. --}}
                            <label class="campo-panel"><span class="nivel-etiqueta">Nombre</span><input name="nombre" required maxlength="30" value="{{ $n->nombre }}"></label>
                            <label class="campo-panel nivel-porcentaje"><span class="nivel-etiqueta">Descuento</span><span><input name="descuento" type="number" inputmode="numeric" required min="1" max="{{ \App\Gestion\ClientesPreferenciales::MAXIMO_DESCUENTO }}" value="{{ $n->descuento }}"> %</span></label>
                            <span class="nivel-cuenta">{{ $n->clientes_count }} {{ $n->clientes_count === 1 ? 'cliente' : 'clientes' }}</span>
                            <button class="boton boton-claro boton-chico">Guardar</button>
                        </form>
                        <form method="POST" action="{{ route('negocio.clientes.niveles.borrar', $n->id) }}" data-confirmar="¿Borrar el nivel «{{ $n->nombre }}»?{{ $n->clientes_count ? ' '.($n->clientes_count === 1 ? 'El cliente que lo tiene queda' : 'Los '.$n->clientes_count.' clientes que lo tienen quedan').' sin descuento.' : '' }}">
                            @csrf @method('DELETE')
                            <button class="boton boton-chico boton-peligro">Borrar</button>
                        </form>
                    @else
                        <span class="chip chip-acento">{{ $n->nombre }}</span> {{ $n->descuento }} % menos · {{ $n->clientes_count }} {{ $n->clientes_count === 1 ? 'cliente' : 'clientes' }}
                    @endif
                </li>
            @endforeach
        </ul>
    @endif
    @if($puedeGestionar && $niveles->count() < \App\Gestion\ClientesPreferenciales::MAXIMO_NIVELES)
        <form method="POST" action="{{ route('negocio.clientes.niveles.crear') }}" class="nivel-form nivel-nuevo">
            @csrf
            <label class="campo-panel">Nuevo nivel<input name="nombre" required maxlength="30" placeholder="{{ $niveles->isEmpty() ? '1A' : 'Mayoristas' }}" value="{{ old('nombre') }}"></label>
            <label class="campo-panel nivel-porcentaje">Descuento<span><input name="descuento" type="number" inputmode="numeric" required min="1" max="{{ \App\Gestion\ClientesPreferenciales::MAXIMO_DESCUENTO }}" placeholder="10" value="{{ old('descuento') }}"> %</span></label>
            <button class="boton boton-oscuro boton-chico">Crear nivel</button>
        </form>
    @endif
</section>

<section class="bloque">
    <div class="bloque-barra">
        <h2>Clientes</h2>
        <form method="GET" action="{{ route('negocio.clientes') }}" class="pedidos-filtros" role="search" data-parcial-filtros="resultados">
            <input type="search" name="buscar" value="{{ $buscar }}" autocomplete="off" placeholder="Nombre o celular" aria-label="Buscar cliente">
            <button class="boton boton-claro boton-chico sin-js">Buscar</button>
            <a class="enlace" href="{{ route('negocio.clientes') }}" data-parcial-nav="resultados" data-quitar-filtros @unless($filtrado) hidden @endunless>Quitar filtros</a>
        </form>
    </div>
    <p class="resultados-cuenta" data-parcial-cuenta="resultados" aria-live="polite">{{ $cuentaTexto }}</p>
    <div data-parcial="resultados">@include('negocio._clientes_resultados')</div>
</section>
@endsection

@push('pie')
<script src="{{ asset('panel-catalogo.js') }}?v={{ filemtime(public_path('panel-catalogo.js')) }}"></script>
<script>
// El nivel de un cliente se guarda al elegirlo (sin JS, con el botón «Guardar»).
document.addEventListener('change', (e) => {
    const select = e.target.closest('select[data-guardar-al-elegir]');
    if (select) select.form.requestSubmit();
});
</script>
@endpush
