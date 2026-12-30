@extends('layouts.app')
@section('titulo', 'Categorías')
@section('contenido')
<x-admin.encabezado titulo="Categorías del catálogo">El comerciante marca, si quiere, una o varias para cada producto, y el cliente filtra la búsqueda por ellas. Los <strong>otros nombres</strong> también se buscan: «Barbería» encuentra «Belleza y aseo». Si un tipo de negocio se llama como la categoría o como uno de sus otros nombres, ese negocio también sale al filtrar.</x-admin.encabezado>

<div class="card">
<h2>Nueva categoría</h2>
<form method="POST" action="{{ route('admin.accion', ['crear-categoria', 0]) }}">
@csrf
<div class="campos">
<label>Nombre<input name="nombre" required maxlength="80" value="{{ old('nombre') }}" placeholder="Ej: Comidas rápidas"></label>
<label class="ancho"><span>Otros nombres <span class="opcional">(separados por comas)</span></span><input name="otros_nombres" maxlength="700" value="{{ old('otros_nombres') }}" placeholder="Ej: Comida rápida, Hamburguesas, Perros calientes"></label>
</div>
<button>Crear categoría</button>
</form>
</div>

<div class="table-wrap">
<table class="categorias-tabla">
<thead><tr><th>Categoría</th><th>Productos</th><th>Acciones</th></tr></thead>
<tbody>
@forelse($categorias as $c)
<tr @class(['fila-apagada' => ! $c['activa']])>
<td class="celda-ancha">
<form method="POST" action="{{ route('admin.accion', ['editar-categoria', $c['id']]) }}" class="categoria-form" id="categoria-{{ $c['id'] }}">
@csrf
<label>Nombre<input name="nombre" required maxlength="80" value="{{ $c['nombre'] }}"></label>
<label>Otros nombres<input name="otros_nombres" maxlength="700" value="{{ implode(', ', $c['nombres_alternos']) }}"></label>
<label>Orden<input name="orden" type="number" min="0" max="9999" value="{{ $c['orden'] }}"></label>
<label class="casilla"><input type="hidden" name="activa" value="0"><input type="checkbox" name="activa" value="1" @checked($c['activa'])> Visible en la app</label>
</form>
</td>
<td>{{ $c['productos'] }}</td>
<td><div class="inline-actions">
<button form="categoria-{{ $c['id'] }}" class="secundario">Guardar</button>
@include('admin._accion', ['accion' => 'eliminar-categoria', 'id' => $c['id'], 'label' => 'Eliminar', 'confirmar' => $c['productos'] ? "¿Eliminar «{$c['nombre']}»? {$c['productos']} productos la perderán (los productos no se borran)." : "¿Eliminar «{$c['nombre']}»?"])
</div></td>
</tr>
@empty
<tr><td colspan="3" class="celda-vacia">Aún no hay categorías.</td></tr>
@endforelse
</tbody>
</table>
</div>
@endsection
