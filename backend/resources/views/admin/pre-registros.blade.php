@extends('layouts.app')
@section('titulo', 'Pre-registros')
@section('contenido')
@include('admin._nav')

<h1>Pre-registros</h1>
<p class="muted">Lo que llega del formulario público <a href="{{ route('pre-registro') }}" target="_blank" rel="noopener">{{ url('/pre-registro') }}</a> (temporal, para reunir probadores antes de publicar en Play Store). No son cuentas: cada persona crea la suya en la app con su celular.</p>

<div class="stats">
    <div class="card"><span class="muted">Personas</span><span class="stat">{{ $total }}</span></div>
    <div class="card"><span class="muted">Con negocio</span><span class="stat">{{ $negocios }}</span></div>
    <div class="card"><span class="muted">Con propiedades</span><span class="stat">{{ $conPropiedades }}</span></div>
    <div class="card"><span class="muted">Solo clientes</span><span class="stat">{{ $soloClientes }}</span></div>
</div>

<div class="table-wrap"><table>
<caption>{{ $registros->total() }} {{ $registros->total() === 1 ? 'pre-registro' : 'pre-registros' }}</caption>
<thead><tr><th>Persona</th><th>Celular</th><th>Negocio</th><th>Propiedades</th><th>Fecha</th></tr></thead>
<tbody>
@forelse($registros as $r)
<tr>
<td><a href="{{ route('admin.pre-registros.ver', $r) }}">{{ $r->nombreCompleto() }}</a><small>{{ $r->barrio }}</small></td>
<td>{{ $r->telefono }}@if(isset($conCuenta[$r->telefono]))<small>Ya tiene cuenta en la app</small>@endif</td>
<td>@if($r->tiene_negocio){{ $r->negocio['nombre'] ?? '' }}<small>{{ \App\Models\PreRegistro::OFERTAS[$r->oferta] ?? '' }} · {{ count($r->productos ?? []) }} productos · {{ count($r->servicios ?? []) }} servicios</small>@else<span class="muted">No</span>@endif</td>
<td>@if($r->propiedades){{ count($r->propiedades) }}@else<span class="muted">No</span>@endif</td>
<td>{{ $r->created_at->timezone(config('app.timezone'))->format('d/m/Y g:i a') }}</td>
</tr>
@empty
<tr><td colspan="5">Todavía no ha llegado ningún pre-registro.</td></tr>
@endforelse
</tbody></table></div>
{{ $registros->links() }}
@endsection
