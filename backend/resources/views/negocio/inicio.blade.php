@extends('layouts.negocio')
@section('titulo', 'Inicio')
@section('contenido')
@php
    $dinero = fn ($v) => '$ '.number_format((float) $v, 0, ',', '.');
    $diaCorto = fn ($d) => mb_substr(ucfirst($d->copy()->locale('es')->translatedFormat('D')), 0, 3);
@endphp
<header class="panel-encabezado">
    <span class="panel-ceja">Panel del negocio</span>
    <h1>Inicio</h1>
    <p>{{ ucfirst(now()->locale('es')->translatedFormat('l j \d\e F')) }}. Lo de hoy y lo que está esperando a alguien.</p>
</header>

<div class="indicadores">
    @if($ventas)
        <div class="indicador indicador-ventas">
            <p>Ventas de hoy</p>
            <strong class="indicador-dinero">{{ $dinero($ventas['hoy']['total']) }}</strong>
            <span class="indicador-nota">
                {{ $ventas['hoy']['cuantos'] }} {{ $ventas['hoy']['cuantos'] === 1 ? 'pedido entregado' : 'pedidos entregados' }}
                · ayer {{ $dinero($ventas['ayer']['total']) }}
            </span>
        </div>
    @endif
    @foreach(array_filter(['Pedidos de hoy' => $vePedidos ? $pedidosHoy : null, 'Pedidos en curso' => $vePedidos ? $enCurso : null, 'Citas de hoy' => $citasHoy, 'Productos' => $productos], fn ($v) => $v !== null) as $titulo => $valor)
        <div class="indicador"><p>{{ $titulo }}</p><strong>{{ $valor }}</strong></div>
    @endforeach
</div>

<div class="rejilla">
    <section class="bloque">
        <h2>Pendientes</h2>
        @if($pendientes)
            <ul class="pendientes">
                @foreach($pendientes as $p)
                    <li>
                        <a href="{{ $p['url'] }}" @class(['pendiente', 'pendiente-urgente' => $p['urgente']])>
                            <span class="pendiente-cuenta">{{ $p['cuenta'] }}</span>
                            <span>{{ $p['texto'] }}</span>
                            <span class="pendiente-flecha" aria-hidden="true">›</span>
                        </a>
                    </li>
                @endforeach
            </ul>
        @else
            <p class="apagado">Nada esperando por ahora. Aquí salen los pedidos por aceptar, las citas por confirmar, las reseñas sin responder y los productos agotados.</p>
        @endif
    </section>

    @if($ventas)
        <section class="bloque">
            <h2>Ventas de los últimos 7 días <span class="bloque-cuenta">{{ $dinero($ventas['totalSemana']) }}</span></h2>
            <ol class="ventas-semana" aria-label="Ventas por día">
                @foreach($ventas['semana'] as $d)
                    <li title="{{ $dinero($d['total']) }} · {{ $d['cuantos'] }} {{ $d['cuantos'] === 1 ? 'pedido' : 'pedidos' }}">
                        <span class="ventas-barra-caja"><span class="ventas-barra" style="height: {{ max(2, round($d['total'] / $ventas['maximo'] * 100)) }}%"></span></span>
                        <span @class(['ventas-dia', 'hoy' => $d['dia']->isToday()])>{{ $d['dia']->isToday() ? 'Hoy' : $diaCorto($d['dia']) }}</span>
                        <span class="visualmente-oculto">{{ $dinero($d['total']) }}</span>
                    </li>
                @endforeach
            </ol>
            <p class="bloque-nota">Pedidos entregados, sin el domicilio (ese es del domiciliario).</p>
        </section>
    @endif
</div>

<div class="rejilla">
    <section class="bloque">
        <h2>{{ $variasSedes ? 'Por sede' : 'Hoy en el negocio' }} <span class="bloque-cuenta">{{ $porSede->count() }}</span></h2>
        <ul class="filas sedes-hoy">
            @foreach($porSede as $f)
                @php $s = $f['sede']; $ll = $f['llegadas']; @endphp
                <li>
                    <div>
                        <strong>{{ $s->nombre }}</strong> <span class="apagado">· {{ $s->tipoTexto() }}</span>
                        @if($s->principal)<span class="chip chip-acento">principal</span>@endif
                    </div>
                    <div class="sede-datos">
                        @if($ll)
                            <a class="chip chip-enlace" href="{{ route('negocio.equipo', ['pestana' => 'llegadas'] + ($variasSedes ? ['sede' => $s->id] : [])) }}">
                                {{ $ll['a_tiempo'] }} a tiempo · {{ $ll['tarde'] }} tarde · {{ $ll['sin_llegar'] }} sin llegar
                            </a>
                        @endif
                        @if($f['materiales'])
                            <a class="chip chip-peligro chip-enlace" href="{{ route('negocio.inventario', ['estado' => 'bajos'] + ($variasSedes ? ['sede' => $s->id] : [])) }}">
                                {{ $f['materiales'] }} {{ $f['materiales'] === 1 ? 'material por acabarse' : 'materiales por acabarse' }}
                            </a>
                        @elseif($f['materiales'] === 0)
                            <span class="chip chip-exito">Materiales al día</span>
                        @endif
                        @if(! $ll && $f['materiales'] === null)<span class="apagado">{{ $s->direccion ?: 'Sin dirección' }}</span>@endif
                    </div>
                </li>
            @endforeach
        </ul>
    </section>
    <section class="bloque">
        <h2>Módulos del negocio</h2>
        @if($opcionales)
            <ul class="filas">
                @foreach($opcionales as $m)
                    @php $funciona = \App\Gestion\Modulos::get($m)['estado'] === 'disponible'; @endphp
                    <li><span>{{ \App\Gestion\Modulos::get($m)['nombre'] }}</span> <span @class(['chip', 'chip-exito' => $funciona])>{{ $funciona ? 'funciona' : 'en construcción' }}</span></li>
                @endforeach
            </ul>
        @else
            <p class="apagado">Solo el núcleo. Vitrina enciende los demás módulos según el plan.</p>
        @endif
        <p class="bloque-nota">Trabajadores activos: {{ $equipo }}.</p>
    </section>
</div>
@endsection
