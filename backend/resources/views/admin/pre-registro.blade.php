@extends('layouts.app')
@section('titulo', 'Pre-registro de '.$r->nombreCompleto())
@section('contenido')
@php
    $mapa = fn ($lat, $lng) => 'https://www.openstreetmap.org/?mlat='.$lat.'&mlon='.$lng.'#map=18/'.$lat.'/'.$lng;
    $pesos = fn ($v) => '$'.number_format((int) $v, 0, ',', '.');
    $dias = ['lun' => 'Lun', 'mar' => 'Mar', 'mie' => 'Mié', 'jue' => 'Jue', 'vie' => 'Vie', 'sab' => 'Sáb', 'dom' => 'Dom'];
    $tipos = ['venta' => 'Casa en venta', 'alquiler' => 'Casa en alquiler', 'eventos' => 'Patio para eventos'];
    $n = $r->negocio;
@endphp
<x-admin.volver :href="route('admin.pre-registros')">Pre-registros</x-admin.volver>
<x-admin.encabezado :titulo="$r->nombreCompleto()">Llegó el {{ $r->created_at->timezone(config('app.timezone'))->format('d/m/Y \a \l\a\s g:i a') }}.@if($r->tieneCuenta()) Ya tiene cuenta en la app con este celular.@endif</x-admin.encabezado>

<section class="card ficha-fotos">
<h2>Persona (cliente)</h2>
<dl class="ficha-datos">
<div><dt>Celular</dt><dd><a href="https://wa.me/57{{ $r->telefono }}" target="_blank" rel="noopener">{{ $r->telefono }}</a> (WhatsApp)</dd></div>
<div><dt>Correo</dt><dd>{{ $r->email ?: 'No lo dio' }}</dd></div>
<div><dt>Dirección</dt><dd>{{ $r->direccion }}, {{ $r->barrio }}@if($r->indicaciones)<br><small>{{ $r->indicaciones }}</small>@endif</dd></div>
<div><dt>Ubicación de la casa</dt><dd><a href="{{ $mapa($r->lat, $r->lng) }}" target="_blank" rel="noopener">Ver en el mapa</a> · {{ $r->lat }}, {{ $r->lng }}</dd></div>
<div><dt>Aceptó términos y tratamiento de datos</dt><dd>{{ $r->terminos_aceptados_at->timezone(config('app.timezone'))->format('d/m/Y g:i a') }}</dd></div>
</dl>
</section>

@if($n)
<section class="card ficha-fotos">
<h2>Negocio: {{ $n['nombre'] }}</h2>
@if(! empty($n['foto']))<p><img src="{{ route('admin.pre-registros.foto', [$r, 'negocio']) }}" alt="Fachada de {{ $n['nombre'] }}" loading="lazy" decoding="async"></p>@endif
<dl class="ficha-datos">
<div><dt>Qué ofrece</dt><dd>{{ \App\Models\PreRegistro::OFERTAS[$r->oferta] ?? $r->oferta }}</dd></div>
<div><dt>Tipo</dt><dd>{{ $n['tipo'] }}</dd></div>
@if(! empty($n['descripcion']))<div><dt>Descripción</dt><dd>{{ $n['descripcion'] }}</dd></div>@endif
<div><dt>Celular del negocio</dt><dd>{{ $n['telefono'] ?? 'El mismo de la persona' }}</dd></div>
<div><dt>Dirección</dt><dd>{{ $n['direccion'] }}, {{ $n['barrio'] }}</dd></div>
<div><dt>Ubicación del negocio</dt><dd><a href="{{ $mapa($n['lat'], $n['lng']) }}" target="_blank" rel="noopener">Ver en el mapa</a> · {{ $n['lat'] }}, {{ $n['lng'] }}</dd></div>
<div><dt>Horario</dt><dd>@if(! empty($n['horario']['siempre']))24 horas, todos los días @else{{ collect($n['horario']['dias'] ?? [])->map(fn ($d) => $dias[$d] ?? $d)->implode(', ') }} · {{ $n['horario']['abre'] ?? '' }} a {{ $n['horario']['cierra'] ?? '' }}@endif</dd></div>
<div><dt>Entrega y dónde trabaja</dt><dd>{{ $r->textoEntrega() }}</dd></div>
</dl>

