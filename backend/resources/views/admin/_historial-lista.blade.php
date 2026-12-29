{{-- Zona «resultados» del historial: con ?parcial=resultados llega solo esto. --}}
<span hidden data-cuenta="{{ $cuentaTexto }}"></span>
@php($sinFiltros = route('admin.historial', array_intersect_key($filtros, ['usuario' => 1])))
@php($filtrado = array_diff_key($filtros, ['usuario' => 1]) !== [])
@if($filas->isEmpty())
    @if($filtrado)
        <x-admin.vacio icono="buscar" class="vacio-filtros"><p>Nada en el historial coincide con estos filtros.</p><a href="{{ $sinFiltros }}" data-parcial-nav>Quitar filtros</a></x-admin.vacio>
    @else
        <x-admin.vacio icono="reloj"><p>Todavía no hay actividad. Aparecerá aquí cuando alguien entre o haga algo.</p></x-admin.vacio>
    @endif
@else
@if($filtrado)<p class="resultados-cuenta"><a href="{{ $sinFiltros }}" data-parcial-nav>Quitar filtros</a></p>@endif
<div class="table-wrap"><table>
    <thead><tr><th>Fecha</th><th>Persona</th><th>Qué hizo</th><th>Negocio</th><th>Desde</th></tr></thead>
    <tbody>
    @foreach($filas as $f)
        <tr>
            <td>{{ \Illuminate\Support\Carbon::parse($f->created_at)->format('d/m/Y, g:i a') }}</td>
            <td>@if($f->usuario_id)<a href="{{ route('admin.usuario', $f->usuario_id) }}">{{ trim($f->name.' '.$f->apellidos) }}</a>@else Cuenta eliminada @endif</td>
            <td><strong>{{ $f->texto }}</strong><small>{{ \App\Support\Historial::GRUPOS[$f->grupo] ?? $f->grupo }}</small></td>
            <td>@if($f->negocio)<a href="{{ route('admin.negocio', $f->negocio_id) }}">{{ $f->negocio }}</a>@else<span class="muted">—</span>@endif</td>
            <td>{{ \App\Support\Historial::ORIGENES[$f->origen] ?? $f->origen }}@if($f->dispositivo)<small>{{ $f->dispositivo }}</small>@endif</td>
        </tr>
    @endforeach
    </tbody>
</table></div>
@endif
{{ $filas->links('negocio._paginas') }}
