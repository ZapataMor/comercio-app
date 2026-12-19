@extends('layouts.app')
@section('titulo', 'Servicios de la app')
@section('contenido')
@include('admin._nav')
@php
    $e = $editando;
    $valor = fn (string $campo, $porDefecto = '') => old($campo, $e?->{$campo} ?? $porDefecto);
    $visiblesDestacados = $destacados->where('activo', true)->take($maximo);
@endphp
<h1>Servicios de la app</h1>
<p class="muted">Son los servicios generales de la ciudad (plomería, latonería, aires acondicionados…), no los de una tienda. En la app, dentro de Servicios, los marcados como «más pedidos» salen en la cuadrícula de debajo del buscador (hasta {{ $maximo }}, en el orden que les pongas); todos salen en «Más servicios», por grupo. Cada uno es una sección: los negocios ponen ahí sus servicios y, al tocarla, la app los lista.</p>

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
<div class="filters">
<label class="transporte-detalle">Nombre<input name="nombre" maxlength="40" required value="{{ $valor('nombre') }}" placeholder="Ej: Latonería y pintura"></label>
<label>Ícono<select name="icono" required>@foreach($iconos as $clave => $texto)<option value="{{ $clave }}" @selected($valor('icono', 'herramientas') === $clave)>{{ $texto }}</option>@endforeach</select></label>
<label>Grupo<select name="grupo" required>@foreach($grupos as $clave => $texto)<option value="{{ $clave }}" @selected($valor('grupo', 'hogar') === $clave)>{{ $texto }}</option>@endforeach</select></label>
<label class="transporte-detalle">Palabra para buscar (opcional)<input name="buscar" maxlength="60" value="{{ $valor('buscar') }}" placeholder="Ej: latonería"></label>
<label>Orden<input type="number" name="orden" min="0" max="999" value="{{ $valor('orden', 0) }}"></label>
@if($e)
<label>¿Se ve en la app?<select name="activo"><option value="1">Sí</option><option value="0" @selected(! $valor('activo', true))>No, ocultarlo</option></select></label>
@endif
</div>
<label class="check servicios-check"><input type="hidden" name="destacado" value="0"><input type="checkbox" name="destacado" value="1" @checked($valor('destacado', false))> <span>Mostrarlo en «Servicios más pedidos»</span></label>
<p class="muted">La palabra para buscar suma a la sección los servicios que su negocio todavía no puso en ninguna: mejor una sola palabra que usen en el nombre del servicio o en el tipo de negocio (si la dejas vacía, se busca el nombre). El orden manda en la cuadrícula y en «Más servicios» va por nombre.</p>
@error('destacado')<p class="error-text">{{ $message }}</p>@enderror
<div class="inline-actions"><button>{{ $e ? 'Guardar cambios' : 'Agregar servicio' }}</button>@if($e)<a href="{{ route('admin.servicios') }}" class="button transporte-secundario">Cancelar</a>@endif</div>
</form>

@foreach($grupos as $clave => $nombreGrupo)
@php $lista = $porGrupo->get($clave, collect()); @endphp
<div class="table-wrap"><table>
<caption>{{ $nombreGrupo }} · {{ $lista->count() }}</caption>
<thead><tr><th>Servicio</th><th>Ícono</th><th>Más pedidos</th><th>¿Se ve?</th><th>Acciones</th></tr></thead>
<tbody>
@forelse($lista as $s)
<tr>
<td>{{ $s->nombre }}<small>Busca «{{ $s->textoBusqueda() }}»</small></td>
<td><span class="servicios-celda-icono">@include('admin._icono-servicio', ['icono' => $s->icono, 'tamano' => 20]) {{ $iconos[$s->icono] ?? $s->icono }}</span></td>
<td>@if($s->destacado) Sí, puesto {{ $s->orden }} @else No @endif</td>
<td>@if($s->activo) Sí @else <span class="badge">Oculto</span> @endif</td>
<td><div class="transporte-acciones">
<a href="{{ route('admin.servicios', ['editar' => $s->id]) }}" class="button transporte-secundario">Editar</a>
<form method="POST" action="{{ route('admin.servicios.eliminar', $s) }}" data-confirm="¿Quitar «{{ $s->nombre }}» de la app?">@csrf @method('DELETE')<button class="transporte-secundario">Quitar</button></form>
</div></td>
</tr>
@empty
<tr><td colspan="5">Todavía no hay servicios en este grupo.</td></tr>
@endforelse
</tbody>
</table></div>
@endforeach
<style>.servicios-cuadricula{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;max-width:560px;margin-top:14px}.servicios-casilla{display:flex;flex-direction:column;gap:4px;justify-content:center;align-items:center;text-align:center;min-height:84px;padding:10px;border-radius:14px;background:#f3f5f8;border:1px solid var(--line);color:var(--text);text-decoration:none;font-size:13px}.servicios-casilla small{color:var(--muted);font-size:11px}.servicios-icono{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:#fff3dc;color:#b5740a}.servicios-celda-icono{display:inline-flex;align-items:center;gap:8px}.servicios-celda-icono svg{color:#b5740a;flex-shrink:0}.servicios-vacia{border-style:dashed;background:transparent}.servicios-mas{background:#e8f4f1}.admin-shell .servicios-check{flex-direction:row;align-items:center;gap:10px;font-weight:600}.servicios-check input[type=checkbox]{width:auto;min-height:0}</style>
@endsection
