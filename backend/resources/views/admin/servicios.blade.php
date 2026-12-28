@extends('layouts.app')
@section('titulo', 'Servicios de la app')
@section('contenido')
@php
    $e = $editando;
    $valor = fn (string $campo, $porDefecto = '') => old($campo, $e?->{$campo} ?? $porDefecto);
    $visiblesDestacados = $destacados->where('activo', true)->take($maximo);
@endphp
<x-admin.encabezado titulo="Servicios de la app">Son los servicios generales de la ciudad (plomería, latonería, aires acondicionados…), no los de una tienda. En la app, dentro de Servicios, los marcados como «más pedidos» salen en la cuadrícula de debajo del buscador (hasta {{ $maximo }}, en el orden que les pongas); todos salen en «Más servicios», por grupo. Cada uno es una sección: los negocios ponen ahí sus servicios y, al tocarla, la app los lista.</x-admin.encabezado>

<section class="card">
<h2>Así se ve «Servicios más pedidos»</h2>
<div class="servicios-cuadricula" aria-label="Vista previa de la cuadrícula de la app">
@foreach($visiblesDestacados as $s)
<a href="{{ route('admin.servicios', ['editar' => $s->id]) }}" class="servicios-casilla" title="Editar «{{ $s->nombre }}»"><span class="servicios-icono">@include('admin._icono-servicio', ['icono' => $s->icono])</span><strong>{{ $s->nombre }}</strong></a>
@endforeach
@for($i = $visiblesDestacados->count(); $i < $maximo; $i++)
<span class="servicios-casilla servicios-vacia"><small>Casilla libre</small></span>
@endfor
<span class="servicios-casilla servicios-mas"><span class="servicios-icono">@include('admin._icono-servicio', ['icono' => 'cuadricula'])</span><strong>Más servicios</strong></span>
</div>
</section>

<form method="POST" action="{{ $e ? route('admin.servicios.guardar', $e) : route('admin.servicios.crear') }}" class="card">
@csrf @if($e) @method('PUT') @endif
<h2>{{ $e ? 'Editar «'.$e->nombre.'»' : 'Agregar un servicio' }}</h2>
<div class="campos">
<label>Nombre<input name="nombre" maxlength="40" required value="{{ $valor('nombre') }}" placeholder="Ej: Latonería y pintura"></label>
<label>Ícono<select name="icono" required>@foreach($iconos as $clave => $texto)<option value="{{ $clave }}" @selected($valor('icono', 'herramientas') === $clave)>{{ $texto }}</option>@endforeach</select></label>
<label>Grupo<select name="grupo" required>@foreach($grupos as $clave => $texto)<option value="{{ $clave }}" @selected($valor('grupo', 'hogar') === $clave)>{{ $texto }}</option>@endforeach</select></label>
<label>Palabra para buscar (opcional)<input name="buscar" maxlength="60" value="{{ $valor('buscar') }}" placeholder="Ej: latonería"></label>
<label>Orden<input type="number" name="orden" min="0" max="999" value="{{ $valor('orden', 0) }}"></label>
@if($e)
<label>¿Se ve en la app?<select name="activo"><option value="1">Sí</option><option value="0" @selected(! $valor('activo', true))>No, ocultarlo</option></select></label>
@endif
</div>
<label class="casilla"><input type="hidden" name="destacado" value="0"><input type="checkbox" name="destacado" value="1" @checked($valor('destacado', false))> <span>Mostrarlo en «Servicios más pedidos»</span></label>
<p class="muted" style="margin-top:10px">La palabra para buscar suma a la sección los servicios que su negocio todavía no puso en ninguna: mejor una sola palabra que usen en el nombre del servicio o en el tipo de negocio (si la dejas vacía, se busca el nombre). El orden manda en la cuadrícula y en «Más servicios» va por nombre.</p>
@error('destacado')<p class="error-text">{{ $message }}</p>@enderror
<div class="inline-actions"><button>{{ $e ? 'Guardar cambios' : 'Agregar servicio' }}</button>@if($e)<a href="{{ route('admin.servicios') }}" class="button secundario">Cancelar</a>@endif</div>
</form>

@foreach($grupos as $clave => $nombreGrupo)
@php $lista = $porGrupo->get($clave, collect()); @endphp
<div class="table-wrap"><table>
<caption>{{ $nombreGrupo }} · {{ $lista->count() }}</caption>
<thead><tr><th>Servicio</th><th>Ícono</th><th>Más pedidos</th><th>¿Se ve?</th><th>Acciones</th></tr></thead>
<tbody>
@forelse($lista as $s)
<tr>
<td><strong>{{ $s->nombre }}</strong><small>Busca «{{ $s->textoBusqueda() }}»</small></td>
<td><span class="servicios-celda-icono">@include('admin._icono-servicio', ['icono' => $s->icono, 'tamano' => 20]) {{ $iconos[$s->icono] ?? $s->icono }}</span></td>
<td>@if($s->destacado) Sí, puesto {{ $s->orden }} @else No @endif</td>
<td>@if($s->activo) <span class="badge badge-exito">Sí</span> @else <span class="badge badge-neutro">Oculto</span> @endif</td>
<td><div class="transporte-acciones">
<a href="{{ route('admin.servicios', ['editar' => $s->id]) }}" class="button secundario">Editar</a>
<form method="POST" action="{{ route('admin.servicios.eliminar', $s) }}" data-confirm="¿Quitar «{{ $s->nombre }}» de la app?">@csrf @method('DELETE')<button class="peligro">Quitar</button></form>
</div></td>
</tr>
@empty
<tr><td colspan="5" class="celda-vacia">Todavía no hay servicios en este grupo.</td></tr>
@endforelse
</tbody>
</table></div>
@endforeach
@endsection
