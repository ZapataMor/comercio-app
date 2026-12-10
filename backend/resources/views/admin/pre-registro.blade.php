@extends('layouts.app')
@section('titulo', 'Pre-registro de '.$r->nombreCompleto())
@section('contenido')
@include('admin._nav')
@php
    $mapa = fn ($lat, $lng) => 'https://www.openstreetmap.org/?mlat='.$lat.'&mlon='.$lng.'#map=18/'.$lat.'/'.$lng;
    $pesos = fn ($v) => '$'.number_format((int) $v, 0, ',', '.');
    $dias = ['lun' => 'Lun', 'mar' => 'Mar', 'mie' => 'Mié', 'jue' => 'Jue', 'vie' => 'Vie', 'sab' => 'Sáb', 'dom' => 'Dom'];
    $tipos = ['venta' => 'Casa en venta', 'alquiler' => 'Casa en alquiler', 'eventos' => 'Patio para eventos'];
    $n = $r->negocio;
@endphp
<p><a href="{{ route('admin.pre-registros') }}">← Pre-registros</a></p>
<h1>{{ $r->nombreCompleto() }}</h1>
<p class="muted">Llegó el {{ $r->created_at->timezone(config('app.timezone'))->format('d/m/Y \a \l\a\s g:i a') }}.@if($r->tieneCuenta()) Ya tiene cuenta en la app con este celular.@endif</p>

<section class="card">
<h2>Persona (cliente)</h2>
<dl>
<dt>Celular</dt><dd><a href="https://wa.me/57{{ $r->telefono }}" target="_blank" rel="noopener">{{ $r->telefono }}</a> (WhatsApp)</dd>
<dt>Correo</dt><dd>{{ $r->email ?: 'No lo dio' }}</dd>
<dt>Dirección</dt><dd>{{ $r->direccion }}, {{ $r->barrio }}@if($r->indicaciones)<br><small>{{ $r->indicaciones }}</small>@endif</dd>
<dt>Ubicación de la casa</dt><dd><a href="{{ $mapa($r->lat, $r->lng) }}" target="_blank" rel="noopener">Ver en el mapa</a> · {{ $r->lat }}, {{ $r->lng }}</dd>
<dt>Aceptó términos y tratamiento de datos</dt><dd>{{ $r->terminos_aceptados_at->timezone(config('app.timezone'))->format('d/m/Y g:i a') }}</dd>
</dl>
</section>

@if($n)
<section class="card">
<h2>Negocio: {{ $n['nombre'] }}</h2>
@if(! empty($n['foto']))<p><img src="{{ route('admin.pre-registros.foto', [$r, 'negocio']) }}" alt="Fachada de {{ $n['nombre'] }}" loading="lazy" decoding="async" style="max-width:100%;max-height:360px;border-radius:12px"></p>@endif
<dl>
<dt>Qué ofrece</dt><dd>{{ \App\Models\PreRegistro::OFERTAS[$r->oferta] ?? $r->oferta }}</dd>
<dt>Tipo</dt><dd>{{ $n['tipo'] }}</dd>
@if(! empty($n['descripcion']))<dt>Descripción</dt><dd>{{ $n['descripcion'] }}</dd>@endif
<dt>Celular del negocio</dt><dd>{{ $n['telefono'] ?? 'El mismo de la persona' }}</dd>
<dt>Dirección</dt><dd>{{ $n['direccion'] }}, {{ $n['barrio'] }}</dd>
<dt>Ubicación del negocio</dt><dd><a href="{{ $mapa($n['lat'], $n['lng']) }}" target="_blank" rel="noopener">Ver en el mapa</a> · {{ $n['lat'] }}, {{ $n['lng'] }}</dd>
<dt>Horario</dt><dd>@if(! empty($n['horario']['siempre']))24 horas, todos los días @else{{ collect($n['horario']['dias'] ?? [])->map(fn ($d) => $dias[$d] ?? $d)->implode(', ') }} · {{ $n['horario']['abre'] ?? '' }} a {{ $n['horario']['cierra'] ?? '' }}@endif</dd>
<dt>Domicilios</dt><dd>{{ $n['domicilios'] ? 'Sí' : 'No, solo para recoger' }}</dd>
</dl>

@if($r->productos)
<h3>Productos ({{ count($r->productos) }})</h3>
<div class="table-wrap"><table><thead><tr><th>Producto</th><th>Precio</th></tr></thead><tbody>
@foreach($r->productos as $p)<tr><td>{{ $p['nombre'] }}@if($p['descripcion'])<small>{{ $p['descripcion'] }}</small>@endif</td><td>{{ $pesos($p['precio']) }}</td></tr>@endforeach
</tbody></table></div>
@endif
@if($r->servicios)
<h3>Servicios ({{ count($r->servicios) }})</h3>
<div class="table-wrap"><table><thead><tr><th>Servicio</th><th>Precio</th><th>Duración</th></tr></thead><tbody>
@foreach($r->servicios as $s)<tr><td>{{ $s['nombre'] }}@if($s['descripcion'])<small>{{ $s['descripcion'] }}</small>@endif</td><td>{{ $pesos($s['precio']) }}</td><td>{{ $s['duracion_minutos'] ? $s['duracion_minutos'].' min' : 'Varía' }}</td></tr>@endforeach
</tbody></table></div>
@endif
</section>
@endif

@foreach($r->propiedades ?? [] as $i => $p)
<section class="card">
<h2>{{ $tipos[$p['tipo']] ?? $p['tipo'] }}: {{ $p['titulo'] }}</h2>
@if(! empty($p['foto']))<p><img src="{{ route('admin.pre-registros.foto', [$r, 'propiedad-'.$i]) }}" alt="Fachada de la propiedad" loading="lazy" decoding="async" style="max-width:100%;max-height:360px;border-radius:12px"></p>@endif
<dl>
<dt>Precio</dt><dd>{{ $pesos($p['precio']) }}{{ $p['tipo'] === 'alquiler' ? ' al mes' : ($p['tipo'] === 'eventos' ? ' por evento' : '') }}@if($p['negociable']) · negociable @endif</dd>
@if($p['tipo'] === 'eventos')<dt>Capacidad</dt><dd>{{ $p['capacidad'] ? $p['capacidad'].' personas' : 'No la dio' }}</dd>
@else<dt>Habitaciones y baños</dt><dd>{{ $p['habitaciones'] ?? '—' }} habitaciones · {{ $p['banos'] ?? '—' }} baños</dd>@endif
@if($p['area_m2'])<dt>Área</dt><dd>{{ $p['area_m2'] }} m²</dd>@endif
@if($p['descripcion'])<dt>Descripción</dt><dd>{{ $p['descripcion'] }}</dd>@endif
@if($p['caracteristicas'])<dt>Qué tiene</dt><dd>{{ implode(', ', $p['caracteristicas']) }}</dd>@endif
<dt>Dirección</dt><dd>{{ $p['direccion'] }}, {{ $p['barrio'] }}</dd>
<dt>Ubicación</dt><dd><a href="{{ $mapa($p['lat'], $p['lng']) }}" target="_blank" rel="noopener">Ver en el mapa</a> · {{ $p['lat'] }}, {{ $p['lng'] }}</dd>
</dl>
</section>
@endforeach

<form method="POST" action="{{ route('admin.pre-registros.eliminar', $r) }}" onsubmit="return confirm('¿Eliminar este pre-registro y sus fotos? No se puede deshacer.')">
@csrf @method('DELETE')
<button class="admin-error" style="background:#a02b2b">Eliminar pre-registro</button>
</form>
@endsection