@if($r->productos)
<h3 class="admin-subtitulo">Productos ({{ count($r->productos) }})</h3>
<div class="table-wrap"><table><thead><tr><th>Producto</th><th>Precio</th></tr></thead><tbody>
@foreach($r->productos as $p)<tr><td>{{ $p['nombre'] }}@if($p['descripcion'])<small>{{ $p['descripcion'] }}</small>@endif</td><td>{{ $pesos($p['precio']) }}</td></tr>@endforeach
</tbody></table></div>
@endif
@if($r->servicios)
<h3 class="admin-subtitulo">Servicios ({{ count($r->servicios) }})</h3>
<div class="table-wrap"><table><thead><tr><th>Servicio</th><th>Precio</th><th>Duración</th></tr></thead><tbody>
@foreach($r->servicios as $s)<tr><td>{{ $s['nombre'] }}@if($s['descripcion'])<small>{{ $s['descripcion'] }}</small>@endif</td><td>{{ $pesos($s['precio']) }}</td><td>{{ $s['duracion_minutos'] ? $s['duracion_minutos'].' min' : 'Varía' }}</td></tr>@endforeach
</tbody></table></div>
@endif
</section>
@endif

@foreach($r->propiedades ?? [] as $i => $p)
<section class="card ficha-fotos">
<h2>{{ $tipos[$p['tipo']] ?? $p['tipo'] }}: {{ $p['titulo'] }}</h2>
@if(! empty($p['foto']))<p><img src="{{ route('admin.pre-registros.foto', [$r, 'propiedad-'.$i]) }}" alt="Fachada de la propiedad" loading="lazy" decoding="async"></p>@endif
<dl class="ficha-datos">
<div><dt>Precio</dt><dd>{{ $pesos($p['precio']) }}{{ $p['tipo'] === 'alquiler' ? ' al mes' : ($p['tipo'] === 'eventos' ? ' por evento' : '') }}@if($p['negociable']) · negociable @endif</dd></div>
@if($p['tipo'] === 'eventos')<div><dt>Capacidad</dt><dd>{{ $p['capacidad'] ? $p['capacidad'].' personas' : 'No la dio' }}</dd></div>
@else<div><dt>Habitaciones y baños</dt><dd>{{ $p['habitaciones'] ?? '—' }} habitaciones · {{ $p['banos'] ?? '—' }} baños</dd></div>@endif
@if($p['area_m2'])<div><dt>Área</dt><dd>{{ $p['area_m2'] }} m²</dd></div>@endif
@if($p['descripcion'])<div><dt>Descripción</dt><dd>{{ $p['descripcion'] }}</dd></div>@endif
@if($p['caracteristicas'])<div><dt>Qué tiene</dt><dd>{{ implode(', ', $p['caracteristicas']) }}</dd></div>@endif
<div><dt>Dirección</dt><dd>{{ $p['direccion'] }}, {{ $p['barrio'] }}</dd></div>
<div><dt>Ubicación</dt><dd><a href="{{ $mapa($p['lat'], $p['lng']) }}" target="_blank" rel="noopener">Ver en el mapa</a> · {{ $p['lat'] }}, {{ $p['lng'] }}</dd></div>
</dl>
</section>
@endforeach

<form method="POST" action="{{ route('admin.pre-registros.eliminar', $r) }}" onsubmit="return confirm('¿Eliminar este pre-registro y sus fotos? No se puede deshacer.')">
@csrf @method('DELETE')
<button class="peligro">Eliminar pre-registro</button>
</form>
@endsection
